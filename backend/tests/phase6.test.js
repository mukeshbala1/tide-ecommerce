import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import {
  assertRazorpayTestModeConfig,
  computeRazorpaySignature,
} from '../src/config/razorpay.js';
import { Cart, Order, Product, User } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';
import {
  assertOrderTransition,
  assertPaymentTransition,
} from '../src/utils/orderTransitions.js';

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
  cloudinary: {
    cloudName: 'tide-test',
    apiKey: '',
    apiSecret: '',
    uploadFolder: 'tide-ecommerce/products',
  },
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
  let createCalls = 0;
  let nextCreateError = null;
  const orders = new Map();
  const payments = new Map();

  return {
    _reset() {
      orderCounter = 0;
      createCalls = 0;
      nextCreateError = null;
      orders.clear();
      payments.clear();
    },
    _getCreateCalls: () => createCalls,
    _failNextCreate(err) {
      nextCreateError = err;
    },
    _seedPayment(paymentObj) {
      payments.set(paymentObj.id, paymentObj);
    },
    orders: {
      async create(payload) {
        createCalls += 1;
        if (nextCreateError) {
          const e = nextCreateError;
          nextCreateError = null;
          throw e;
        }
        const id = `order_mock_${++orderCounter}`;
        const created = {
          id,
          amount: payload.amount,
          currency: payload.currency,
          receipt: payload.receipt,
        };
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

let replSet;
let app;
let unconfiguredApp;
let mockRzp;
const testHooks = {
  afterStockDecrement: null,
  afterCartCleanup: null,
};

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
    description: 'Precision ocean teal audio hardware for transaction testing.',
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
  // Real isolated MongoDB replica set for genuine multi-document transaction testing
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  TEST_CONFIG.mongoUri = replSet.getUri();
  await connectDatabase(TEST_CONFIG.mongoUri, { autoIndex: true });
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Order.syncIndexes(),
  ]);
  mockRzp = createMockRazorpay();
  app = createApp(TEST_CONFIG, { razorpayClient: mockRzp, testHooks });
  unconfiguredApp = createApp({
    ...TEST_CONFIG,
    razorpay: { keyId: '', keySecret: '' },
  });
});

beforeEach(async () => {
  mockRzp._reset();
  testHooks.afterStockDecrement = null;
  testHooks.afterCartCleanup = null;
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
  ]);
});

after(async () => {
  await disconnectDatabase();
  if (replSet) await replSet.stop();
});

describe('State Transitions & Test Mode Guard', () => {
  it('enforces valid payment & order transitions and blocks unverified refunds or auto-confirming issue orders', () => {
    assert.doesNotThrow(() => assertPaymentTransition('pending', 'paid'));
    assert.doesNotThrow(() => assertPaymentTransition('failed', 'paid'));
    assert.throws(() => assertPaymentTransition('paid', 'failed'), /Invalid payment/);
    assert.throws(() => assertPaymentTransition('paid', 'pending'), /Invalid payment/);
    assert.throws(
      () => assertPaymentTransition('paid', 'refunded', { refundVerified: false }),
      /Verified refund/
    );
    assert.doesNotThrow(() =>
      assertPaymentTransition('paid', 'refunded', { refundVerified: true })
    );
    assert.throws(
      () =>
        assertOrderTransition('pending', 'confirmed', {
          fulfillmentIssue: 'insufficient_stock_after_capture',
        }),
      /unresolved inventory/i
    );
    assert.throws(() => assertOrderTransition('delivered', 'cancelled'), /Invalid order/);
  });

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
});

describe('Checkout Creation & Idempotency (Mocked Provider + Replica Set)', () => {
  it('rejects unauthenticated, empty cart, invalid address, tampered fields, and unavailable/OOS items', async () => {
    const seller = await createUser('sales', 'chk-s@tide.test');
    const buyer = await createUser('user', 'chk-b@tide.test');
    const token = signAccessToken(buyer, TEST_CONFIG);

    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').send({ shippingAddress: VALID_ADDRESS })).status,
      401
    );

    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).status,
      400
    );

    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({
        shippingAddress: { ...VALID_ADDRESS, postalCode: '123', phone: '12345' },
      })).status,
      400
    );

    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({
        shippingAddress: VALID_ADDRESS,
        totalAmountPaise: 100,
        currency: 'USD',
      })).status,
      400
    );

    const inactive = await createProduct(seller._id, { isActive: false });
    await Cart.create({ user: buyer._id, items: [{ product: inactive._id, quantity: 1 }] });
    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).status,
      409
    );

    const oos = await createProduct(seller._id, { stock: 0 });
    await Cart.updateOne({ user: buyer._id }, { $set: { items: [{ product: oos._id, quantity: 1 }] } });
    assert.equal(
      (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).status,
      409
    );
  });

  it('creates pending order with live server-side paise total, reuses duplicate checkoutAttemptId, and marks timeouts ambiguous', async () => {
    const seller = await createUser('sales', 'ord-s@tide.test');
    const buyer = await createUser('user', 'ord-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 250000, stock: 5 });
    await Cart.create({ user: buyer._id, items: [{ product: prod._id, quantity: 2 }] });

    prod.pricePaise = 300000;
    await prod.save();

    const token = signAccessToken(buyer, TEST_CONFIG);
    const attemptId = 'attempt-retry-0001';

    const first = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: attemptId });
    assert.equal(first.status, 201);
    assert.equal(first.body.data.reused, false);
    assert.equal(first.body.data.checkout.amountPaise, 600000);
    assert.equal(first.body.data.order.checkoutCreationState, 'ready');
    assert.equal(JSON.stringify(first.body).includes(KEY_SECRET), false);
    assert.equal(mockRzp._getCreateCalls(), 1);

    // Retry with same checkoutAttemptId reuses existing pending order without calling Razorpay again
    const retry = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: attemptId });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.reused, true);
    assert.equal(retry.body.data.checkout.razorpayOrderId, first.body.data.checkout.razorpayOrderId);
    assert.equal(mockRzp._getCreateCalls(), 1);

    // Replaying same checkoutAttemptId with a changed shipping address is rejected (409)
    const addrMismatch = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({
        shippingAddress: { ...VALID_ADDRESS, postalCode: '400002' },
        checkoutAttemptId: attemptId,
      });
    assert.equal(addrMismatch.status, 409);
    assert.equal(addrMismatch.body.error.code, 'CHECKOUT_SNAPSHOT_CHANGED');
    assert.equal(mockRzp._getCreateCalls(), 1);

    // Replaying same checkoutAttemptId after a cart quantity change is rejected (409)
    await Cart.updateOne(
      { user: buyer._id, 'items.product': prod._id },
      { $set: { 'items.$.quantity': 3 } }
    );
    const cartMismatch = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: attemptId });
    assert.equal(cartMismatch.status, 409);
    assert.equal(cartMismatch.body.error.code, 'CHECKOUT_SNAPSHOT_CHANGED');
    assert.equal(mockRzp._getCreateCalls(), 1);

    // Replaying same checkoutAttemptId after a live product price change is rejected (409)
    await Cart.updateOne(
      { user: buyer._id, 'items.product': prod._id },
      { $set: { 'items.$.quantity': 2 } }
    );
    prod.pricePaise = 320000;
    await prod.save();
    const priceMismatch = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: attemptId });
    assert.equal(priceMismatch.status, 409);
    assert.equal(priceMismatch.body.error.code, 'CHECKOUT_SNAPSHOT_CHANGED');
    assert.equal(mockRzp._getCreateCalls(), 1);

    // Restore qty & price so timeout test proceeds with exact original price
    prod.pricePaise = 300000;
    await prod.save();

    // Timeout during a new attempt marks record `ambiguous` and blocks silent duplicate creation
    const timeoutAttempt = 'attempt-timeout-0002';
    mockRzp._failNextCreate(new Error('ETIMEDOUT'));
    const timeoutRes = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: timeoutAttempt });
    assert.equal(timeoutRes.status, 504);
    assert.equal(timeoutRes.body.error.code, 'RAZORPAY_ORDER_TIMEOUT');

    const ambDoc = await Order.findOne({ checkoutAttemptId: timeoutAttempt });
    assert.equal(ambDoc.checkoutCreationState, 'ambiguous');

    const secondTry = await request(app)
      .post('/api/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: timeoutAttempt });
    assert.equal(secondTry.status, 409);
    assert.equal(secondTry.body.error.code, 'CHECKOUT_OUTCOME_AMBIGUOUS');
  });
});

describe('Transactional Finalization, Rollback & Races (MongoMemoryReplSet)', () => {
  it('handles 5 concurrent callbacks for the SAME last-stock order cleanly with zero false shortfall', async () => {
    const seller = await createUser('sales', 'same5-s@tide.test');
    const buyer = await createUser('user', 'same5-b@tide.test');
    const lastUnit = await createProduct(seller._id, { pricePaise: 500000, stock: 1 });
    await Cart.create({ user: buyer._id, items: [{ product: lastUnit._id, quantity: 1 }] });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (
      await request(app)
        .post('/api/payments/razorpay/order')
        .set('Authorization', `Bearer ${token}`)
        .send({ shippingAddress: VALID_ADDRESS, checkoutAttemptId: 'same-order-race-1' })
    ).body.data;

    const rzpOrderId = created.checkout.razorpayOrderId;
    const payId = 'pay_same5_ok';
    const sig = computeRazorpaySignature(rzpOrderId, payId, KEY_SECRET);
    mockRzp._seedPayment({
      id: payId,
      order_id: rzpOrderId,
      amount: 500000,
      currency: 'INR',
      status: 'captured',
      method: 'upi',
    });

    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        request(app)
          .post('/api/payments/razorpay/verify')
          .set('Authorization', `Bearer ${token}`)
          .send({ razorpay_order_id: rzpOrderId, razorpay_payment_id: payId, razorpay_signature: sig })
      )
    );

    assert.ok(responses.every((r) => r.status === 200));
    assert.ok(responses.every((r) => r.body.data.order.orderStatus === 'confirmed'));
    assert.ok(responses.every((r) => r.body.data.order.fulfillmentIssue === ''));
    assert.ok(responses.every((r) => r.body.data.needsReconciliation === false));
    assert.equal(responses.filter((r) => r.body.data.alreadyProcessed === false).length, 1);
    assert.equal((await Product.findById(lastUnit._id)).stock, 0);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 0);
    const saved = await Order.findById(created.order.id);
    assert.equal(saved.inventoryDeducted, true);
    assert.equal(saved.cartCleared, true);
  });

  it('prevents overselling across two customers on the last unit and keeps fulfillmentIssue on repeated verify/reconcile', async () => {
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

    const payA = 'pay_os_a';
    const payB = 'pay_os_b';
    mockRzp._seedPayment({ id: payA, order_id: ordA.checkout.razorpayOrderId, amount: 300000, currency: 'INR', status: 'captured' });
    mockRzp._seedPayment({ id: payB, order_id: ordB.checkout.razorpayOrderId, amount: 300000, currency: 'INR', status: 'captured' });

    const sigA = computeRazorpaySignature(ordA.checkout.razorpayOrderId, payA, KEY_SECRET);
    const sigB = computeRazorpaySignature(ordB.checkout.razorpayOrderId, payB, KEY_SECRET);

    const [resA, resB] = await Promise.all([
      request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: ordA.checkout.razorpayOrderId, razorpay_payment_id: payA, razorpay_signature: sigA }),
      request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenB}`).send({ razorpay_order_id: ordB.checkout.razorpayOrderId, razorpay_payment_id: payB, razorpay_signature: sigB }),
    ]);

    const confirmed = [resA, resB].filter((r) => r.body.data.order.orderStatus === 'confirmed');
    const flagged = [resA, resB].filter((r) => r.body.data.order.fulfillmentIssue === 'insufficient_stock_after_capture');
    assert.equal(confirmed.length, 1);
    assert.equal(flagged.length, 1);
    assert.equal(flagged[0].body.data.needsReconciliation, true);
    assert.equal(flagged[0].body.data.order.inventoryDeducted, false);
    assert.equal(flagged[0].body.data.order.cartCleared, false);
    assert.equal((await Product.findById(lastUnit._id)).stock, 0);

    // Repeated verify & reconcile MUST continue reporting needsReconciliation: true
    const loserIsA = flagged[0] === resA;
    const loserToken = loserIsA ? tokenA : tokenB;
    const loserOrd = loserIsA ? ordA : ordB;
    const loserPay = loserIsA ? payA : payB;
    const loserSig = loserIsA ? sigA : sigB;

    const repeatVerify = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${loserToken}`)
      .send({ razorpay_order_id: loserOrd.checkout.razorpayOrderId, razorpay_payment_id: loserPay, razorpay_signature: loserSig });
    assert.equal(repeatVerify.body.data.alreadyProcessed, true);
    assert.equal(repeatVerify.body.data.needsReconciliation, true);

    const repeatReconcile = await request(app)
      .post(`/api/payments/razorpay/reconcile/${loserOrd.order.id}`)
      .set('Authorization', `Bearer ${loserToken}`);
    assert.equal(repeatReconcile.body.data.alreadyProcessed, true);
    assert.equal(repeatReconcile.body.data.needsReconciliation, true);
  });

  it('causes zero partial stock deductions on multi-product shortfall', async () => {
    const seller = await createUser('sales', 'multi-s@tide.test');
    const buyer = await createUser('user', 'multi-b@tide.test');
    const pA = await createProduct(seller._id, { pricePaise: 200000, stock: 5 });
    const pB = await createProduct(seller._id, { pricePaise: 300000, stock: 2 });

    await Cart.create({
      user: buyer._id,
      items: [
        { product: pA._id, quantity: 2 },
        { product: pB._id, quantity: 2 },
      ],
    });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).body.data;

    // pB runs out after order creation
    pB.stock = 1;
    await pB.save();

    const payId = 'pay_multi_shortfall';
    mockRzp._seedPayment({ id: payId, order_id: created.checkout.razorpayOrderId, amount: 1000000, currency: 'INR', status: 'captured' });

    const res = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        razorpay_order_id: created.checkout.razorpayOrderId,
        razorpay_payment_id: payId,
        razorpay_signature: computeRazorpaySignature(created.checkout.razorpayOrderId, payId, KEY_SECRET),
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.needsReconciliation, true);
    assert.equal(res.body.data.order.paymentStatus, 'paid');
    assert.equal(res.body.data.order.orderStatus, 'pending');
    assert.equal(res.body.data.order.inventoryDeducted, false);
    assert.equal(res.body.data.order.cartCleared, false);
    // ZERO partial deduction on pA!
    assert.equal((await Product.findById(pA._id)).stock, 5);
    assert.equal((await Product.findById(pB._id)).stock, 1);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 2);
  });

  it('rolls back stock, order, and cart atomically on crash after stock update or during cart cleanup', async () => {
    const seller = await createUser('sales', 'tx-s@tide.test');
    const buyer = await createUser('user', 'tx-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 400000, stock: 4 });
    await Cart.create({ user: buyer._id, items: [{ product: prod._id, quantity: 1 }] });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).body.data;
    const payId = 'pay_tx_rollback';
    const sig = computeRazorpaySignature(created.checkout.razorpayOrderId, payId, KEY_SECRET);
    mockRzp._seedPayment({ id: payId, order_id: created.checkout.razorpayOrderId, amount: 400000, currency: 'INR', status: 'captured' });

    // Crash after stock decrement
    testHooks.afterStockDecrement = async () => {
      throw new Error('SIMULATED_CRASH_AFTER_STOCK');
    };
    const r1 = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig });
    assert.equal(r1.status, 500);
    assert.equal((await Product.findById(prod._id)).stock, 4);
    assert.equal((await Order.findById(created.order.id)).paymentStatus, 'pending');
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 1);

    // Crash during cart cleanup
    testHooks.afterStockDecrement = null;
    testHooks.afterCartCleanup = async () => {
      throw new Error('SIMULATED_CRASH_IN_CART_CLEANUP');
    };
    const r2 = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig });
    assert.equal(r2.status, 500);
    assert.equal((await Product.findById(prod._id)).stock, 4);
    const midOrder = await Order.findById(created.order.id);
    assert.equal(midOrder.paymentStatus, 'pending');
    assert.equal(midOrder.cartCleared, false);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 1);

    // Recovery retry succeeds cleanly
    testHooks.afterCartCleanup = null;
    const r3 = await request(app)
      .post('/api/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig });
    assert.equal(r3.status, 200);
    assert.equal((await Product.findById(prod._id)).stock, 3);
    assert.equal((await Cart.findOne({ user: buyer._id })).items.length, 0);
    const finalOrder = await Order.findById(created.order.id);
    assert.equal(finalOrder.paymentStatus, 'paid');
    assert.equal(finalOrder.orderStatus, 'confirmed');
    assert.equal(finalOrder.inventoryDeducted, true);
    assert.equal(finalOrder.cartCleared, true);
  });

  it('ignores delayed failure callbacks after payment, preserves extra cart additions, and reconciles interrupted captures', async () => {
    const seller = await createUser('sales', 'late-s@tide.test');
    const buyer = await createUser('user', 'late-b@tide.test');
    const prodA = await createProduct(seller._id, { pricePaise: 250000, stock: 5 });
    const prodB = await createProduct(seller._id, { pricePaise: 150000, stock: 5 });
    await Cart.create({ user: buyer._id, items: [{ product: prodA._id, quantity: 2 }] });

    const token = signAccessToken(buyer, TEST_CONFIG);
    const created = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${token}`).send({ shippingAddress: VALID_ADDRESS })).body.data;

    // Customer bumps prodA qty from 2 -> 3 AND adds prodB before verification commits
    await Cart.updateOne({ user: buyer._id, 'items.product': prodA._id }, { $set: { 'items.$.quantity': 3 } });
    await Cart.updateOne({ user: buyer._id }, { $push: { items: { product: prodB._id, quantity: 1 } } });

    const payId = 'pay_reconcile_late';
    mockRzp._seedPayment({ id: payId, order_id: created.checkout.razorpayOrderId, amount: 500000, currency: 'INR', status: 'captured', method: 'card' });

    const rec = await request(app)
      .post(`/api/payments/razorpay/reconcile/${created.order.id}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(rec.status, 200);
    assert.equal(rec.body.data.reconciled, true);
    assert.equal((await Product.findById(prodA._id)).stock, 3);

    // Cart keeps extra 1 unit of prodA AND unrelated prodB!
    const cart = await Cart.findOne({ user: buyer._id });
    assert.equal(cart.items.find((i) => i.product.toString() === prodA._id.toString()).quantity, 1);
    assert.equal(cart.items.find((i) => i.product.toString() === prodB._id.toString()).quantity, 1);

    // Delayed failure callback MUST NOT overwrite verified paid order
    const lateFail = await request(app)
      .post('/api/payments/razorpay/failed')
      .set('Authorization', `Bearer ${token}`)
      .send({ razorpay_order_id: created.checkout.razorpayOrderId, reason: 'Delayed failure', cancelled: false });
    assert.equal(lateFail.status, 200);
    assert.equal(lateFail.body.data.ignoredStaleFailure, true);
    assert.equal((await Order.findById(created.order.id)).paymentStatus, 'paid');
  });

  it('rejects cross-user access, invalid signatures, and amount/currency mismatches', async () => {
    const seller = await createUser('sales', 'sec-s@tide.test');
    const buyerA = await createUser('user', 'sec-a@tide.test');
    const buyerB = await createUser('user', 'sec-b@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 400000, stock: 4 });
    await Cart.create({ user: buyerA._id, items: [{ product: prod._id, quantity: 1 }] });

    const tokenA = signAccessToken(buyerA, TEST_CONFIG);
    const tokenB = signAccessToken(buyerB, TEST_CONFIG);
    const created = (await request(app).post('/api/payments/razorpay/order').set('Authorization', `Bearer ${tokenA}`).send({ shippingAddress: VALID_ADDRESS })).body.data;
    const payId = 'pay_sec_1';
    const sig = computeRazorpaySignature(created.checkout.razorpayOrderId, payId, KEY_SECRET);

    assert.equal((await request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenB}`).send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig })).status, 403);
    assert.equal((await request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: 'badbadbadbadbadbad' })).status, 400);

    mockRzp._seedPayment({ id: payId, order_id: created.checkout.razorpayOrderId, amount: 100, currency: 'INR', status: 'captured' });
    assert.equal((await request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig })).status, 400);

    mockRzp._seedPayment({ id: payId, order_id: created.checkout.razorpayOrderId, amount: 400000, currency: 'USD', status: 'captured' });
    assert.equal((await request(app).post('/api/payments/razorpay/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: created.checkout.razorpayOrderId, razorpay_payment_id: payId, razorpay_signature: sig })).status, 400);

    assert.equal((await request(app).get(`/api/orders/${created.order.id}`).set('Authorization', `Bearer ${tokenB}`)).status, 403);
    assert.equal((await Product.findById(prod._id)).stock, 4);
    assert.equal((await Cart.findOne({ user: buyerA._id })).items.length, 1);
  });
});
