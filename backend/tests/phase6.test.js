import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import {
  assertRazorpayTestModeConfig,
  computeRazorpaySignature,
} from '../src/config/razorpay.js';
import { Cart, Order, Product, User } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';

const KEY_SECRET = 'mock_razorpay_test_secret_1234567890';
const TEST_CONFIG = {
  nodeEnv: 'test',
  isProduction: false,
  isTest: true,
  port: 0,
  mongoUri: '',
  jwtSecret: 'phase6-test-jwt-secret-longer-than-32-characters-00001',
  jwtExpiresIn: '1h',
  allowedOrigins: ['http://localhost:5173'],
  bcryptSaltRounds: 10,
  cloudinary: { cloudName: 'tide-test', apiKey: '', apiSecret: '', uploadFolder: 'tide-ecommerce/products' },
  razorpay: {
    keyId: 'rzp_test_mockkey12345',
    keySecret: KEY_SECRET,
  },
};

const VALID_ADDRESS = {
  fullName: 'Riya Sharma',
  phone: '9876543210',
  line1: '12 Marine Drive, Flat 4B',
  line2: 'Near Ocean Park',
  city: 'Mumbai',
  state: 'Maharashtra',
  postalCode: '400001',
};

function createMockRazorpay() {
  let orderCounter = 0;
  const orders = new Map();
  const payments = new Map();

  return {
    _reset() {
      orderCounter = 0;
      orders.clear();
      payments.clear();
    },
    _seedPayment(paymentObj) {
      payments.set(paymentObj.id, paymentObj);
    },
    orders: {
      async create(payload) {
        const id = `order_mock_${++orderCounter}`;
        const created = { id, amount: payload.amount, currency: payload.currency, receipt: payload.receipt };
        orders.set(id, created);
        return created;
      },
      async fetchPayments(orderId) {
        const items = Array.from(payments.values()).filter((p) => p.order_id === orderId);
        return { items };
      },
    },
    payments: {
      async fetch(paymentId) {
        const p = payments.get(paymentId);
        if (!p) throw new Error('Payment not found');
        return p;
      },
    },
  };
}

let mongoServer;
let app;
let unconfiguredApp;
let mockRzp;

async function createUser(role, email) {
  const passwordHash = await bcrypt.hash('Password123', TEST_CONFIG.bcryptSaltRounds);
  return User.create({
    name: `User ${email.split('@')[0]}`,
    email,
    passwordHash,
    role,
    isActive: true,
  });
}

async function createProduct(ownerId, overrides = {}) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return Product.create({
    name: `TIDE Gear ${suffix}`,
    slug: `tide-gear-${suffix}`,
    description: 'Precision ocean teal audio hardware for checkout integration testing.',
    category: 'Headphones',
    pricePaise: 500000,
    stock: 10,
    images: [{ url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', publicId: `p_${suffix}` }],
    owner: ownerId,
    featured: false,
    isActive: true,
    ...overrides,
  });
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  TEST_CONFIG.mongoUri = mongoServer.getUri();
  await connectDatabase(TEST_CONFIG.mongoUri, { autoIndex: true });
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Order.syncIndexes(),
  ]);
  mockRzp = createMockRazorpay();
  app = createApp(TEST_CONFIG, { razorpayClient: mockRzp });
  unconfiguredApp = createApp({
    ...TEST_CONFIG,
    razorpay: { keyId: '', keySecret: '' },
  });
});

beforeEach(async () => {
  mockRzp._reset();
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
  ]);
});

after(async () => {
  await disconnectDatabase();
  if (mongoServer) await mongoServer.stop();
});

describe('Razorpay Test Mode Config & Checkout Creation (Mocked Provider)', () => {
  it('returns 503 when unconfigured and rejects live rzp_live_ credentials', async () => {
    const user = await createUser('user', 'cfg@tide.test');
    const token = signAccessToken(user, TEST_CONFIG);

    const res = await request(unconfiguredApp)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS });
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'RAZORPAY_NOT_CONFIGURED');

    assert.throws(
      () =>
        assertRazorpayTestModeConfig({
          razorpay: { keyId: 'rzp_live_123456', keySecret: 'secret' },
        }),
      /Test Mode/
    );
  });

  it('rejects unauthenticated, empty cart, invalid address, tampered fields, and unavailable/OOS items', async () => {
    const seller = await createUser('sales', 'chk-s@tide.test');
    const buyer = await createUser('user', 'chk-b@tide.test');
    const token = signAccessToken(buyer, TEST_CONFIG);

    // Unauth -> 401
    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').send({ shippingAddress: VALID_ADDRESS })).status,
      401
    );

    // Empty cart -> 400
    const emptyRes = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, 'EMPTY_CART');

    // Invalid address -> 400
    const badAddr = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: { ...VALID_ADDRESS, postalCode: '123', phone: '12345' } });
    assert.equal(badAddr.status, 400);

    // Tampered client price/currency -> 400 (strict Zod)
    const spoofRes = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, totalAmountPaise: 100, currency: 'USD' });
    assert.equal(spoofRes.status, 400);

    // Inactive product in cart -> 409
    const inactive = await createProduct(seller._id, { isActive: false });
    await Cart.create({ user: buyer._id, items: [{ product: inactive._id, quantity: 1 }] });
    const inactiveRes = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS });
    assert.equal(inactiveRes.status, 409);
    assert.equal(inactiveRes.body.error.code, 'PRODUCT_UNAVAILABLE');

    // Out-of-stock -> 409
    const oos = await createProduct(seller._id, { stock: 0 });
    await Cart.updateOne({ user: buyer._id }, { $set: { items: [{ product: oos._id, quantity: 1 }] } });
    const oosRes = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS });
    assert.equal(oosRes.status, 409);
    assert.equal(oosRes.body.error.code, 'INSUFFICIENT_STOCK');
  });

  it('creates pending order with live server-side paise total and hides keySecret', async () => {
    const seller = await createUser('sales', 'ord-s@tide.test');
    const buyer = await createUser('user', 'ord-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 250000, stock: 5 });
    await Cart.create({ user: buyer._id, items: [{ product: prod._id, quantity: 2 }] });

    // Price updates in DB before checkout
    prod.pricePaise = 300000;
    await prod.save();

    const token = signAccessToken(buyer, TEST_CONFIG);
    const res = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.checkout.amountPaise, 600000);
    assert.equal(res.body.data.checkout.currency, 'INR');
    assert.equal(res.body.data.order.paymentStatus, 'pending');
    assert.equal(JSON.stringify(res.body).includes(KEY_SECRET), false);

    // Stock MUST remain untouched before payment confirmation
    const dbProd = await Product.findById(prod._id);
    assert.equal(dbProd.stock, 5);
  });
});

describe('Secure Verification, Inventory Consistency & Recovery (Mocked Provider)', () => {
  it('rejects invalid signatures, amount/currency mismatches, and cross-user verification', async () => {
    const seller = await createUser('sales', 'sec-s@tide.test');
    const buyerA = await createUser('user', 'sec-a@tide.test');
    const buyerB = await createUser('user', 'sec-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 400000, stock: 4 });
    await Cart.create({ user: buyerA._id, items: [{ product: prod._id, quantity: 1 }] });

    const tokenA = signAccessToken(buyerA, TEST_CONFIG);
    const tokenB = signAccessToken(buyerB, TEST_CONFIG);

    const created = (
      await request(app)
        .post('/api/payments/razorpay/order')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ shippingAddress: VALID_ADDRESS })
    ).body.data;

    const rzpOrderId = created.checkout.razorpayOrderId;
    const payId = 'pay_mock_mismatch_1';
    const validSig = computeRazorpaySignature(rzpOrderId, payId, KEY_SECRET);

    // Cross-user verify -> 403
    const crossRes = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: validSig });
    assert.equal(crossRes.status, 403);

    // Invalid signature -> 400
    const badSig = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: 'deadbeefdeadbeefdeadbeef' });
    assert.equal(badSig.status, 400);
    assert.equal(badSig.body.error.code, 'INVALID_PAYMENT_SIGNATURE');

    // Amount mismatch from Razorpay -> 400
    mockRzp._seedPayment({ id: payId, order_id: rzpOrderId, amount: 100, currency: 'INR', status: 'captured' });
    const badAmt = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: validSig });
    assert.equal(badAmt.status, 400);
    assert.equal(badAmt.body.error.code, 'PAYMENT_AMOUNT_MISMATCH');

    // Currency mismatch -> 400
    mockRzp._seedPayment({ id: payId, order_id: rzpOrderId, amount: 400000, currency: 'USD', status: 'captured' });
    const badCurr = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: validSig });
    assert.equal(badCurr.status, 400);
    assert.equal(badCurr.body.error.code, 'PAYMENT_CURRENCY_MISMATCH');

    // Cart and stock MUST remain untouched
    assert.equal((await Product.findById(prod._id)).stock, 4);
    assert.equal((await Cart.findOne({ user: buyerA._id })).items.length, 1);
  });

  it('verifies captured payment once under concurrent callbacks and preserves unrelated cart additions', async () => {
    const seller = await createUser('sales', 'idemp-s@tide.test');
    const buyer = await createUser('user', 'idemp-b@tide.test');
    const prodA = await createProduct(seller._id, { pricePaise: 500000, stock: 5 });
    const prodB = await createProduct(seller._id, { pricePaise: 150000, stock: 10 });
    await Cart.create({ user: buyer._id, items: [{ product: prodA._id, quantity: 2 }] });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (
      await request(app)
        .post('/api/payments/razorpay/order')
        .set('Authorization', `Bearer ${token}`)
        .send({ shippingAddress: VALID_ADDRESS })
    ).body.data;

    // Customer adds an unrelated item B to cart while payment popup is open
    await Cart.updateOne({ user: buyer._id }, { $push: { items: { product: prodB._id, quantity: 1 } } });

    const rzpOrderId = created.checkout.razorpayOrderId;
    const payId = 'pay_mock_capture_ok';
    const sig = computeRazorpaySignature(rzpOrderId, payId, KEY_SECRET);
    mockRzp._seedPayment({ id: payId, order_id: rzpOrderId, amount: 1000000, currency: 'INR', status: 'captured', method: 'card' });

    // Fire 5 simultaneous verify callbacks
    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        request(app)
          .post('/api/payments/razorpay/verify')
          .set('Authorization', `Bearer ${token}`)
          .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: sig })
      )
    );

    assert.ok(responses.every((r) => r.status === 200));
    assert.equal(responses.filter((r) => r.body.data.alreadyProcessed === false).length, 1);

    // Stock deducted EXACTLY ONCE (5 - 2 = 3)
    assert.equal((await Product.findById(prodA._id)).stock, 3);

    // Purchased prodA removed, unrelated prodB preserved in cart!
    const cartAfter = await Cart.findOne({ user: buyer._id });
    assert.equal(cartAfter.items.length, 1);
    assert.equal(cartAfter.items[0].product.toString(), prodB._id.toString());

    // Customer order history + ownership
    const hist = await request(app).get('/api/orders/mine').set('Authorization', `Bearer ${token}`);
    assert.equal(hist.status, 200);
    assert.equal(hist.body.data.orders.length, 1);
    assert.equal(hist.body.data.orders[0].orderStatus, 'confirmed');
    assert.equal(hist.body.data.orders[0].paymentStatus, 'paid');

    const other = await createUser('user', 'stranger@tide.test');
    const otherToken = signAccessToken(other, TEST_CONFIG);
    assert.equal(
      (await request(app).get(`/api/orders/${created.order.id}`).set('Authorization', `Bearer ${otherToken}`)).status,
      403
    );
  });

  it('prevents overselling when two buyers capture the last unit simultaneously and preserves reconciliation record', async () => {
    const seller = await createUser('sales', 'os-s@tide.test');
    const buyerA = await createUser('user', 'os-a@tide.test');
    const buyerB = await createUser('user', 'os-b@tide.test');
    const lastUnit = await createProduct(seller._id, { pricePaise: 300000, stock: 1 });

    await Cart.create({ user: buyerA._id, items: [{ product: lastUnit._id, quantity: 1 }] });
    await Cart.create({ user: buyerB._id, items: [{ product: lastUnit._id, quantity: 1 }] });

    const tokenA = signAccessToken(buyerA, TEST_CONFIG);
    const tokenB = signAccessToken(buyerB, TEST_CONFIG);

    const ordA = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${tokenA}`).send({ shippingAddress: VALID_ADDRESS })).body.data;
    const ordB = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${tokenB}`).send({ shippingAddress: VALID_ADDRESS })).body.data;

    const payA = 'pay_mock_race_a';
    const payB = 'pay_mock_race_b';
    mockRzp._seedPayment({ id: payA, order_id: ordA.checkout.razorpayOrderId, amount: 300000, currency: 'INR', status: 'captured' });
    mockRzp._seedPayment({ id: payB, order_id: ordB.checkout.razorpayOrderId, amount: 300000, currency: 'INR', status: 'captured' });

    const [resA, resB] = await Promise.all([
      request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenA}`).send({
        razorpay_order_id: ordA.checkout.razorpayOrderId,
        razorpay_payment_id: payA,
        razorpay_signature: computeRazorpaySignature(ordA.checkout.razorpayOrderId, payA, KEY_SECRET),
      }),
      request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenB}`).send({
        razorpay_order_id: ordB.checkout.razorpayOrderId,
        razorpay_payment_id: payB,
        razorpay_signature: computeRazorpaySignature(ordB.checkout.razorpayOrderId, payB, KEY_SECRET),
      }),
    ]);

    const confirmedCount = [resA, resB].filter((r) => r.body.data.order.orderStatus === 'confirmed').length;
    const issueCount = [resA, resB].filter((r) => r.body.data.order.fulfillmentIssue === 'insufficient_stock_after_capture').length;
    assert.equal(confirmedCount, 1);
    assert.equal(issueCount, 1);
    assert.equal((await Product.findById(lastUnit._id)).stock, 0); // NEVER negative!
  });

  it('handles failed/cancelled payments safely and reconciles interrupted captured payments', async () => {
    const seller = await createUser('sales', 'rec-s@tide.test');
    const buyer = await createUser('user', 'rec-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 200000, stock: 3 });
    await Cart.create({ user: buyer._id, items: [{ product: prod._id, quantity: 1 }] });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (
      await request(app)
        .post('/api/payments/razorpay/order')
        .set('Authorization', `Bearer ${token}`)
        .send({ shippingAddress: VALID_ADDRESS })
    ).body.data;

    // Record failure — cart & stock preserved
    const failRes = await request(app)
      .post('/api/payments/razorpay/failed')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpay_order_id: created.checkout.razorpayOrderId,
        reason: 'Bank declined test card',
        cancelled: false,
      });
    assert.equal(failRes.status, 200);
    assert.equal(failRes.body.data.order.paymentStatus, 'failed');
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 1);
    assert.equal((await Product.findById(prod._id)).stock, 3);

    // Later captured payment recovered via reconciliation endpoint
    mockRzp._seedPayment({
      id: 'pay_mock_recovered',
      order_id: created.checkout.razorpayOrderId,
      amount: 200000,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    const recRes = await request(app)
      .post(`/api/payments/razorpay/reconcile/${created.order.id}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(recRes.status, 200);
    assert.equal(recRes.body.data.reconciled, true);
    assert.equal(recRes.body.data.order.paymentStatus, 'paid');
    assert.equal(recRes.body.data.order.orderStatus, 'confirmed');
    assert.equal((await Product.findById(prod._id)).stock, 2);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 0);
  });
});
