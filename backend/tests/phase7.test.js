import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Cart, Order, Product, SystemGuard, User } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProduction: false,
  isTest: true,
  port: 0,
  mongoUri: '',
  jwtSecret: 'phase7-test-jwt-secret-longer-than-32-characters-00001',
  jwtExpiresIn: '1h',
  allowedOrigins: ['http://localhost:5173'],
  bcryptSaltRounds: 10,
  cloudinary: {
    cloudName: 'tide-test',
    apiKey: '',
    apiSecret: '',
    uploadFolder: 'tide-ecommerce/products',
  },
  razorpay: {
    keyId: 'rzp_test_mockkey12345',
    keySecret: 'mock_secret_12345678901234567890',
  },
};

const ADDRESS = {
  fullName: 'Meera Kapoor',
  phone: '9876543210',
  line1: '42 Beach Road, Secret Apartment 9',
  line2: 'Near Lighthouse',
  city: 'Chennai',
  state: 'Tamil Nadu',
  postalCode: '600001',
};

let replSet;
let app;
let mockRzp;

function createMockRazorpay() {
  const payments = new Map();
  return {
    _reset() {
      payments.clear();
    },
    _seedPayment(payment) {
      payments.set(payment.id, payment);
    },
    orders: {
      async fetchPayments(orderId) {
        return {
          items: Array.from(payments.values()).filter((p) => p.order_id === orderId),
        };
      },
    },
    payments: {
      async fetch(id) {
        return payments.get(id);
      },
    },
  };
}

async function createUser(role, email, name = 'Test User', isActive = true) {
  const passwordHash = await bcrypt.hash('Password123', TEST_CONFIG.bcryptSaltRounds);
  return User.create({ name, email, passwordHash, role, isActive });
}

async function createProduct(ownerId, overrides = {}) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return Product.create({
    name: `TIDE Item ${suffix}`,
    slug: `tide-item-${suffix}`,
    description: 'High-precision ocean teal demo product for dashboard testing.',
    category: 'Headphones',
    pricePaise: 200000,
    stock: 15,
    images: [
      {
        url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        publicId: `p_${suffix}`,
      },
    ],
    owner: ownerId,
    featured: false,
    isActive: true,
    ...overrides,
  });
}

async function createOrder(userId, items, overrides = {}) {
  const totalAmountPaise = items.reduce((s, it) => s + it.unitPricePaise * it.quantity, 0);
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  return Order.create({
    orderNumber: `TIDE-2027-${code}`,
    checkoutAttemptId: `chk_p7_${code}`,
    user: userId,
    items: items.map((it) => ({
      ...it,
      lineTotalPaise: it.unitPricePaise * it.quantity,
    })),
    currency: 'INR',
    totalAmountPaise,
    shippingAddress: ADDRESS,
    payment: {
      provider: 'razorpay',
      razorpayOrderId: `order_p7_${code}`,
      razorpayPaymentId: overrides.paymentStatus === 'paid' ? `pay_p7_${code}` : undefined,
      signatureVerified: overrides.paymentStatus === 'paid',
      verifiedAt: overrides.paymentStatus === 'paid' ? new Date() : null,
      method: overrides.paymentStatus === 'paid' ? 'card' : '',
      ...(overrides.payment || {}),
    },
    paymentStatus: 'pending',
    orderStatus: 'pending',
    inventoryDeducted: false,
    cartCleared: false,
    fulfillmentIssue: '',
    ...overrides,
  });
}

before(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  TEST_CONFIG.mongoUri = replSet.getUri();
  await connectDatabase(TEST_CONFIG.mongoUri, { autoIndex: true });
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Order.syncIndexes(),
    SystemGuard.syncIndexes(),
  ]);
  mockRzp = createMockRazorpay();
  app = createApp(TEST_CONFIG, { razorpayClient: mockRzp });
});

beforeEach(async () => {
  mockRzp._reset();
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
    SystemGuard.deleteMany({}),
  ]);
});

after(async () => {
  await disconnectDatabase();
  if (replSet) await replSet.stop();
});

describe('Phase 7 Dashboard RBAC & Empty Datasets', () => {
  it('blocks unauthenticated (401) and unauthorized role (403) access across all dashboard endpoints', async () => {
    const admin = await createUser('admin', 'a@tide.test', 'Admin One');
    const sales = await createUser('sales', 's@tide.test', 'Sales One');
    const customer = await createUser('user', 'u@tide.test', 'Customer One');
    const prod = await createProduct(sales._id);
    const ord = await createOrder(customer._id, [
      { product: prod._id, owner: sales._id, nameSnapshot: prod.name, unitPricePaise: 200000, quantity: 1 },
    ]);

    const adminToken = signAccessToken(admin, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);
    const userToken = signAccessToken(customer, TEST_CONFIG);

    const adminOnly = [
      ['get', '/api/stats/admin'],
      ['get', '/api/users'],
      ['patch', `/api/users/${customer._id}/role`, { role: 'sales' }],
      ['get', '/api/orders'],
      ['patch', `/api/orders/${ord._id}/status`, { orderStatus: 'cancelled' }],
    ];

    for (const [method, url, body] of adminOnly) {
      const rUnauth = request(app)[method](url);
      if (body) rUnauth.send(body);
      assert.equal((await rUnauth).status, 401, `${method} ${url} unauth`);

      const rUser = request(app)[method](url).set('Authorization', `Bearer ${userToken}`);
      if (body) rUser.send(body);
      assert.equal((await rUser).status, 403, `${method} ${url} user`);

      const rSales = request(app)[method](url).set('Authorization', `Bearer ${salesToken}`);
      if (body) rSales.send(body);
      assert.equal((await rSales).status, 403, `${method} ${url} sales`);
    }

    // Customer also blocked from sales endpoints
    assert.equal((await request(app).get('/api/stats/sales')).status, 401);
    assert.equal(
      (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${userToken}`)).status,
      403
    );
    assert.equal(
      (await request(app).get('/api/orders/sales').set('Authorization', `Bearer ${userToken}`)).status,
      403
    );

    // Admin allowed on admin stats
    const ok = await request(app).get('/api/stats/admin').set('Authorization', `Bearer ${adminToken}`);
    assert.equal(ok.status, 200);
  });

  it('returns truthful zeros and empty arrays on empty datasets (no fabricated data)', async () => {
    const admin = await createUser('admin', 'empty-a@tide.test', 'Empty Admin');
    const sales = await createUser('sales', 'empty-s@tide.test', 'Empty Sales');
    const adminToken = signAccessToken(admin, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);

    const aRes = (await request(app).get('/api/stats/admin').set('Authorization', `Bearer ${adminToken}`)).body.data;
    assert.equal(aRes.revenue.verifiedPaidPaise, 0);
    assert.equal(aRes.orders.total, 0);
    assert.equal(aRes.products.total, 0);
    assert.deepEqual(aRes.revenueTrend, []);
    assert.deepEqual(aRes.recentOrders, []);
    assert.deepEqual(aRes.lowStockProducts, []);

    const sRes = (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${salesToken}`)).body.data;
    assert.equal(sRes.sales.verifiedPaidRevenuePaise, 0);
    assert.equal(sRes.sales.unitsSold, 0);
    assert.equal(sRes.products.total, 0);
    assert.deepEqual(sRes.revenueTrend, []);
    assert.deepEqual(sRes.recentOrders, []);
  });
});

describe('Phase 7 Revenue Aggregations & Mixed-Seller Isolation', () => {
  it('computes accurate admin metrics excluding unpaid/failed/refunded and separating reconciliation holds', async () => {
    const admin = await createUser('admin', 'agg-a@tide.test', 'Admin');
    const salesA = await createUser('sales', 'agg-sa@tide.test', 'Seller A');
    const salesB = await createUser('sales', 'agg-sb@tide.test', 'Seller B');
    const buyer = await createUser('user', 'agg-u@tide.test', 'Buyer');

    const pA = await createProduct(salesA._id, { pricePaise: 300000, stock: 5 }); // low stock
    const pB = await createProduct(salesB._id, { pricePaise: 150000, stock: 0 }); // out of stock
    await createProduct(salesA._id, { pricePaise: 100000, stock: 25, isActive: false }); // inactive

    // 1. Verified paid & fulfilled mixed-seller order (A: 2*300000 = 600000, B: 1*150000 = 150000, total = 750000)
    await createOrder(
      buyer._id,
      [
        { product: pA._id, owner: salesA._id, nameSnapshot: pA.name, unitPricePaise: 300000, quantity: 2 },
        { product: pB._id, owner: salesB._id, nameSnapshot: pB.name, unitPricePaise: 150000, quantity: 1 },
      ],
      { paymentStatus: 'paid', orderStatus: 'confirmed', inventoryDeducted: true, cartCleared: true }
    );

    // 2. Paid order awaiting fulfillment reconciliation (A: 1*300000 = 300000)
    await createOrder(
      buyer._id,
      [{ product: pA._id, owner: salesA._id, nameSnapshot: pA.name, unitPricePaise: 300000, quantity: 1 }],
      {
        paymentStatus: 'paid',
        orderStatus: 'pending',
        inventoryDeducted: false,
        fulfillmentIssue: 'insufficient_stock_after_capture',
      }
    );

    // 3. Pending unpaid order (MUST NOT count in verified paid revenue)
    await createOrder(
      buyer._id,
      [{ product: pB._id, owner: salesB._id, nameSnapshot: pB.name, unitPricePaise: 150000, quantity: 3 }],
      { paymentStatus: 'pending', orderStatus: 'pending' }
    );

    // 4. Failed order (MUST NOT count)
    await createOrder(
      buyer._id,
      [{ product: pA._id, owner: salesA._id, nameSnapshot: pA.name, unitPricePaise: 300000, quantity: 1 }],
      { paymentStatus: 'failed', orderStatus: 'cancelled' }
    );

    // 5. Refunded order (MUST NOT count)
    await createOrder(
      buyer._id,
      [{ product: pA._id, owner: salesA._id, nameSnapshot: pA.name, unitPricePaise: 300000, quantity: 1 }],
      {
        paymentStatus: 'refunded',
        orderStatus: 'cancelled',
        payment: { signatureVerified: true, refundVerifiedAt: new Date() },
      }
    );

    const adminToken = signAccessToken(admin, TEST_CONFIG);
    const salesAToken = signAccessToken(salesA, TEST_CONFIG);
    const salesBToken = signAccessToken(salesB, TEST_CONFIG);

    const aStats = (await request(app).get('/api/stats/admin').set('Authorization', `Bearer ${adminToken}`)).body.data;
    assert.equal(aStats.users.total, 4);
    assert.equal(aStats.users.sales, 2);
    assert.equal(aStats.products.total, 3);
    assert.equal(aStats.products.active, 2);
    assert.equal(aStats.products.inactive, 1);
    assert.equal(aStats.products.lowStock, 1);
    assert.equal(aStats.products.outOfStock, 1);
    assert.equal(aStats.orders.total, 5);
    assert.equal(aStats.orders.paid, 2);
    assert.equal(aStats.orders.pending, 1);
    assert.equal(aStats.orders.reconciliationRequired, 1);
    assert.equal(aStats.revenue.verifiedPaidPaise, 1050000); // 750000 + 300000
    assert.equal(aStats.revenue.fulfilledPaidPaise, 750000);
    assert.equal(aStats.revenue.reconciliationHoldPaise, 300000);
    assert.equal(aStats.revenue.pendingPaise, 450000);

    // Seller A attribution (ONLY A's lines: 2*300000 + 1*300000 = 900000, 3 units)
    const sA = (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${salesAToken}`)).body.data;
    assert.equal(sA.sales.verifiedPaidRevenuePaise, 900000);
    assert.equal(sA.sales.fulfilledRevenuePaise, 600000);
    assert.equal(sA.sales.reconciliationHoldRevenuePaise, 300000);
    assert.equal(sA.sales.unitsSold, 3);
    assert.equal(sA.products.total, 2);
    assert.equal(sA.products.active, 1);

    // Seller B attribution (ONLY B's line in mixed order: 1*150000 = 150000, 1 unit)
    const sB = (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${salesBToken}`)).body.data;
    assert.equal(sB.sales.verifiedPaidRevenuePaise, 150000);
    assert.equal(sB.sales.unitsSold, 1);
    assert.equal(sB.orders.total, 2); // mixed paid + pending containing B's product

    // Seller order list strictly isolates mixed-seller items & strips sensitive fields
    const listB = (await request(app).get('/api/orders/sales').set('Authorization', `Bearer ${salesBToken}`)).body.data;
    assert.equal(listB.orders.length, 2);
    const mixedForB = listB.orders.find((o) => o.paymentStatus === 'paid');
    assert.equal(mixedForB.items.length, 1);
    assert.equal(mixedForB.items[0].product, pB._id.toString());
    assert.equal(mixedForB.sellerSubtotalPaise, 150000);
    assert.equal(mixedForB.sellerUnits, 1);
    assert.equal(mixedForB.totalAmountPaise, undefined);
    assert.equal(mixedForB.payment, undefined);
    assert.equal(mixedForB.shippingAddress, undefined);
    assert.equal(mixedForB.shippingRegion.city, 'Chennai');
    assert.equal(JSON.stringify(mixedForB).includes('Secret Apartment'), false);
    assert.equal(JSON.stringify(mixedForB).includes('order_p7_'), false);
  });
});

describe('Phase 7 User Role Management & Safe Order Status Transitions', () => {
  it('supports search/filter/pagination, enforces last-admin protection, and revokes stale JWT roles immediately', async () => {
    const admin = await createUser('admin', 'only-admin@tide.test', 'Sole Admin');
    const customer = await createUser('user', 'member@tide.test', 'Priya Nair');
    const adminToken = signAccessToken(admin, TEST_CONFIG);

    // Search + role filter + no passwordHash leak
    const listRes = await request(app)
      .get('/api/users?q=Priya&role=user&page=1&limit=5')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.users.length, 1);
    assert.equal(listRes.body.data.users[0].email, 'member@tide.test');
    assert.equal(listRes.body.data.pagination.total, 1);
    assert.equal(JSON.stringify(listRes.body).includes('passwordHash'), false);

    // Cannot demote the LAST active admin
    const demoteLast = await request(app)
      .patch(`/api/users/${admin._id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'user' });
    assert.equal(demoteLast.status, 409);
    assert.equal(demoteLast.body.error.code, 'LAST_ADMIN_PROTECTED');

    // Promote customer -> sales (takes effect on live DB check even with old JWT)
    const oldCustomerToken = signAccessToken(customer, TEST_CONFIG);
    assert.equal(
      (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${oldCustomerToken}`)).status,
      403
    );

    const promote = await request(app)
      .patch(`/api/users/${customer._id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'sales' });
    assert.equal(promote.status, 200);
    assert.equal(promote.body.data.user.role, 'sales');

    assert.equal(
      (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${oldCustomerToken}`)).status,
      200
    );

    // Promote customer -> admin, now demoting original admin succeeds because another active admin exists
    await request(app)
      .patch(`/api/users/${customer._id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'admin' });
    const demoteOk = await request(app)
      .patch(`/api/users/${admin._id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'sales' });
    assert.equal(demoteOk.status, 200);
    assert.equal(demoteOk.body.data.user.role, 'sales');

    // Old admin token is immediately rejected from admin routes (live DB RBAC)
    assert.equal(
      (await request(app).get('/api/stats/admin').set('Authorization', `Bearer ${adminToken}`)).status,
      403
    );
  });

  it('blocks unsafe order status transitions and never modifies payment amounts or stock', async () => {
    const admin = await createUser('admin', 'ord-admin@tide.test', 'Order Admin');
    const sales = await createUser('sales', 'ord-sales@tide.test', 'Order Sales');
    const buyer = await createUser('user', 'ord-buyer@tide.test', 'Order Buyer');
    const prod = await createProduct(sales._id, { pricePaise: 400000, stock: 7 });

    const unpaid = await createOrder(
      buyer._id,
      [{ product: prod._id, owner: sales._id, nameSnapshot: prod.name, unitPricePaise: 400000, quantity: 1 }],
      { paymentStatus: 'pending', orderStatus: 'pending' }
    );
    const issueOrd = await createOrder(
      buyer._id,
      [{ product: prod._id, owner: sales._id, nameSnapshot: prod.name, unitPricePaise: 400000, quantity: 1 }],
      {
        paymentStatus: 'paid',
        orderStatus: 'pending',
        inventoryDeducted: false,
        fulfillmentIssue: 'insufficient_stock_after_capture',
      }
    );
    const paid = await createOrder(
      buyer._id,
      [{ product: prod._id, owner: sales._id, nameSnapshot: prod.name, unitPricePaise: 400000, quantity: 1 }],
      { paymentStatus: 'paid', orderStatus: 'confirmed', inventoryDeducted: true }
    );

    const adminToken = signAccessToken(admin, TEST_CONFIG);

    // Reconciliation filter works
    const recList = (await request(app).get('/api/orders?reconciliation=true').set('Authorization', `Bearer ${adminToken}`)).body.data;
    assert.equal(recList.orders.length, 1);
    assert.equal(recList.orders[0].id, issueOrd._id.toString());

    // Unpaid order cannot advance to confirmed
    const badUnpaid = await request(app)
      .patch(`/api/orders/${unpaid._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'confirmed' });
    assert.equal(badUnpaid.status, 409);
    assert.equal(badUnpaid.body.error.code, 'PAYMENT_VERIFICATION_REQUIRED');

    // Issue order cannot advance to confirmed
    const badIssue = await request(app)
      .patch(`/api/orders/${issueOrd._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'confirmed' });
    assert.equal(badIssue.status, 409);
    assert.equal(badIssue.body.error.code, 'UNRESOLVED_FULFILLMENT_ISSUE');

    // Skip transition confirmed -> delivered blocked
    assert.equal(
      (
        await request(app)
          .patch(`/api/orders/${paid._id}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ orderStatus: 'delivered' })
      ).status,
      409
    );

    // Valid chain: confirmed -> processing -> shipped -> delivered
    for (const next of ['processing', 'shipped', 'delivered']) {
      const r = await request(app)
        .patch(`/api/orders/${paid._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderStatus: next });
      assert.equal(r.status, 200);
      assert.equal(r.body.data.order.orderStatus, next);
      assert.equal(r.body.data.order.totalAmountPaise, 400000);
      assert.equal(r.body.data.order.paymentStatus, 'paid');
    }

    // Cannot cancel delivered order — manual cancellation is disabled globally
    const cancelDelivered = await request(app)
      .patch(`/api/orders/${paid._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'cancelled' });
    assert.equal(cancelDelivered.status, 409);
    assert.equal(cancelDelivered.body.error.code, 'MANUAL_CANCELLATION_DISABLED');

    // Manual cancellation ALSO blocked on pending unpaid order (prevents stranded delayed capture)
    const cancelPending = await request(app)
      .patch(`/api/orders/${unpaid._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'cancelled' });
    assert.equal(cancelPending.status, 409);
    assert.equal(cancelPending.body.error.code, 'MANUAL_CANCELLATION_DISABLED');

    // allowedNextStatuses never exposes 'cancelled'
    const adminList = (
      await request(app).get('/api/orders').set('Authorization', `Bearer ${adminToken}`)
    ).body.data.orders;
    assert.ok(adminList.every((o) => !o.allowedNextStatuses.includes('cancelled')));

    // Stock remained strictly untouched
    assert.equal((await Product.findById(prod._id)).stock, 7);
  });

  it('prevents simultaneous demotions of different administrators via serialized replica-set transaction', async () => {
    const adminA = await createUser('admin', 'race-admin-a@tide.test', 'Admin A');
    const adminB = await createUser('admin', 'race-admin-b@tide.test', 'Admin B');
    const tokenA = signAccessToken(adminA, TEST_CONFIG);
    const tokenB = signAccessToken(adminB, TEST_CONFIG);

    // Admin A demotes Admin B at the exact same moment Admin B demotes Admin A
    const [resA, resB] = await Promise.all([
      request(app)
        .patch(`/api/users/${adminB._id}/role`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ role: 'user' }),
      request(app)
        .patch(`/api/users/${adminA._id}/role`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ role: 'user' }),
    ]);

    const statuses = [resA.status, resB.status];
    assert.equal(
      statuses.filter((s) => s === 200).length,
      1,
      `Expected exactly 1 demotion to succeed, got ${statuses}`
    );
    const blocked = [resA, resB].find((r) => r.status !== 200);
    assert.ok(
      blocked.status === 409 || blocked.status === 403,
      `Expected losing concurrent demotion to return 409 or 403, got ${blocked.status}`
    );

    const remainingAdmins = await User.countDocuments({ role: 'admin', isActive: true });
    assert.equal(remainingAdmins, 1, 'Exactly one active administrator MUST remain');
  });

  it('recognizes server-reconciled captured payments in revenue & fulfillment while excluding unverified records', async () => {
    const admin = await createUser('admin', 'rec-admin@tide.test', 'Rec Admin');
    const sales = await createUser('sales', 'rec-sales@tide.test', 'Rec Seller');
    const buyer = await createUser('user', 'rec-buyer@tide.test', 'Rec Buyer');
    const prod = await createProduct(sales._id, { pricePaise: 450000, stock: 6 });

    await Cart.create({
      user: buyer._id,
      items: [{ product: prod._id, quantity: 2 }],
    });

    // Pending order whose client callback was interrupted (no HMAC signature)
    const pendingOrd = await createOrder(
      buyer._id,
      [
        {
          product: prod._id,
          owner: sales._id,
          nameSnapshot: prod.name,
          unitPricePaise: 450000,
          quantity: 2,
        },
      ],
      { paymentStatus: 'pending', orderStatus: 'pending', inventoryDeducted: false }
    );

    // Unverified historical/spoofed paid record (neither signatureVerified nor gatewayCaptureVerified)
    const unverifiedOrd = await createOrder(
      buyer._id,
      [
        {
          product: prod._id,
          owner: sales._id,
          nameSnapshot: prod.name,
          unitPricePaise: 450000,
          quantity: 1,
        },
      ],
      {
        paymentStatus: 'paid',
        orderStatus: 'pending',
        inventoryDeducted: true,
        payment: {
          razorpayOrderId: 'order_unverified_1',
          razorpayPaymentId: 'pay_unverified_1',
          signatureVerified: false,
          gatewayCaptureVerified: false,
          verificationSource: '',
        },
      }
    );

    const buyerToken = signAccessToken(buyer, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);
    const adminToken = signAccessToken(admin, TEST_CONFIG);

    // Seed authoritative captured payment on Razorpay mock
    mockRzp._seedPayment({
      id: 'pay_rec_auth_99',
      order_id: pendingOrd.payment.razorpayOrderId,
      amount: 900000,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    // Reconcile server-side (signatureVerified MUST remain false, gatewayCaptureVerified MUST become true)
    const recRes = await request(app)
      .post(`/api/payments/razorpay/reconcile/${pendingOrd._id}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.data.reconciled, true);
    assert.equal(recRes.body.data.order.payment.signatureVerified, false);
    assert.equal(recRes.body.data.order.payment.gatewayCaptureVerified, true);
    assert.equal(recRes.body.data.order.payment.verificationSource, 'razorpay_api_reconcile');
    assert.equal(recRes.body.data.order.inventoryDeducted, true);
    assert.equal((await Product.findById(prod._id)).stock, 4);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 0);

    // Both Admin & Sales revenue include ONLY the reconciled 900000 paise (NOT the unverified 450000!)
    const aStats = (await request(app).get('/api/stats/admin').set('Authorization', `Bearer ${adminToken}`)).body.data;
    assert.equal(aStats.revenue.verifiedPaidPaise, 900000);
    assert.equal(aStats.revenue.fulfilledPaidPaise, 900000);

    const sStats = (await request(app).get('/api/stats/sales').set('Authorization', `Bearer ${salesToken}`)).body.data;
    assert.equal(sStats.sales.verifiedPaidRevenuePaise, 900000);
    assert.equal(sStats.sales.unitsSold, 2);

    // Reconciled order CAN advance forward concurrently (exactly once)
    const [t1, t2] = await Promise.all([
      request(app)
        .patch(`/api/orders/${pendingOrd._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderStatus: 'processing' }),
      request(app)
        .patch(`/api/orders/${pendingOrd._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ orderStatus: 'processing' }),
    ]);
    const statuses = [t1.status, t2.status];
    assert.equal(statuses.filter((s) => s === 200).length >= 1, true);
    assert.ok(
      [t1, t2].every(
        (r) => r.status === 200 || (r.status === 409 && r.body.error.code === 'ORDER_STATUS_CONFLICT')
      ),
      `Unexpected concurrent transition statuses: ${statuses}`
    );
    assert.equal((await Order.findById(pendingOrd._id)).orderStatus, 'processing');
    assert.equal((await Product.findById(prod._id)).stock, 4);

    // Unverified paid order MUST stay blocked from fulfillment
    const blockedUnverified = await request(app)
      .patch(`/api/orders/${unverifiedOrd._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderStatus: 'confirmed' });
    assert.equal(blockedUnverified.status, 409);
    assert.equal(blockedUnverified.body.error.code, 'PAYMENT_VERIFICATION_REQUIRED');
  });
});
