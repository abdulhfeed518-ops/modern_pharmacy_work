import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'server.mjs');
const serverDir = dirname(serverFile);
let child;
let baseUrl;
let dataDir;
let processOutput = '';

async function reservePort() {
  const socket = createServer();
  await new Promise((resolveListen, reject) => {
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', resolveListen);
  });
  const port = socket.address().port;
  await new Promise((resolveClose, reject) => socket.close(error => error ? reject(error) : resolveClose()));
  return port;
}

before(async () => {
  dataDir = await mkdtemp(resolve(tmpdir(), 'modern-pharmacy-ci-'));
  const port = await reservePort();
  baseUrl = `http://127.0.0.1:${port}`;

  child = spawn(process.execPath, [serverFile], {
    cwd: serverDir,
    env: {
      ...process.env,
      PHARMACY_DATA: dataDir,
      PHARMACY_HOST: '127.0.0.1',
      PHARMACY_PORT: String(port)
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', chunk => { processOutput += chunk.toString(); });
  child.stderr.on('data', chunk => { processOutput += chunk.toString(); });

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Pharmacy server exited before starting.\n${processOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/public-config`);
      if (response.ok) return;
    } catch {
      // The server may still be starting.
    }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 150));
  }
  throw new Error(`Pharmacy server did not start in time.\n${processOutput}`);
});

after(async () => {
  if (child && child.exitCode === null) {
    await new Promise(resolveExit => {
      child.once('exit', resolveExit);
      child.kill();
    });
  }
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

async function demoLogin(role) {
  const response = await fetch(`${baseUrl}/api/demo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role })
  });
  assert.equal(response.status, 200, await response.text());
  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  assert.ok(cookie?.startsWith('session='), `The ${role} demo session should be created`);
  return cookie;
}

async function registerCustomer(name, email) {
  const response = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email, password: 'TestPassword!2026' })
  });
  assert.equal(response.status, 200, await response.text());
  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  assert.ok(cookie?.startsWith('session='), 'Registration should create a customer session');
  return cookie;
}

test('customer can browse, place an order, and see only their own orders', async () => {
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /الصيدلية الإلكترونية الحديثة/);

  const configResponse = await fetch(`${baseUrl}/api/public-config`);
  assert.equal(configResponse.status, 200);
  const config = await configResponse.json();
  assert.equal(config.feature_catalog, '1');

  const customerCookie = await registerCustomer('عميل الاختبار الأول', 'first-customer@example.test');
  const meResponse = await fetch(`${baseUrl}/api/me`, { headers: { cookie: customerCookie } });
  assert.equal(meResponse.status, 200);
  assert.equal((await meResponse.json()).role, 'customer');

  const productsResponse = await fetch(`${baseUrl}/api/products`, { headers: { cookie: customerCookie } });
  assert.equal(productsResponse.status, 200);
  const products = await productsResponse.json();
  const product = products.find(item => item.active && item.stock > 0);
  assert.ok(product, 'The demo catalog should contain an in-stock product');
  const originalStock = product.stock;

  const methodsResponse = await fetch(`${baseUrl}/api/payment-methods`);
  assert.equal(methodsResponse.status, 200);
  const methods = await methodsResponse.json();
  const cashMethod = methods.find(method => method.code === 'cash-on-delivery' && method.active);
  assert.ok(cashMethod, 'Cash on delivery should be available in the demo environment');

  const orderResponse = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { cookie: customerCookie, 'content-type': 'application/json' },
    body: JSON.stringify({
      kind: 'catalog',
      name: 'عميل الاختبار الأول',
      phone: '771000001',
      address: 'صنعاء - عنوان تجريبي للاختبار',
      payment_method_id: cashMethod.id,
      items: [{ id: product.id, quantity: 1 }]
    })
  });
  const createdText = await orderResponse.text();
  assert.equal(orderResponse.status, 201, createdText);
  const created = JSON.parse(createdText);
  assert.ok(Number.isInteger(created.id), 'The order should receive an integer ID');

  const ordersResponse = await fetch(`${baseUrl}/api/orders`, { headers: { cookie: customerCookie } });
  assert.equal(ordersResponse.status, 200);
  const orders = await ordersResponse.json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].id, created.id);
  assert.equal(orders[0].state, 'pending');
  assert.equal(orders[0].items.length, 1);
  assert.equal(orders[0].items[0].quantity, 1);
  assert.equal(orders[0].payments[0].method, 'الدفع عند الاستلام');
  assert.equal(orders[0].events.at(-1).state, 'pending');

  // Cash on delivery must remain assignable even if its prepaid flag was misconfigured.
  const adminCookie = await demoLogin('admin');
  const adminResponse = await fetch(`${baseUrl}/api/admin`, { headers: { cookie: adminCookie } });
  assert.equal(adminResponse.status, 200);
  const adminData = await adminResponse.json();
  const agent = adminData.agents.find(item => item.active);
  assert.ok(agent, 'An active delivery agent should be available');

  const methodUpdate = await fetch(`${baseUrl}/api/payment-methods/${cashMethod.id}`, {
    method: 'PATCH',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({
      name: cashMethod.name,
      kind: 'cash',
      mode: 'manual',
      account_name: '',
      account_number: '',
      instructions: cashMethod.instructions || '',
      checkout_url: '',
      active: true,
      requires_prepaid: true,
      sort_order: cashMethod.sort_order || 0
    })
  });
  assert.equal(methodUpdate.status, 200, await methodUpdate.text());

  const readyResponse = await fetch(`${baseUrl}/api/orders/${created.id}`, {
    method: 'PATCH',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ state: 'ready' })
  });
  assert.equal(readyResponse.status, 200, await readyResponse.text());

  const assignResponse = await fetch(`${baseUrl}/api/orders/${created.id}`, {
    method: 'PATCH',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ state: 'assigned', agent_id: agent.id })
  });
  assert.equal(assignResponse.status, 200, await assignResponse.text());
  const assignedOrders = await (await fetch(`${baseUrl}/api/orders`, { headers: { cookie: adminCookie } })).json();
  assert.equal(assignedOrders.find(item => item.id === created.id).state, 'assigned');

  const refreshedProducts = await (await fetch(`${baseUrl}/api/products`, { headers: { cookie: customerCookie } })).json();
  assert.equal(refreshedProducts.find(item => item.id === product.id).stock, originalStock - 1);

  const secondCookie = await registerCustomer('عميل الاختبار الثاني', 'second-customer@example.test');
  const secondOrders = await fetch(`${baseUrl}/api/orders`, { headers: { cookie: secondCookie } });
  assert.equal(secondOrders.status, 200);
  assert.deepEqual(await secondOrders.json(), [], 'A customer must not see another customer orders');

  const anonymousOrders = await fetch(`${baseUrl}/api/orders`);
  assert.equal(anonymousOrders.status, 401, 'Order history must require a signed-in customer');
});

test('admin can confirm a submitted wallet payment and record it in accounting', async () => {
  const adminCookie = await demoLogin('admin');
  const customerCookie = await registerCustomer('عميل الدفع', 'payment-customer@example.test');
  const products = await (await fetch(`${baseUrl}/api/products`, { headers: { cookie: customerCookie } })).json();
  const product = products.find(item => item.active && item.stock > 0);
  assert.ok(product, 'A product should be available for the payment test');
  const methods = await (await fetch(`${baseUrl}/api/payment-methods`)).json();
  const wallet = methods.find(method => method.kind === 'wallet' && method.active);
  assert.ok(wallet, 'An active wallet method should be available');

  const orderResponse = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { cookie: customerCookie, 'content-type': 'application/json' },
    body: JSON.stringify({
      kind: 'catalog',
      name: 'عميل الدفع',
      phone: '771000002',
      address: 'صنعاء - عنوان اختبار الدفع',
      payment_method_id: wallet.id,
      items: [{ id: product.id, quantity: 1 }]
    })
  });
  const orderText = await orderResponse.text();
  assert.equal(orderResponse.status, 201, orderText);
  const order = JSON.parse(orderText);

  const submitResponse = await fetch(`${baseUrl}/api/orders/${order.id}/payments`, {
    method: 'POST',
    headers: { cookie: customerCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ method_id: wallet.id, reference: 'TEST-TRANSFER-2026' })
  });
  assert.equal(submitResponse.status, 201, await submitResponse.text());

  const pendingPayments = await (await fetch(`${baseUrl}/api/payments`, { headers: { cookie: adminCookie } })).json();
  const payment = pendingPayments.find(item => item.order_id === order.id);
  assert.ok(payment, 'The submitted wallet payment should appear in admin review');
  assert.equal(payment.status, 'pending');

  const confirmResponse = await fetch(`${baseUrl}/api/payments/${payment.id}`, {
    method: 'PATCH',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'confirmed' })
  });
  assert.equal(confirmResponse.status, 200, await confirmResponse.text());

  const refreshedPayments = await (await fetch(`${baseUrl}/api/payments`, { headers: { cookie: adminCookie } })).json();
  assert.equal(refreshedPayments.find(item => item.id === payment.id).status, 'confirmed');
  const accounting = await (await fetch(`${baseUrl}/api/accounting`, { headers: { cookie: adminCookie } })).json();
  assert.ok(accounting.entries.some(entry => entry.payment_id === payment.id && entry.type === 'income'),
    'A confirmed payment should create an income ledger entry');
});
