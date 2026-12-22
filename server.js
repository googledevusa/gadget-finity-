import express from 'express';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// Load a local .env file without relying on Node's newer --env-file CLI flag.
// Hosting platforms can still provide these values directly in their settings.
try {
  const envFile = readFileSync(new URL('./.env', import.meta.url), 'utf8');
  for (const line of envFile.split(/\r?\n/)) {
    const entry = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!entry || Object.hasOwn(process.env, entry[1])) continue;
    const value = entry[2].replace(/^(['"])(.*)\1$/, '$2');
    process.env[entry[1]] = value;
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const storefrontConfigPath = path.join(root, 'storefront-config.json');
const defaultStorefrontConfig = JSON.parse(readFileSync(storefrontConfigPath, 'utf8'));
const apiRoot = (process.env.WC_STORE_URL || 'https://admin.gadgetfinity.store').replace(/\/$/, '');
const pocketBaseApiUrl = (process.env.POCKETBASE_API_URL || '').replace(/\/$/, '');
const pocketBaseEmail = process.env.POCKETBASE_SUPERUSER_EMAIL || '';
const pocketBasePassword = process.env.POCKETBASE_SUPERUSER_PASSWORD || '';
const pocketBaseCollection = 'gf_storefront_settings';
const pocketBaseMediaCollection = 'gf_storefront_media';
let pocketBaseAuth = { token: '', expiresAt: 0 };
let pocketBaseCollectionReady;
let pocketBaseMediaCollectionReady;
let productCatalogCache = { data: null, expiresAt: 0 };
const key = process.env.WC_CONSUMER_KEY;
const secret = process.env.WC_CONSUMER_SECRET;
const accountSessions = new Map();
const adminSessions = new Map();
const adminLoginFailures = new Map();

app.use(express.json({ limit: '32kb' }));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

const wooAuth = () => `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
const readAdminSession = req => {
  const raw = req.headers.cookie || '';
  const token = raw.split(';').map(part => part.trim()).find(part => part.startsWith('gf_admin='))?.slice('gf_admin='.length);
  const session = token && adminSessions.get(token);
  if (!session || session.expiresAt < Date.now()) { if (token) adminSessions.delete(token); return null; }
  session.expiresAt = Date.now() + 4 * 60 * 60 * 1000;
  return { token };
};
const requireAdmin = (req, res, next) => readAdminSession(req) ? next() : res.status(401).json({ error: 'Please sign in to the admin dashboard.' });
const adminCookie = (res, token, maxAge = 14400) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.set('Set-Cookie', `gf_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`);
};
const wooFetch = async (endpoint, options = {}) => {
  const requestOptions = {
    ...options,
    headers: { Authorization: wooAuth(), ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    signal: options.signal || AbortSignal.timeout(15000),
  };
  const roots = [...new Set([apiRoot, 'https://admin.gadgetfinity.store'].filter(Boolean))];
  let lastResponse;
  let lastError;
  for (const rootUrl of roots) {
    const url = `${rootUrl}/wp-json/wc/v3/${endpoint}`;
    try {
      const response = await fetch(url, requestOptions);
      if (response.ok) return response;
      lastResponse = response;
      // Some hosting/WAF setups reject Basic Authorization headers even over HTTPS.
      // WooCommerce supports query-string credentials over HTTPS as a server-side fallback.
      if ([401, 403].includes(response.status) && key && secret) {
        const fallbackUrl = new URL(url);
        fallbackUrl.searchParams.set('consumer_key', key);
        fallbackUrl.searchParams.set('consumer_secret', secret);
        const fallbackHeaders = { ...requestOptions.headers };
        delete fallbackHeaders.Authorization;
        const fallbackResponse = await fetch(fallbackUrl, { ...requestOptions, headers: fallbackHeaders });
        if (fallbackResponse.ok) return fallbackResponse;
        lastResponse = fallbackResponse;
      }
    } catch (error) { lastError = error; }
  }
  if (lastResponse) return lastResponse;
  throw lastError || new Error('WooCommerce is unavailable.');
};
const pocketBaseToken = async () => {
  if (!pocketBaseApiUrl || !pocketBaseEmail || !pocketBasePassword) throw new Error('PocketBase is not configured on the server.');
  if (pocketBaseAuth.token && pocketBaseAuth.expiresAt > Date.now() + 60_000) return pocketBaseAuth.token;
  const response = await fetch(`${pocketBaseApiUrl}/collections/_superusers/auth-with-password`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: pocketBaseEmail, password: pocketBasePassword }), signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token) throw new Error(`PocketBase authentication failed (${response.status}).`);
  pocketBaseAuth = { token: data.token, expiresAt: Date.now() + 10 * 60 * 1000 };
  return data.token;
};
const pocketBaseFetch = async (endpoint, options = {}) => {
  const token = await pocketBaseToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  return fetch(`${pocketBaseApiUrl}${endpoint}`, {
    ...options,
    headers: { Authorization: token, ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    signal: options.signal || AbortSignal.timeout(15000),
  });
};
const ensurePocketBaseMediaCollection = async () => {
  if (!pocketBaseMediaCollectionReady) pocketBaseMediaCollectionReady = (async () => {
    const existing = await pocketBaseFetch(`/collections/${pocketBaseMediaCollection}`);
    if (existing.ok) return;
    if (existing.status !== 404) throw new Error(`PocketBase media collection lookup failed (${existing.status}).`);
    const response = await pocketBaseFetch('/collections', {
      method: 'POST', body: JSON.stringify({
        name: pocketBaseMediaCollection, type: 'base', listRule: null, viewRule: '1=1',
        createRule: null, updateRule: null, deleteRule: null,
        fields: [
          { name: 'title', type: 'text', required: true, max: 120 },
          { name: 'media', type: 'file', required: true, maxSelect: 1, maxSize: 52428800, mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon', 'video/mp4', 'video/webm'], thumbs: null, protected: false },
        ],
      }),
    });
    if (!response.ok) throw new Error(`PocketBase media collection creation failed (${response.status}).`);
  })().catch(error => { pocketBaseMediaCollectionReady = null; throw error; });
  return pocketBaseMediaCollectionReady;
};
const savePocketBaseMedia = async (body, type, filename) => {
  await ensurePocketBaseMediaCollection();
  const form = new FormData();
  form.append('title', filename);
  form.append('media', new Blob([body], { type }), filename);
  const response = await pocketBaseFetch(`/collections/${pocketBaseMediaCollection}/records`, { method: 'POST', body: form, signal: AbortSignal.timeout(120000) });
  const record = await response.json().catch(() => ({}));
  if (!response.ok || !record.id || !record.media) throw new Error(`PocketBase media upload failed (${response.status}).`);
  return `${pocketBaseApiUrl}/files/${pocketBaseMediaCollection}/${record.id}/${encodeURIComponent(record.media)}`;
};
const ensurePocketBaseCollection = async () => {
  if (!pocketBaseCollectionReady) pocketBaseCollectionReady = (async () => {
    const existing = await pocketBaseFetch(`/collections/${pocketBaseCollection}`);
    if (existing.ok) return;
    if (existing.status !== 404) throw new Error(`PocketBase collection lookup failed (${existing.status}).`);
    const response = await pocketBaseFetch('/collections', {
      method: 'POST', body: JSON.stringify({
        name: pocketBaseCollection, type: 'base',
        listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
        fields: [
          { name: 'key', type: 'text', required: true, min: 1, max: 80 },
          { name: 'value', type: 'json', required: true },
        ],
        indexes: ['CREATE UNIQUE INDEX `idx_gf_storefront_settings_key` ON `gf_storefront_settings` (`key`)'],
      }),
    });
    if (!response.ok) throw new Error(`PocketBase collection creation failed (${response.status}).`);
  })().catch(error => { pocketBaseCollectionReady = null; throw error; });
  return pocketBaseCollectionReady;
};
const pocketBaseSettingsRecord = async () => {
  const query = new URLSearchParams({ filter: 'key="storefront"', perPage: '1' });
  const response = await pocketBaseFetch(`/collections/${pocketBaseCollection}/records?${query}`);
  if (!response.ok) throw new Error(`PocketBase settings read failed (${response.status}).`);
  const data = await response.json();
  return data.items?.[0] || null;
};
const readStorefrontConfig = async () => {
  if (pocketBaseApiUrl && pocketBaseEmail && pocketBasePassword) {
    await ensurePocketBaseCollection();
    const record = await pocketBaseSettingsRecord();
    if (record?.value && typeof record.value === 'object') return record.value;
    const localConfig = JSON.parse(await readFile(storefrontConfigPath, 'utf8'));
    await saveStorefrontConfig(localConfig);
    return localConfig;
  }
  return JSON.parse(await readFile(storefrontConfigPath, 'utf8'));
};
const saveStorefrontConfig = async config => {
  await ensurePocketBaseCollection();
  const record = await pocketBaseSettingsRecord();
  const endpoint = `/collections/${pocketBaseCollection}/records${record ? `/${record.id}` : ''}`;
  const response = await pocketBaseFetch(endpoint, {
    method: record ? 'PATCH' : 'POST', body: JSON.stringify({ key: 'storefront', value: config }),
  });
  if (!response.ok) throw new Error(`PocketBase settings save failed (${response.status}).`);
  return response.json();
};
const safeText = (value, max, fallback = '') => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : fallback;
const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
const safeAsset = value => {
  const asset = safeText(value, 1200);
  if (asset.startsWith('/assets/uploads/')) return '';
  if (asset.startsWith('/gf-api/media/') && !asset.includes('\\') && !asset.includes('..')) return asset;
  if (asset.startsWith('/assets/') && !asset.includes('\\') && !asset.includes('..')) return asset;
  try { const url = new URL(asset); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
};
const sanitizeStorefrontConfig = input => {
  const defaultConfig = defaultStorefrontConfig;
  const heroIn = input?.hero || {};
  const animations = ['fade', 'slide', 'zoom'];
  const toneList = ['violet', 'blue', 'amber'];
  const slideInputs = Array.isArray(heroIn.slides) ? heroIn.slides.slice(0, 10) : defaultConfig.hero.slides;
  const slides = slideInputs.map((slide, index) => {
    const fallback = defaultConfig.hero.slides[index % defaultConfig.hero.slides.length];
    return {
      eyebrow: safeText(slide?.eyebrow, 100, fallback.eyebrow),
      title: safeText(slide?.title, 100, fallback.title),
      accent: safeText(slide?.accent, 100, fallback.accent),
      text: safeText(slide?.text, 400, fallback.text),
      cta: safeText(slide?.cta, 80, fallback.cta),
      image: safeAsset(slide?.image) || fallback.image,
      video: safeAsset(slide?.video),
      tone: toneList.includes(slide?.tone) ? slide.tone : 'violet',
      tag: safeText(slide?.tag, 100, fallback.tag),
    };
  });
  const footerIn = input?.footer || {};
  const columns = (Array.isArray(footerIn.columns) ? footerIn.columns : defaultConfig.footer.columns).slice(0, 4).map((column, columnIndex) => ({
    title: safeText(column?.title, 50, `LINKS ${columnIndex + 1}`),
    items: (Array.isArray(column?.items) ? column.items : []).slice(0, 20).map(item => ({
      label: safeText(item?.label, 80), url: safeText(item?.url, 400),
    })).filter(item => item.label && /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(item.url)),
  }));
  const sectionInputs = Array.isArray(input?.productSections) ? input.productSections.slice(0, 12) : defaultConfig.productSections;
  const ids = new Set();
  const productSections = sectionInputs.map(section => {
    let id = safeText(section?.id, 40).replace(/[^a-z0-9_-]/gi, '-');
    if (!id || ids.has(id)) id = randomBytes(6).toString('hex');
    ids.add(id);
    return {
      id,
      title: safeText(section?.title, 80, 'Featured'),
      accent: safeText(section?.accent, 80),
      eyebrow: safeText(section?.eyebrow, 80, 'FROM OUR STORE'),
      note: safeText(section?.note, 240),
      bannerImage: safeAsset(section?.bannerImage),
      bannerTitle: safeText(section?.bannerTitle, 100),
      bannerHeadline: safeText(section?.bannerHeadline, 180),
      bannerButtonText: safeText(section?.bannerButtonText, 60),
      bannerButtonUrl: /^(#|\/|https?:\/\/)/i.test(String(section?.bannerButtonUrl || '')) ? safeText(section.bannerButtonUrl, 400) : '',
      categoryId: /^\d+$/.test(String(section?.categoryId || '')) ? String(section.categoryId) : '',
      layout: section?.layout === 'grid' ? 'grid' : 'rail',
      sort: ['menu_order', 'newest', 'price_asc', 'price_desc', 'name_asc'].includes(section?.sort) ? section.sort : 'menu_order',
      limit: Math.max(1, Math.min(30, Number.parseInt(section?.limit, 10) || 6)),
      offset: Math.max(0, Math.min(100, Number.parseInt(section?.offset, 10) || 0)),
    };
  });
  const navigationIn = input?.navigation || {};
  const menuLinks = (value, fallback, limit) => (Array.isArray(value) ? value : fallback).slice(0, limit).map(item => ({
    label: safeText(item?.label, 80), url: safeText(item?.url, 400),
  })).filter(item => item.label && /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(item.url));
  const navigation = {
    primary: menuLinks(navigationIn.primary, defaultConfig.navigation.primary, 15),
    announcementLeft: menuLinks(navigationIn.announcementLeft, defaultConfig.navigation.announcementLeft, 8),
    announcementRight: menuLinks(navigationIn.announcementRight, defaultConfig.navigation.announcementRight, 8),
  };
  const siteIn = input?.site || {};
  const site = {
    brandFirst: safeText(siteIn.brandFirst, 80, 'Gadget'),
    brandAccent: safeText(siteIn.brandAccent, 80, 'Finity'),
    brandTagline: safeText(siteIn.brandTagline, 100, 'TECH FOR EVERY DAY'),
    title: safeText(siteIn.title, 120, 'Gadget Finity — Tech for every day'),
    description: safeText(siteIn.description, 300, 'Gadget Finity — smart tech, everyday essentials, and great deals.'),
    metaTitle: safeText(siteIn.metaTitle, 160, 'Gadget Finity — Tech for every day'),
    metaDescription: safeText(siteIn.metaDescription, 320, 'Shop smart tech, everyday essentials, and great deals at Gadget Finity.'),
    metaKeywords: safeText(siteIn.metaKeywords, 400, ''),
    logoUrl: safeAsset(siteIn.logoUrl),
    faviconUrl: safeAsset(siteIn.faviconUrl),
  };
  const pageSlugs = ['return-policy', 'refund-policy', 'delivery-terms-and-conditions', 'warranty-policy', 'privacy-policy'];
  const pagesIn = input?.pages || {};
  const pages = Object.fromEntries(pageSlugs.map(slug => {
    const fallback = defaultConfig.pages?.[slug] || {};
    const page = pagesIn[slug] || fallback;
    return [slug, {
      title: safeText(page.title, 140, fallback.title || slug),
      intro: safeText(page.intro, 3000, fallback.intro || ''),
      sections: (Array.isArray(page.sections) ? page.sections : (fallback.sections || [])).slice(0, 20).map(section => ({
        title: safeText(section?.title, 160, 'Information'),
        body: safeText(section?.body, 6000),
      })),
    }];
  }));
  return {
    site,
    navigation,
    pages,
    hero: {
      intervalSeconds: Math.max(3, Math.min(30, Number.parseInt(heroIn.intervalSeconds, 10) || 7)),
      animation: animations.includes(heroIn.animation) ? heroIn.animation : 'fade',
      titleSize: Math.max(38, Math.min(100, Number.parseInt(heroIn.titleSize, 10) || 82)),
      titleColor: safeColor(heroIn.titleColor, '#ffffff'),
      accentColor: safeColor(heroIn.accentColor, '#ffa06b'),
      copyColor: safeColor(heroIn.copyColor, '#d2cec9'),
      slides: slides.length ? slides : defaultConfig.hero.slides.slice(0, 1),
    },
    footer: {
      description: safeText(footerIn.description, 400, defaultConfig.footer.description),
      copyright: safeText(footerIn.copyright, 180, defaultConfig.footer.copyright),
      backgroundColor: safeColor(footerIn.backgroundColor, '#111110'),
      textColor: safeColor(footerIn.textColor, '#f8f5ef'),
      fontSize: Math.max(8, Math.min(18, Number.parseInt(footerIn.fontSize, 10) || 10)),
      logoUrl: safeAsset(footerIn.logoUrl),
      columns: columns.length ? columns : defaultConfig.footer.columns,
    },
    productSections,
  };
};
const readSession = req => {
  const raw = req.headers.cookie || '';
  const token = raw.split(';').map(part => part.trim()).find(part => part.startsWith('gf_session='))?.slice('gf_session='.length);
  if (!token) return null;
  const session = accountSessions.get(token);
  if (!session || session.expiresAt < Date.now()) { accountSessions.delete(token); return null; }
  session.expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  return { ...session, token };
};
const startSession = (res, customer) => {
  const token = randomBytes(32).toString('hex');
  accountSessions.set(token, { customerId: customer.id, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.set('Set-Cookie', `gf_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure}`);
};
const customerView = customer => ({
  id: customer.id, email: customer.email, first_name: customer.first_name,
  last_name: customer.last_name, username: customer.username,
  billing: customer.billing, shipping: customer.shipping,
});

app.post('/gf-api/account/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Enter your email and password.' });
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce account access is not configured.' });
  try {
    const loginPage = await fetch(`${apiRoot}/wp-login.php`, { signal: AbortSignal.timeout(15000) });
    const initialCookies = loginPage.headers.getSetCookie?.() || [loginPage.headers.get('set-cookie')].filter(Boolean);
    const cookieHeader = initialCookies.map(value => value.split(';')[0]).join('; ');
    const fields = new URLSearchParams({
      log: String(email), pwd: String(password), 'wp-submit': 'Log In',
      redirect_to: `${apiRoot}/wp-admin/`, testcookie: '1', rememberme: 'forever',
    });
    const login = await fetch(`${apiRoot}/wp-login.php`, {
      method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader, Referer: `${apiRoot}/wp-login.php` },
      body: fields, signal: AbortSignal.timeout(20000),
    });
    const loginCookies = login.headers.getSetCookie?.() || [login.headers.get('set-cookie')].filter(Boolean);
    const loggedIn = loginCookies.some(value => value.startsWith('wordpress_logged_in_'));
    if (!loggedIn) return res.status(401).json({ error: 'We could not sign you in. Check your email and password.' });
    const customerResponse = await fetch(`${apiRoot}/wp-json/wc/v3/customers?email=${encodeURIComponent(String(email))}&per_page=1`, {
      headers: { Authorization: wooAuth() }, signal: AbortSignal.timeout(15000),
    });
    if (!customerResponse.ok) throw new Error('WooCommerce customer lookup failed.');
    const customers = await customerResponse.json();
    const customer = customers[0];
    if (!customer) return res.status(403).json({ error: 'This WordPress login is not linked to a WooCommerce customer account.' });
    startSession(res, customer);
    res.json({ customer: customerView(customer) });
  } catch (error) {
    console.error('Account login failed:', error.message);
    res.status(502).json({ error: 'The store login service could not be reached. Please try again.' });
  }
});

app.get('/gf-api/account/me', async (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Sign in to view your account.' });
  try {
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/customers/${session.customerId}`, {
      headers: { Authorization: wooAuth() }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return res.status(401).json({ error: 'This account is no longer available.' });
    res.json({ customer: customerView(await response.json()) });
  } catch (error) {
    console.error('Account lookup failed:', error.message);
    res.status(502).json({ error: 'The store account service could not be reached.' });
  }
});

app.get('/gf-api/account/orders', async (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Sign in to view your orders.' });
  try {
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/orders?customer=${session.customerId}&per_page=100&orderby=date&order=desc`, {
      headers: { Authorization: wooAuth() }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('WooCommerce order history could not be loaded.');
    res.json({ orders: await response.json() });
  } catch (error) {
    console.error('Order history failed:', error.message);
    res.status(502).json({ error: 'Order history could not be loaded right now.' });
  }
});

app.patch('/gf-api/account/profile', async (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Sign in to update your account.' });
  const { first_name, last_name } = req.body || {};
  if (!String(first_name || '').trim() || !String(last_name || '').trim()) {
    return res.status(400).json({ error: 'Enter both your first and last name.' });
  }
  try {
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/customers/${session.customerId}`, {
      method: 'PUT',
      headers: { Authorization: wooAuth(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ first_name: String(first_name).trim(), last_name: String(last_name).trim() }),
      signal: AbortSignal.timeout(15000),
    });
    const customer = await response.json();
    if (!response.ok) return res.status(400).json({ error: customer.message || 'Could not update your name.' });
    res.json({ customer: customerView(customer) });
  } catch (error) {
    console.error('Account name update failed:', error.message);
    res.status(502).json({ error: 'The store account service could not be reached.' });
  }
});

app.post('/gf-api/account/password', async (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Sign in to change your password.' });
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Choose a password with at least 8 characters.' });
  }
  try {
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/customers/${session.customerId}`, {
      method: 'PUT',
      headers: { Authorization: wooAuth(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(15000),
    });
    const customer = await response.json();
    if (!response.ok) return res.status(400).json({ error: customer.message || 'Could not update your password.' });
    res.json({ passwordUpdated: true, customer: customerView(customer) });
  } catch (error) {
    console.error('Account password update failed:', error.message);
    res.status(502).json({ error: 'The store account service could not be reached.' });
  }
});

app.post('/gf-api/account/logout', (req, res) => {
  const session = readSession(req);
  if (session) accountSessions.delete(session.token);
  res.set('Set-Cookie', 'gf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ loggedOut: true });
});

app.get('/gf-api/admin/session', (req, res) => res.json({ loggedIn: Boolean(readAdminSession(req)) }));

app.post('/gf-api/admin/login', (req, res) => {
  const expected = Buffer.from(process.env.GF_ADMIN_PASSWORD || '');
  const supplied = Buffer.from(String(req.body?.password || ''));
  if (!expected.length) return res.status(503).json({ error: 'Admin password is not configured on the server.' });
  const now = Date.now();
  const attempt = adminLoginFailures.get(req.ip);
  if (attempt?.lockedUntil > now) return res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });
  const valid = supplied.length === expected.length && timingSafeEqual(supplied, expected);
  if (!valid) {
    const failures = attempt?.lockedUntil && attempt.lockedUntil <= now ? 1 : (attempt?.count || 0) + 1;
    adminLoginFailures.set(req.ip, { count: failures, lockedUntil: failures >= 5 ? now + 15 * 60 * 1000 : 0 });
    return res.status(401).json({ error: 'The password is not correct.' });
  }
  adminLoginFailures.delete(req.ip);
  const token = randomBytes(32).toString('hex');
  adminSessions.set(token, { expiresAt: Date.now() + 4 * 60 * 60 * 1000 });
  adminCookie(res, token);
  res.json({ loggedIn: true });
});

app.post('/gf-api/admin/logout', (req, res) => {
  const session = readAdminSession(req);
  if (session) adminSessions.delete(session.token);
  adminCookie(res, '', 0);
  res.json({ loggedIn: false });
});

app.get('/gf-api/admin/overview', requireAdmin, async (_req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  try {
    const [productsResponse, ordersResponse] = await Promise.all([
      wooFetch('products?per_page=100&page=1'),
      wooFetch('orders?per_page=100&page=1&orderby=date&order=desc'),
    ]);
    if (!productsResponse.ok || !ordersResponse.ok) throw new Error('WooCommerce dashboard data could not be loaded.');
    const products = await productsResponse.json();
    const orders = await ordersResponse.json();
    const salesOrders = orders.filter(order => ['processing', 'completed'].includes(order.status));
    res.set('Cache-Control', 'no-store');
    res.json({
      productCount: Number(productsResponse.headers.get('x-wp-total')) || products.length,
      orderCount: Number(ordersResponse.headers.get('x-wp-total')) || orders.length,
      pendingCount: orders.filter(order => ['pending', 'on-hold'].includes(order.status)).length,
      recentSales: salesOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      recentOrders: orders.slice(0, 8),
      recentSalesCount: salesOrders.length,
    });
  } catch (error) {
    console.error('Admin overview failed:', error.message);
    res.status(502).json({ error: 'Could not load the WooCommerce dashboard.' });
  }
});

app.get('/gf-api/admin/products', requireAdmin, async (req, res) => {
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const search = String(req.query.search || '').trim();
  try {
    const query = new URLSearchParams({ per_page: '30', page: String(page), status: 'any', ...(search ? { search } : {}) });
    const response = await wooFetch(`products?${query}`);
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: data.message || 'Could not load WooCommerce products.' });
    res.json({ products: data, total: Number(response.headers.get('x-wp-total')) || data.length, pages: Number(response.headers.get('x-wp-totalpages')) || 1 });
  } catch (error) {
    console.error('Admin products failed:', error.message);
    res.status(502).json({ error: 'Could not load WooCommerce products.' });
  }
});

app.patch('/gf-api/admin/products/:id', requireAdmin, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
  const allowed = ['name', 'regular_price', 'sale_price', 'description', 'status', 'manage_stock', 'stock_quantity'];
  const updates = Object.fromEntries(Object.entries(req.body || {}).filter(([field]) => allowed.includes(field)));
  if (!Object.keys(updates).length) return res.status(400).json({ error: 'Add at least one product update.' });
  if (updates.name && String(updates.name).trim().length > 200) return res.status(400).json({ error: 'Product names must be 200 characters or less.' });
  if (updates.status && !['publish', 'draft', 'private'].includes(updates.status)) return res.status(400).json({ error: 'Choose publish, draft, or private status.' });
  if (updates.stock_quantity !== undefined && (!Number.isInteger(Number(updates.stock_quantity)) || Number(updates.stock_quantity) < 0)) return res.status(400).json({ error: 'Stock must be a whole number of zero or more.' });
  try {
    const response = await wooFetch(`products/${req.params.id}`, { method: 'PUT', body: JSON.stringify(updates) });
    const data = await response.json();
    if (!response.ok) return res.status(400).json({ error: data.message || 'WooCommerce could not update this product.' });
    res.json({ product: data });
  } catch (error) {
    console.error('Admin product update failed:', error.message);
    res.status(502).json({ error: 'Could not update the WooCommerce product.' });
  }
});

app.post('/gf-api/admin/products', requireAdmin, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Enter a product name.' });
  const payload = {
    name, type: 'simple', status: 'draft',
    ...(req.body?.description ? { description: String(req.body.description).slice(0, 10000) } : {}),
    ...(req.body?.regular_price && /^\d+(\.\d{1,2})?$/.test(String(req.body.regular_price)) ? { regular_price: String(req.body.regular_price) } : {}),
  };
  try {
    const response = await wooFetch('products', { method: 'POST', body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) return res.status(400).json({ error: data.message || 'WooCommerce could not create this product.' });
    res.status(201).json({ product: data });
  } catch (error) {
    console.error('Admin product creation failed:', error.message);
    res.status(502).json({ error: 'Could not create the WooCommerce product.' });
  }
});

app.get('/gf-api/admin/orders', requireAdmin, async (req, res) => {
  const status = String(req.query.status || '').trim();
  try {
    const query = new URLSearchParams({ per_page: '30', page: '1', orderby: 'date', order: 'desc', ...(status ? { status } : {}) });
    const response = await wooFetch(`orders?${query}`);
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: data.message || 'Could not load WooCommerce orders.' });
    res.json({ orders: data, total: Number(response.headers.get('x-wp-total')) || data.length });
  } catch (error) {
    console.error('Admin orders failed:', error.message);
    res.status(502).json({ error: 'Could not load WooCommerce orders.' });
  }
});

app.patch('/gf-api/admin/orders/:id', requireAdmin, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid order ID.' });
  const allowed = ['pending', 'processing', 'on-hold', 'completed', 'cancelled', 'refunded', 'failed'];
  const status = String(req.body?.status || '');
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Choose a valid WooCommerce order status.' });
  try {
    const response = await wooFetch(`orders/${req.params.id}`, { method: 'PUT', body: JSON.stringify({ status }) });
    const data = await response.json();
    if (!response.ok) return res.status(400).json({ error: data.message || 'WooCommerce could not update this order.' });
    res.json({ order: data });
  } catch (error) {
    console.error('Admin order update failed:', error.message);
    res.status(502).json({ error: 'Could not update the WooCommerce order.' });
  }
});

app.get('/gf-api/store-config', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(sanitizeStorefrontConfig(await readStorefrontConfig()));
  } catch (error) {
    console.error('Storefront configuration read failed:', error.message);
    res.status(500).json({ error: 'Storefront settings could not be loaded.' });
  }
});

app.put('/gf-api/admin/store-config', requireAdmin, async (req, res) => {
  try {
    const config = sanitizeStorefrontConfig(req.body);
    if (pocketBaseApiUrl && pocketBaseEmail && pocketBasePassword) {
      await saveStorefrontConfig(config);
      res.json({ config, saved: true, storage: 'pocketbase' });
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'PocketBase is not configured for this server. Add POCKETBASE_API_URL, POCKETBASE_SUPERUSER_EMAIL, and POCKETBASE_SUPERUSER_PASSWORD to the server environment.' });
    } else {
      const temporaryPath = `${storefrontConfigPath}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
      await rename(temporaryPath, storefrontConfigPath);
      res.json({ config, saved: true, storage: 'local' });
    }
  } catch (error) {
    console.error('Storefront configuration save failed:', error.message);
    res.status(502).json({ error: 'Storefront settings could not be saved to the configured storage. Check the server database connection and credentials.' });
  }
});

app.post('/gf-api/admin/hero-media', requireAdmin, express.raw({ type: ['image/png', 'image/jpeg', 'image/webp', 'video/mp4', 'video/webm'], limit: '50mb' }), async (req, res) => {
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const type = req.headers['content-type'];
  const isImage = type.startsWith('image/');
  const maxBytes = isImage ? 8 * 1024 * 1024 : 50 * 1024 * 1024;
  if (body.length > maxBytes) return res.status(413).json({ error: `This ${isImage ? 'image' : 'video'} is too large. Maximum size: ${isImage ? '8 MB' : '50 MB'}.` });
  const valid = {
    'image/png': body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    'image/jpeg': body.length >= 3 && body[0] === 255 && body[1] === 216 && body[2] === 255,
    'image/webp': body.length >= 12 && body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP',
    'video/mp4': body.length >= 12 && body.toString('ascii', 4, 8) === 'ftyp',
    'video/webm': body.length >= 4 && body.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])),
  };
  if (!valid[type]) return res.status(400).json({ error: 'Upload a valid PNG, JPG, WebP, MP4, or WebM media file.' });
  try {
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }[type];
    const filename = `hero-${randomBytes(10).toString('hex')}.${extension}`;
    const url = await savePocketBaseMedia(body, type, filename);
    res.status(201).json({ url, type, size: body.length });
  } catch (error) {
    console.error('Hero media upload failed:', error.message);
    res.status(502).json({ error: 'The hero media could not be saved to PocketBase. Check the PocketBase server settings and try again.' });
  }
});

app.post('/gf-api/admin/favicon', requireAdmin, express.raw({ type: ['image/png', 'image/x-icon', 'image/vnd.microsoft.icon'], limit: '1mb' }), async (req, res) => {
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const type = req.headers['content-type'];
  const valid = type === 'image/png'
    ? body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : body.length >= 6 && body[0] === 0 && body[1] === 0 && body[2] === 1 && body[3] === 0;
  if (!valid) return res.status(400).json({ error: 'Upload a valid PNG or ICO favicon (maximum 1 MB).' });
  try {
    const extension = type === 'image/png' ? 'png' : 'ico';
    const filename = `favicon-${randomBytes(8).toString('hex')}.${extension}`;
    const url = await savePocketBaseMedia(body, type, filename);
    res.status(201).json({ url });
  } catch (error) {
    console.error('Favicon upload failed:', error.message);
    res.status(502).json({ error: 'The favicon could not be saved to PocketBase. Check the PocketBase server settings and try again.' });
  }
});

app.post('/gf-api/admin/logo', requireAdmin, express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb' }), async (req, res) => {
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const type = req.headers['content-type'];
  const signatures = {
    'image/png': body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    'image/jpeg': body.length >= 3 && body[0] === 255 && body[1] === 216 && body[2] === 255,
    'image/webp': body.length >= 12 && body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP',
  };
  if (!signatures[type]) return res.status(400).json({ error: 'Upload a PNG, JPG, or WebP image (up to 5 MB).' });
  try {
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[type];
    const filename = `footer-logo-${randomBytes(8).toString('hex')}.${extension}`;
    const url = await savePocketBaseMedia(body, type, filename);
    res.status(201).json({ url });
  } catch (error) {
    console.error('Footer logo upload failed:', error.message);
    res.status(502).json({ error: 'The logo image could not be saved to PocketBase. Check the PocketBase server settings and try again.' });
  }
});

app.get('/gf-api/categories', async (_req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  try {
    const categories = [];
    for (let page = 1; page <= 10; page += 1) {
      const response = await wooFetch(`products/categories?per_page=100&page=${page}`, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`WooCommerce categories returned ${response.status}`);
      const batch = await response.json();
      if (!Array.isArray(batch)) throw new Error('WooCommerce returned an invalid category list.');
      categories.push(...batch);
      if (batch.length < 100 || (Number(response.headers.get('x-wp-totalpages')) && page >= Number(response.headers.get('x-wp-totalpages')))) break;
    }
    const usableCategories = categories.filter(category => Number(category.id) > 0 && category.slug !== 'uncategorized');
    usableCategories.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    res.set('Cache-Control', 'no-store');
    res.json({ categories: usableCategories, source: 'woocommerce' });
  } catch (error) {
    console.error('WooCommerce category request failed:', error.message);
    res.status(502).json({ error: 'WooCommerce categories could not be loaded.' });
  }
});

app.get('/gf-api/products', async (_req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  if (productCatalogCache.data && productCatalogCache.expiresAt > Date.now()) {
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return res.json(productCatalogCache.data);
  }
  try {
    const productFields = 'id,name,slug,permalink,date_created,sku,price,regular_price,on_sale,stock_status,images,categories,menu_order';
    const categoryFields = 'id,name,slug,parent,image,count,menu_order';
    const request = endpoint => wooFetch(endpoint, { signal: AbortSignal.timeout(20000) });
    const [productsResponse, categoriesResponse] = await Promise.all([
      request(`products?per_page=100&page=1&status=publish&_fields=${productFields}`),
      request(`products/categories?per_page=100&page=1&_fields=${categoryFields}`),
    ]);
    if (!productsResponse.ok) throw new Error(`Products API returned ${productsResponse.status}`);
    const [firstProducts, firstCategories] = await Promise.all([
      productsResponse.json(), categoriesResponse.ok ? categoriesResponse.json() : Promise.resolve([]),
    ]);
    const productPages = Math.min(20, Number(productsResponse.headers.get('x-wp-totalpages')) || 1);
    const categoryPages = categoriesResponse.ok ? Math.min(10, Number(categoriesResponse.headers.get('x-wp-totalpages')) || 1) : 0;
    const [laterProducts, laterCategories] = await Promise.all([
      Promise.all(Array.from({ length: productPages - 1 }, (_, index) => request(`products?per_page=100&page=${index + 2}&status=publish&_fields=${productFields}`))),
      Promise.all(Array.from({ length: categoryPages - 1 }, (_, index) => request(`products/categories?per_page=100&page=${index + 2}&_fields=${categoryFields}`))),
    ]);
    if (laterProducts.some(response => !response.ok)) throw new Error('A WooCommerce product page could not be loaded.');
    const [productGroups, categoryGroups] = await Promise.all([
      Promise.all(laterProducts.map(response => response.json())),
      Promise.all(laterCategories.filter(response => response.ok).map(response => response.json())),
    ]);
    const products = [firstProducts, ...productGroups].flat();
    const categories = [firstCategories, ...categoryGroups].flat();
    const data = { products, categories, source: 'woocommerce' };
    productCatalogCache = { data, expiresAt: Date.now() + 60_000 };
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(data);
  } catch (error) {
    console.error('WooCommerce request failed:', error.message);
    res.status(502).json({ error: 'The product catalog could not be reached.' });
  }
});

app.get('/gf-api/products/:id', async (req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'A valid product ID is required.' });
  try {
    const response = await wooFetch(`products/${id}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) return res.status(response.status === 404 ? 404 : 502).json({ error: 'Product details could not be loaded.' });
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
    res.json(await response.json());
  } catch (error) {
    console.error('WooCommerce product detail request failed:', error.message);
    res.status(502).json({ error: 'Product details could not be loaded.' });
  }
});

app.get('/gf-api/search', async (req, res) => {
  const search = String(req.query.q || '').trim();
  if (!search) return res.json({ products: [] });
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  try {
    // WooCommerce's search parameter can omit matches for some store setups;
    // search the published catalog locally so names like "Pocket Power 10K" resolve consistently.
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/products?per_page=100&status=publish`, {
      headers: { Authorization: wooAuth() }, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Product search returned ${response.status}`);
    const catalog = await response.json();
    const terms = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const products = catalog.filter(product => {
      const searchable = [product.name, product.sku, product.short_description, product.description,
        ...(product.categories || []).map(category => category.name)]
        .join(' ').replace(/<[^>]*>/g, ' ').toLocaleLowerCase();
      return terms.every(term => searchable.includes(term));
    }).slice(0, 8);
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.json({ products });
  } catch (error) {
    console.error('WooCommerce product search failed:', error.message);
    res.status(502).json({ error: 'Product search is temporarily unavailable.' });
  }
});

app.post('/gf-api/order-tracking', async (req, res) => {
  const orderLookup = String(req.body?.order_id || '').trim().replace(/^#/, '');
  const submittedPhone = String(req.body?.phone || '').replace(/\D/g, '').replace(/^880/, '0');
  if (!orderLookup || !submittedPhone) return res.status(400).json({ error: 'Enter your order ID and phone number.' });
  if (orderLookup.length > 40 || submittedPhone.length < 10 || submittedPhone.length > 15) return res.status(400).json({ error: 'Check the order ID and phone number and try again.' });
  if (!key || !secret) return res.status(503).json({ error: 'Order tracking is temporarily unavailable.' });
  try {
    let order = null;
    if (/^\d+$/.test(orderLookup)) {
      const response = await wooFetch(`orders/${encodeURIComponent(orderLookup)}`, { signal: AbortSignal.timeout(15000) });
      if (response.ok) order = await response.json();
    }
    if (!order) {
      const response = await wooFetch(`orders?search=${encodeURIComponent(orderLookup)}&per_page=20`, { signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        const matches = await response.json();
        order = matches.find(item => String(item.number) === orderLookup || String(item.id) === orderLookup) || null;
      }
    }
    const normalizePhone = value => String(value || '').replace(/\D/g, '').replace(/^880/, '0');
    const savedPhones = [order?.billing?.phone, order?.shipping?.phone].map(normalizePhone).filter(Boolean);
    if (!order || !savedPhones.includes(submittedPhone)) return res.status(404).json({ error: 'We could not find an order with that ID and phone number.' });
    const catalogProducts = productCatalogCache.data?.products || [];
    res.set('Cache-Control', 'no-store');
    res.json({
      number: order.number, status: order.status, date_created: order.date_created,
      total: order.total, currency: order.currency, payment_method_title: order.payment_method_title,
      billing: { first_name: order.billing?.first_name, last_name: order.billing?.last_name, phone: order.billing?.phone, email: order.billing?.email, address_1: order.billing?.address_1, city: order.billing?.city, postcode: order.billing?.postcode },
      shipping: { first_name: order.shipping?.first_name, last_name: order.shipping?.last_name, address_1: order.shipping?.address_1, city: order.shipping?.city, postcode: order.shipping?.postcode },
      shipping_total: order.shipping_total,
      line_items: (order.line_items || []).map(item => ({ name: item.name, quantity: item.quantity, total: item.total, image: catalogProducts.find(product => Number(product.id) === Number(item.product_id))?.images?.[0]?.src || '' })),
    });
  } catch (error) {
    console.error('WooCommerce order tracking failed:', error.message);
    res.status(502).json({ error: 'Order tracking is temporarily unavailable. Please try again shortly.' });
  }
});

app.post('/gf-api/orders', async (req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  const { customer, line_items, payment_method, create_account, password, bkash_sender_phone, bkash_transaction_id } = req.body || {};
  if (!customer?.first_name || !customer?.last_name || !customer?.email || !customer?.phone || !customer?.address_1 || !customer?.city || !Array.isArray(line_items) || !line_items.length) {
    return res.status(400).json({ error: 'Please complete your contact, delivery, and order details.' });
  }
  if (line_items.some(item => !Number.isInteger(Number(item.product_id)) || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
    return res.status(400).json({ error: 'One of the items in your bag has invalid order details.' });
  }
  if (!/^(013|014|015|016|017|018|019)\d{8}$/.test(String(customer.phone).replace(/\s+/g, ''))) {
    return res.status(400).json({ error: 'Enter an 11 digit Bangladesh phone number starting with 013, 014, 015, 016, 017, 018, or 019.' });
  }
  const shippingCharge = String(customer.city).trim().toLowerCase() === 'dhaka' ? 80 : 120;
  const isBkashPayment = payment_method === 'bkash';
  const bkashSenderPhone = String(bkash_sender_phone || '').replace(/\s+/g, '');
  const bkashTransactionId = String(bkash_transaction_id || '').trim();
  if (isBkashPayment && !/^(013|014|015|016|017|018|019)\d{8}$/.test(bkashSenderPhone)) {
    return res.status(400).json({ error: 'Enter the 11 digit number used to send the bKash payment.' });
  }
  if (isBkashPayment && !/^[a-zA-Z0-9]{5,32}$/.test(bkashTransactionId)) {
    return res.status(400).json({ error: 'Enter a valid bKash transaction ID.' });
  }
  if (create_account && (typeof password !== 'string' || password.length < 8)) {
    return res.status(400).json({ error: 'Choose a password with at least 8 characters to create an account.' });
  }
  try {
    const productChecks = await Promise.all(line_items.map(async item => {
      const response = await wooFetch(`products/${Number(item.product_id)}`, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) return null;
      return response.json();
    }));
    if (productChecks.some(product => !product)) return res.status(400).json({ error: 'One of the items in your bag is no longer available.' });
    const needsPriceConfirmation = productChecks.some(product => !product.price || !Number.isFinite(Number(product.price)));
    const billing = {
      first_name: customer.first_name, last_name: customer.last_name,
      email: customer.email, phone: customer.phone, address_1: customer.address_1,
      city: customer.city, postcode: customer.postcode || '', country: 'BD',
    };
    const response = await wooFetch('orders', {
      method: 'POST',
      body: JSON.stringify({
        payment_method: isBkashPayment ? 'bkash' : payment_method === 'bacs' ? 'bacs' : 'cod',
        payment_method_title: isBkashPayment ? 'bKash Send Money (awaiting verification)' : payment_method === 'bacs' ? 'Direct bank transfer' : 'Cash on delivery',
        set_paid: false,
        ...(needsPriceConfirmation ? { status: 'pending' } : isBkashPayment ? { status: 'on-hold' } : {}),
        billing, shipping: billing, line_items,
        ...(isBkashPayment ? { meta_data: [
          { key: '_gf_bkash_sender_phone', value: bkashSenderPhone },
          { key: '_gf_bkash_transaction_id', value: bkashTransactionId },
        ] } : {}),
        shipping_lines: [{ method_id: 'flat_rate', method_title: 'Delivery', total: String(shippingCharge) }],
      }),
      signal: AbortSignal.timeout(20000),
    });
    const order = await response.json();
    if (!response.ok) {
      console.error('WooCommerce order failed:', order.message || response.status);
      return res.status(response.status >= 500 ? 502 : 400).json({ error: order.message || 'The store could not accept this order. Please check product pricing and availability.' });
    }
    const adminNotes = [];
    if (needsPriceConfirmation) adminNotes.push('Storefront order needs product price confirmation before processing.');
    if (isBkashPayment) adminNotes.push(`Customer submitted bKash Send Money details; payment is NOT verified. Sender number: ${bkashSenderPhone}. Transaction ID: ${bkashTransactionId}. Verify the transaction in bKash before marking the order paid.`);
    if (adminNotes.length) {
      const noteResponse = await wooFetch(`orders/${order.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: adminNotes.join(' '), customer_note: false }),
        signal: AbortSignal.timeout(10000),
      });
      if (!noteResponse.ok) console.warn(`Order ${order.id} needs manual payment/price review; admin note was not added.`);
    }
    let accountCreated = false;
    let orderLinked = false;
    let accountMessage = '';
    let account = null;
    if (create_account) {
      try {
        const customerResponse = await wooFetch('customers', {
          method: 'POST',
          body: JSON.stringify({
            email: billing.email, password,
            first_name: billing.first_name, last_name: billing.last_name,
            billing, shipping: billing,
          }),
          signal: AbortSignal.timeout(20000),
        });
        const createdCustomer = await customerResponse.json();
        if (!customerResponse.ok) {
          accountMessage = customerResponse.status === 400
            ? 'Your order was placed, but an account could not be created. This email may already have an account; try signing in.'
            : 'Your order was placed, but the store could not create your account. Please contact Gadget Finity.';
        } else {
          accountCreated = true;
          account = customerView(createdCustomer);
          startSession(res, createdCustomer);
          const linkResponse = await wooFetch(`orders/${order.id}`, {
            method: 'PUT',
            body: JSON.stringify({ customer_id: createdCustomer.id }),
            signal: AbortSignal.timeout(15000),
          });
          orderLinked = linkResponse.ok;
          if (!orderLinked) accountMessage = 'Your account was created, but the order could not be linked to it. Contact Gadget Finity with your order number.';
        }
      } catch (accountError) {
        console.error('WooCommerce account creation failed:', accountError.message);
        accountMessage = 'Your order was placed, but account creation did not finish. Please contact Gadget Finity.';
      }
    }
    res.status(201).json({ id: order.id, number: order.number, status: order.status, paymentMethod: isBkashPayment ? 'bkash' : payment_method === 'bacs' ? 'bacs' : 'cod', needsPriceConfirmation, shippingCharge, accountCreated, orderLinked, accountMessage, account });
  } catch (error) {
    console.error('WooCommerce order request failed:', error.message);
    res.status(502).json({ error: 'The store could not be reached to place your order.' });
  }
});

app.use(express.static(path.join(root, 'dist')));
app.get('*path', (_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));

const port = process.env.PORT || 5173;
app.listen(port, '0.0.0.0', () => console.log(`Gadget Finity storefront listening on http://localhost:${port}`));
