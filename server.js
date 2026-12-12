import express from 'express';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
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
const wooFetch = async (endpoint, options = {}) => fetch(`${apiRoot}/wp-json/wc/v3/${endpoint}`, {
  ...options,
  headers: { Authorization: wooAuth(), ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  signal: options.signal || AbortSignal.timeout(15000),
});
const readStorefrontConfig = async () => JSON.parse(await readFile(storefrontConfigPath, 'utf8'));
const safeText = (value, max, fallback = '') => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : fallback;
const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : fallback;
const safeAsset = value => {
  const asset = safeText(value, 1200);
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
      categoryId: /^\d+$/.test(String(section?.categoryId || '')) ? String(section.categoryId) : '',
      layout: section?.layout === 'grid' ? 'grid' : 'rail',
      sort: ['menu_order', 'newest', 'price_asc', 'price_desc', 'name_asc'].includes(section?.sort) ? section.sort : 'menu_order',
      limit: Math.max(1, Math.min(30, Number.parseInt(section?.limit, 10) || 6)),
      offset: Math.max(0, Math.min(100, Number.parseInt(section?.offset, 10) || 0)),
    };
  });
  return {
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

app.post('/api/account/login', async (req, res) => {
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

app.get('/api/account/me', async (req, res) => {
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

app.get('/api/account/orders', async (req, res) => {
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

app.patch('/api/account/profile', async (req, res) => {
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

app.post('/api/account/password', async (req, res) => {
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

app.post('/api/account/logout', (req, res) => {
  const session = readSession(req);
  if (session) accountSessions.delete(session.token);
  res.set('Set-Cookie', 'gf_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.json({ loggedOut: true });
});

app.get('/api/admin/session', (req, res) => res.json({ loggedIn: Boolean(readAdminSession(req)) }));

app.post('/api/admin/login', (req, res) => {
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

app.post('/api/admin/logout', (req, res) => {
  const session = readAdminSession(req);
  if (session) adminSessions.delete(session.token);
  adminCookie(res, '', 0);
  res.json({ loggedIn: false });
});

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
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

app.get('/api/admin/products', requireAdmin, async (req, res) => {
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

app.patch('/api/admin/products/:id', requireAdmin, async (req, res) => {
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

app.post('/api/admin/products', requireAdmin, async (req, res) => {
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

app.get('/api/admin/orders', requireAdmin, async (req, res) => {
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

app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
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

app.get('/api/store-config', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await readStorefrontConfig());
  } catch (error) {
    console.error('Storefront configuration read failed:', error.message);
    res.status(500).json({ error: 'Storefront settings could not be loaded.' });
  }
});

app.put('/api/admin/store-config', requireAdmin, async (req, res) => {
  try {
    const config = sanitizeStorefrontConfig(req.body);
    const temporaryPath = `${storefrontConfigPath}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, storefrontConfigPath);
    res.json({ config, saved: true });
  } catch (error) {
    console.error('Storefront configuration save failed:', error.message);
    res.status(500).json({ error: 'Storefront settings could not be saved.' });
  }
});

app.post('/api/admin/logo', requireAdmin, express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb' }), async (req, res) => {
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
    const uploadDirectory = path.join(root, 'public', 'assets', 'uploads');
    await mkdir(uploadDirectory, { recursive: true });
    const filename = `footer-logo-${randomBytes(8).toString('hex')}.${extension}`;
    await writeFile(path.join(uploadDirectory, filename), body, { flag: 'wx' });
    res.status(201).json({ url: `/assets/uploads/${filename}` });
  } catch (error) {
    console.error('Footer logo upload failed:', error.message);
    res.status(500).json({ error: 'The logo image could not be saved.' });
  }
});

app.get('/api/products', async (_req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  try {
    const auth = Buffer.from(`${key}:${secret}`).toString('base64');
    const headers = { Authorization: `Basic ${auth}` };
    const [productsResponse, categoriesResponse] = await Promise.all([
      fetch(`${apiRoot}/wp-json/wc/v3/products?per_page=100&status=publish`, { headers, signal: AbortSignal.timeout(15000) }),
      fetch(`${apiRoot}/wp-json/wc/v3/products/categories?per_page=100`, { headers, signal: AbortSignal.timeout(15000) }),
    ]);
    if (!productsResponse.ok) throw new Error(`Products API returned ${productsResponse.status}`);
    const products = await productsResponse.json();
    const categories = categoriesResponse.ok ? await categoriesResponse.json() : [];
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json({ products, categories, source: 'woocommerce' });
  } catch (error) {
    console.error('WooCommerce request failed:', error.message);
    res.status(502).json({ error: 'The product catalog could not be reached.' });
  }
});

app.get('/api/search', async (req, res) => {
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

app.get('/api/menu', async (_req, res) => {
  try {
    const pageResponse = await fetch(apiRoot, { signal: AbortSignal.timeout(12000) });
    if (!pageResponse.ok) throw new Error(`WordPress homepage returned ${pageResponse.status}`);
    const pageHtml = await pageResponse.text();
    // Classic WordPress menus are rendered in the theme HTML; the REST navigation
    // endpoint only represents block menus and was not the visible Primary Menu.
    const menuMarkup = pageHtml.match(/<ul\b[^>]*\bid=["']menu-(?:primary|main)-menu["'][^>]*>([\s\S]*?)<\/ul>/i)?.[1];
    const decode = value => value.replace(/<[^>]*>/g, ' ').replace(/&amp;|&#0*38;/g, '&').replace(/&#0*39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const makeItem = (url, labelHtml) => ({
      label: decode(labelHtml), url,
      path: (() => { try { return new URL(url, apiRoot).pathname; } catch { return '/'; } })(),
      internal: (() => { try { return new URL(url, apiRoot).origin === apiRoot; } catch { return false; } })(),
    });
    let items = menuMarkup ? [...menuMarkup.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, url, label]) => makeItem(url, label)).filter(item => item.label && item.url) : [];
    let menuName = 'Primary Menu';
    if (!items.length) {
      const response = await fetch(`${apiRoot}/wp-json/wp/v2/navigation?per_page=100`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`WordPress navigation returned ${response.status}`);
      const menus = await response.json();
      const menu = menus.find(item => /primary/i.test(item.title?.rendered || item.slug || ''))
        || menus.find(item => /main[- ]menu/i.test(`${item.title?.rendered || ''} ${item.slug || ''}`)) || menus[0];
      if (menu) {
        menuName = menu.title?.rendered || menu.slug;
        items = [...(menu.content?.rendered || '').matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(([, url, label]) => makeItem(url, label)).filter(item => item.label && item.url);
      }
    }
    res.set('Cache-Control', 'no-store');
    res.json({
      items, menu: menuName, source: 'wordpress-primary-menu',
      utilityLinks: {
        about: '#story',
        storeLocator: `${apiRoot}/contact/`,
        contact: `${apiRoot}/contact/`,
        trackOrder: `${apiRoot}/my-account-2/`,
        phone: 'tel:+8801959130037',
      },
    });
  } catch (error) {
    console.error('WordPress navigation sync failed:', error.message);
    res.status(502).json({ error: 'WordPress navigation is temporarily unavailable.' });
  }
});

app.post('/api/orders', async (req, res) => {
  if (!key || !secret) return res.status(503).json({ error: 'WooCommerce API credentials are not configured.' });
  const { customer, line_items, payment_method, create_account, password } = req.body || {};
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
  if (create_account && (typeof password !== 'string' || password.length < 8)) {
    return res.status(400).json({ error: 'Choose a password with at least 8 characters to create an account.' });
  }
  try {
    const auth = Buffer.from(`${key}:${secret}`).toString('base64');
    const productChecks = await Promise.all(line_items.map(async item => {
      const response = await fetch(`${apiRoot}/wp-json/wc/v3/products/${Number(item.product_id)}`, {
        headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(15000),
      });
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
    const response = await fetch(`${apiRoot}/wp-json/wc/v3/orders`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        payment_method: payment_method === 'bacs' ? 'bacs' : 'cod',
        payment_method_title: payment_method === 'bacs' ? 'Direct bank transfer' : 'Cash on delivery',
        set_paid: false,
        ...(needsPriceConfirmation ? {
          status: 'pending',
        } : {}),
        billing, shipping: billing, line_items,
        shipping_lines: [{ method_id: 'flat_rate', method_title: 'Delivery', total: String(shippingCharge) }],
      }),
      signal: AbortSignal.timeout(20000),
    });
    const order = await response.json();
    if (!response.ok) {
      console.error('WooCommerce order failed:', order.message || response.status);
      return res.status(response.status >= 500 ? 502 : 400).json({ error: order.message || 'The store could not accept this order. Please check product pricing and availability.' });
    }
    if (needsPriceConfirmation) {
      const noteResponse = await fetch(`${apiRoot}/wp-json/wc/v3/orders/${order.id}/notes`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Storefront order needs product price confirmation before processing.', customer_note: false }),
        signal: AbortSignal.timeout(10000),
      });
      if (!noteResponse.ok) console.warn(`Order ${order.id} is pending price confirmation; admin note was not added.`);
    }
    let accountCreated = false;
    let orderLinked = false;
    let accountMessage = '';
    let account = null;
    if (create_account) {
      try {
        const customerResponse = await fetch(`${apiRoot}/wp-json/wc/v3/customers`, {
          method: 'POST',
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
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
          const linkResponse = await fetch(`${apiRoot}/wp-json/wc/v3/orders/${order.id}`, {
            method: 'PUT',
            headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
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
    res.status(201).json({ id: order.id, number: order.number, status: order.status, needsPriceConfirmation, shippingCharge, accountCreated, orderLinked, accountMessage, account });
  } catch (error) {
    console.error('WooCommerce order request failed:', error.message);
    res.status(502).json({ error: 'The store could not be reached to place your order.' });
  }
});

app.use(express.static(path.join(root, 'dist')));
app.get('*path', (_req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));

const port = process.env.PORT || 5173;
app.listen(port, '0.0.0.0', () => console.log(`Gadget Finity storefront listening on http://localhost:${port}`));
