import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = (process.env.WC_STORE_URL || 'https://admin.gadgetfinity.store').replace(/\/$/, '');
const key = process.env.WC_CONSUMER_KEY;
const secret = process.env.WC_CONSUMER_SECRET;
const accountSessions = new Map();

app.use(express.json({ limit: '32kb' }));

const wooAuth = () => `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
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
    const response = await fetch(`${apiRoot}/wp-json/wp/v2/navigation?per_page=100`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`WordPress navigation returned ${response.status}`);
    const menus = await response.json();
    const menu = menus.find(item => /primary/i.test(item.title?.rendered || item.slug || ''))
      || menus.find(item => /main[- ]menu/i.test(`${item.title?.rendered || ''} ${item.slug || ''}`))
      || menus[0];
    if (!menu) return res.json({ items: [], source: 'wordpress' });
    const html = menu.content?.rendered || '';
    const items = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
      .map(([, url, labelHtml]) => ({
        label: labelHtml.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0*39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(),
        url,
        path: (() => { try { return new URL(url, apiRoot).pathname; } catch { return '/'; } })(),
        internal: (() => { try { return new URL(url, apiRoot).origin === apiRoot; } catch { return false; } })(),
      }))
      .filter(item => item.label && item.url);
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
    res.json({ items, menu: menu.title?.rendered || menu.slug, source: 'wordpress' });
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
