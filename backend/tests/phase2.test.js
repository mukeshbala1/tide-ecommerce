import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { validateEnv } from '../src/config/env.js';
import {
  authorizeRoles,
  createAuthenticate,
  requireProductOwnership,
} from '../src/middleware/auth.js';
import { createErrorHandler } from '../src/middleware/errorHandler.js';
import { Cart, Order, Product, User, Wishlist } from '../src/models/index.js';
import { seedDemoUsers } from '../src/seeds/seedDemoUsers.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProduction: false,
  isTest: true,
  port: 0,
  mongoUri: '',
  jwtSecret: 'test-jwt-secret-that-is-longer-than-32-characters-12345',
  jwtExpiresIn: '1h',
  allowedOrigins: ['http://localhost:5173'],
  bcryptSaltRounds: 10,
};

let mongoServer;
let app;
let rbacHarnessApp;

async function createUserFixture({
  name = 'Test User',
  email = 'fixture@tide.test',
  password = 'Password123',
  role = 'user',
  isActive = true,
} = {}) {
  const passwordHash = await bcrypt.hash(password, TEST_CONFIG.bcryptSaltRounds);
  return User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    isActive,
  });
}

async function createProductFixture(ownerId, overrides = {}) {
  const suffix = Math.random().toString(36).slice(2, 8);
  return Product.create({
    name: `TIDE Studio Headphones ${suffix}`,
    slug: `tide-studio-headphones-${suffix}`,
    description: 'Precision-tuned wireless headphones with balanced ocean acoustic profile.',
    category: 'Headphones',
    pricePaise: 1299900,
    stock: 15,
    images: [{ url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', publicId: `sample_${suffix}` }],
    owner: ownerId,
    featured: true,
    isActive: true,
    ...overrides,
  });
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  TEST_CONFIG.mongoUri = mongoServer.getUri();
  await connectDatabase(TEST_CONFIG.mongoUri, { autoIndex: true });

  // Ensure unique indexes are built before tests assert duplicate rejections
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Wishlist.syncIndexes(),
    Order.syncIndexes(),
  ]);

  app = createApp(TEST_CONFIG);

  // Isolated Express harness mounting the EXACT production RBAC middlewares
  // for verifying sales role & product ownership over HTTP before Phase 3 CRUD lands.
  rbacHarnessApp = express();
  rbacHarnessApp.use(express.json());
  const authenticate = createAuthenticate(TEST_CONFIG);

  rbacHarnessApp.get(
    '/test/sales-area',
    authenticate,
    authorizeRoles('sales', 'admin'),
    (req, res) => res.status(200).json({ success: true, role: req.user.role })
  );

  rbacHarnessApp.patch(
    '/test/products/:id',
    authenticate,
    requireProductOwnership('id'),
    (req, res) =>
      res.status(200).json({ success: true, productId: req.targetProduct._id.toString() })
  );

  rbacHarnessApp.use(createErrorHandler(TEST_CONFIG));
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Wishlist.deleteMany({}),
    Order.deleteMany({}),
  ]);
});

after(async () => {
  await disconnectDatabase();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Environment & Health Checks', () => {
  it('validates environment config and rejects insecure defaults', () => {
    assert.throws(() => validateEnv({}), /MONGODB_URI/);
    assert.throws(
      () =>
        validateEnv({
          MONGODB_URI: 'mongodb://localhost/test',
          JWT_SECRET: 'too-short',
        }),
      /JWT_SECRET/
    );
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'production',
          MONGODB_URI: 'mongodb://localhost/test',
          JWT_SECRET: 'a-very-secure-production-secret-key-at-least-32-chars',
          CLIENT_ORIGIN: '*',
        }),
      /wildcard/
    );
    const valid = validateEnv({
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://localhost/test',
      JWT_SECRET: 'a-very-secure-production-secret-key-at-least-32-chars',
      CLIENT_ORIGIN: 'http://localhost:5173, https://tide.example',
    });
    assert.deepEqual(valid.allowedOrigins, [
      'http://localhost:5173',
      'https://tide.example',
    ]);
  });

  it('exposes /api/health and /api/health/ready with Helmet headers', async () => {
    const liveRes = await request(app).get('/api/health');
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.body.success, true);
    assert.equal(liveRes.headers['x-powered-by'], undefined);
    assert.ok(liveRes.headers['x-content-type-options']);

    const readyRes = await request(app).get('/api/health/ready');
    assert.equal(readyRes.status, 200);
    assert.equal(readyRes.body.data.database, 'connected');
  });

  it('blocks disallowed CORS origins and hides stack traces in production', async () => {
    const corsRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    assert.equal(corsRes.status, 403);
    assert.equal(corsRes.body.error.code, 'CORS_FORBIDDEN');

    const badJsonRes = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{ invalid json');
    assert.equal(badJsonRes.status, 400);
    assert.equal(badJsonRes.body.error.code, 'INVALID_JSON');

    const prodApp = createApp({ ...TEST_CONFIG, isProduction: true, isTest: false });
    const notFoundRes = await request(prodApp).get('/api/does-not-exist');
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.body.error.stack, undefined);
  });
});

describe('Authentication Flow (/api/auth)', () => {
  it('registers a user, normalizes email, hashes password with bcrypt, and hides hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: '  Aarav Mehta  ',
      email: '  AARAV@Example.COM ',
      password: 'Password123',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, 'aarav@example.com');
    assert.equal(res.body.data.user.name, 'Aarav Mehta');
    assert.equal(res.body.data.user.role, 'user');
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.ok(res.body.data.token);

    const dbUser = await User.findById(res.body.data.user.id).select('+passwordHash');
    assert.notEqual(dbUser.passwordHash, 'Password123');
    assert.ok(dbUser.passwordHash.startsWith('$2'));
    assert.equal(await bcrypt.compare('Password123', dbUser.passwordHash), true);
  });

  it('rejects duplicate email registration with 409', async () => {
    await createUserFixture({ email: 'dup@tide.test' });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Duplicate User',
      email: 'DUP@tide.test',
      password: 'Password123',
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_ALREADY_EXISTS');
  });

  it('rejects invalid registration input', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(res.body.error.details.length >= 3);
  });

  it('blocks privilege escalation via manipulated registration body', async () => {
    const adminAttempt = await request(app).post('/api/auth/register').send({
      name: 'Sneaky Admin',
      email: 'sneaky-admin@tide.test',
      password: 'Password123',
      role: 'admin',
    });
    assert.equal(adminAttempt.status, 403);
    assert.equal(adminAttempt.body.error.code, 'ROLE_ESCALATION_FORBIDDEN');

    const salesAttempt = await request(app).post('/api/auth/register').send({
      name: 'Sneaky Sales',
      email: 'sneaky-sales@tide.test',
      password: 'Password123',
      role: 'sales',
    });
    assert.equal(salesAttempt.status, 403);
    assert.equal(salesAttempt.body.error.code, 'ROLE_ESCALATION_FORBIDDEN');

    const count = await User.countDocuments({
      email: { $in: ['sneaky-admin@tide.test', 'sneaky-sales@tide.test'] },
    });
    assert.equal(count, 0);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await createUserFixture({ email: 'login@tide.test', password: 'Password123' });

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'LOGIN@tide.test',
      password: 'Password123',
    });
    assert.equal(okRes.status, 200);
    assert.ok(okRes.body.data.token);
    assert.equal(okRes.body.data.user.passwordHash, undefined);

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'login@tide.test',
      password: 'WrongPassword1',
    });
    assert.equal(badRes.status, 401);
    assert.equal(badRes.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects missing, invalid, and expired tokens on /api/auth/me', async () => {
    const user = await createUserFixture({ email: 'me@tide.test' });

    const missingRes = await request(app).get('/api/auth/me');
    assert.equal(missingRes.status, 401);
    assert.equal(missingRes.body.error.code, 'AUTH_TOKEN_MISSING');

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer completely.invalid.token');
    assert.equal(invalidRes.status, 401);
    assert.equal(invalidRes.body.error.code, 'AUTH_TOKEN_INVALID');

    const expiredToken = jwt.sign(
      { sub: user._id.toString(), role: user.role },
      TEST_CONFIG.jwtSecret,
      {
        expiresIn: -10,
        issuer: 'tide-ecommerce-api',
        audience: 'tide-ecommerce-client',
      }
    );
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.error.code, 'AUTH_TOKEN_EXPIRED');

    const validToken = signAccessToken(user, TEST_CONFIG);
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'me@tide.test');
    assert.equal(meRes.body.data.user.passwordHash, undefined);
  });

  it('rejects inactive accounts on both login and authenticated routes', async () => {
    const user = await createUserFixture({
      email: 'inactive@tide.test',
      password: 'Password123',
      isActive: true,
    });
    const token = signAccessToken(user, TEST_CONFIG);

    // Deactivate account in DB after issuing JWT
    user.isActive = false;
    await user.save();

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(meRes.status, 403);
    assert.equal(meRes.body.error.code, 'ACCOUNT_INACTIVE');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'inactive@tide.test',
      password: 'Password123',
    });
    assert.equal(loginRes.status, 403);
    assert.equal(loginRes.body.error.code, 'ACCOUNT_INACTIVE');
  });
});

describe('Role-Based Access Control & Ownership', () => {
  it('enforces admin-only access on GET /api/users using live DB roles', async () => {
    const admin = await createUserFixture({ email: 'admin@tide.test', role: 'admin' });
    const sales = await createUserFixture({ email: 'sales@tide.test', role: 'sales' });
    const user = await createUserFixture({ email: 'user@tide.test', role: 'user' });

    const adminToken = signAccessToken(admin, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);
    const userToken = signAccessToken(user, TEST_CONFIG);

    const noAuth = await request(app).get('/api/users');
    assert.equal(noAuth.status, 401);

    const userRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${userToken}`);
    assert.equal(userRes.status, 403);

    const salesRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${salesToken}`);
    assert.equal(salesRes.status, 403);

    const adminRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.data.total, 3);
    assert.ok(adminRes.body.data.users.every((u) => u.passwordHash === undefined));

    // Demote admin in DB while old JWT still claims 'admin'
    admin.role = 'user';
    await admin.save();

    const revokedRes = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(revokedRes.status, 403);
    assert.equal(revokedRes.body.error.code, 'FORBIDDEN_ROLE');
  });

  it('enforces user resource ownership on GET /api/users/:userId', async () => {
    const admin = await createUserFixture({ email: 'admin2@tide.test', role: 'admin' });
    const userA = await createUserFixture({ email: 'a@tide.test', role: 'user' });
    const userB = await createUserFixture({ email: 'b@tide.test', role: 'user' });

    const tokenA = signAccessToken(userA, TEST_CONFIG);
    const tokenAdmin = signAccessToken(admin, TEST_CONFIG);

    const ownRes = await request(app)
      .get(`/api/users/${userA._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(ownRes.status, 200);

    const otherRes = await request(app)
      .get(`/api/users/${userB._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(otherRes.status, 403);
    assert.equal(otherRes.body.error.code, 'FORBIDDEN_RESOURCE_OWNERSHIP');

    const adminRes = await request(app)
      .get(`/api/users/${userB._id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    assert.equal(adminRes.status, 200);

    const invalidIdRes = await request(app)
      .get('/api/users/not-a-valid-id')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    assert.equal(invalidIdRes.status, 400);
    assert.equal(invalidIdRes.body.error.code, 'INVALID_OBJECT_ID');
  });

  it('enforces sales access and product ownership middleware', async () => {
    const admin = await createUserFixture({ email: 'adm3@tide.test', role: 'admin' });
    const salesA = await createUserFixture({ email: 'sa@tide.test', role: 'sales' });
    const salesB = await createUserFixture({ email: 'sb@tide.test', role: 'sales' });
    const customer = await createUserFixture({ email: 'cust@tide.test', role: 'user' });

    const productA = await createProductFixture(salesA._id);

    const tokenAdmin = signAccessToken(admin, TEST_CONFIG);
    const tokenSalesA = signAccessToken(salesA, TEST_CONFIG);
    const tokenSalesB = signAccessToken(salesB, TEST_CONFIG);
    const tokenCustomer = signAccessToken(customer, TEST_CONFIG);

    // Sales role gate
    assert.equal(
      (await request(rbacHarnessApp).get('/test/sales-area').set('Authorization', `Bearer ${tokenCustomer}`)).status,
      403
    );
    assert.equal(
      (await request(rbacHarnessApp).get('/test/sales-area').set('Authorization', `Bearer ${tokenSalesA}`)).status,
      200
    );
    assert.equal(
      (await request(rbacHarnessApp).get('/test/sales-area').set('Authorization', `Bearer ${tokenAdmin}`)).status,
      200
    );

    // Product ownership gate
    const ownerRes = await request(rbacHarnessApp)
      .patch(`/test/products/${productA._id}`)
      .set('Authorization', `Bearer ${tokenSalesA}`);
    assert.equal(ownerRes.status, 200);

    const otherSalesRes = await request(rbacHarnessApp)
      .patch(`/test/products/${productA._id}`)
      .set('Authorization', `Bearer ${tokenSalesB}`);
    assert.equal(otherSalesRes.status, 403);
    assert.equal(otherSalesRes.body.error.code, 'FORBIDDEN_PRODUCT_OWNERSHIP');

    const userRes = await request(rbacHarnessApp)
      .patch(`/test/products/${productA._id}`)
      .set('Authorization', `Bearer ${tokenCustomer}`);
    assert.equal(userRes.status, 403);

    const adminRes = await request(rbacHarnessApp)
      .patch(`/test/products/${productA._id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    assert.equal(adminRes.status, 200);
  });
});

describe('Mongoose Schema Validation & Integrity', () => {
  it('validates Product prices in integer paise and non-negative stock', async () => {
    const seller = await createUserFixture({ email: 'seller@tide.test', role: 'sales' });

    await assert.rejects(() =>
      createProductFixture(seller._id, { pricePaise: -100, slug: 'neg-price' })
    );
    await assert.rejects(() =>
      createProductFixture(seller._id, { pricePaise: 999.5, slug: 'float-price' })
    );
    await assert.rejects(() =>
      createProductFixture(seller._id, { stock: -5, slug: 'neg-stock' })
    );

    const valid = await createProductFixture(seller._id, { pricePaise: 499900, stock: 10 });
    assert.equal(valid.priceRupees, '4999.00');
  });

  it('prevents duplicate items and invalid quantities in Cart and Wishlist', async () => {
    const user = await createUserFixture({ email: 'shopper@tide.test' });
    const seller = await createUserFixture({ email: 'shop-seller@tide.test', role: 'sales' });
    const product = await createProductFixture(seller._id);

    await assert.rejects(() =>
      Cart.create({
        user: user._id,
        items: [{ product: product._id, quantity: 0 }],
      })
    );
    await assert.rejects(() =>
      Cart.create({
        user: user._id,
        items: [
          { product: product._id, quantity: 1 },
          { product: product._id, quantity: 2 },
        ],
      })
    );
    await assert.rejects(() =>
      Wishlist.create({
        user: user._id,
        products: [product._id, product._id],
      })
    );

    const cart = await Cart.create({
      user: user._id,
      items: [{ product: product._id, quantity: 2 }],
    });
    assert.equal(cart.items.length, 1);
  });

  it('enforces unique orderNumber and exact paise total math on Order', async () => {
    const customer = await createUserFixture({ email: 'buyer@tide.test' });
    const seller = await createUserFixture({ email: 'ord-seller@tide.test', role: 'sales' });
    const product = await createProductFixture(seller._id, { pricePaise: 250000 });

    const baseOrder = {
      orderNumber: 'TIDE-2027-0001',
      user: customer._id,
      items: [
        {
          product: product._id,
          owner: seller._id,
          nameSnapshot: product.name,
          imageSnapshot: product.images[0].url,
          unitPricePaise: 250000,
          quantity: 2,
          lineTotalPaise: 500000,
        },
      ],
      totalAmountPaise: 500000,
      shippingAddress: {
        fullName: 'Riya Sharma',
        phone: '9876543210',
        line1: '12 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
      },
      payment: {
        provider: 'razorpay',
        razorpayOrderId: 'order_test_001',
        razorpayPaymentId: 'pay_test_001',
        signatureVerified: true,
        verifiedAt: new Date(),
      },
      paymentStatus: 'paid',
      orderStatus: 'confirmed',
    };

    const created = await Order.create(baseOrder);
    assert.equal(created.totalAmountRupees, '5000.00');

    // Duplicate orderNumber must fail
    await assert.rejects(() =>
      Order.create({
        ...baseOrder,
        payment: {
          ...baseOrder.payment,
          razorpayOrderId: 'order_test_002',
          razorpayPaymentId: 'pay_test_002',
        },
      })
    );

    // Tampered totalAmountPaise must fail validation
    await assert.rejects(() =>
      Order.create({
        ...baseOrder,
        orderNumber: 'TIDE-2027-0002',
        totalAmountPaise: 100,
        payment: {
          ...baseOrder.payment,
          razorpayOrderId: 'order_test_003',
          razorpayPaymentId: 'pay_test_003',
        },
      })
    );
  });
});

describe('Idempotent Demo Seeding', () => {
  it('refuses to run without env passwords and seeds all 3 roles idempotently', async () => {
    await assert.rejects(
      () => seedDemoUsers({ env: {} }),
      /SEED_ADMIN_PASSWORD/
    );

    const demoEnv = {
      BCRYPT_SALT_ROUNDS: '10',
      SEED_ADMIN_EMAIL: 'admin@tide.demo',
      SEED_ADMIN_PASSWORD: 'DemoAdminPass123!',
      SEED_SALES_EMAIL: 'sales@tide.demo',
      SEED_SALES_PASSWORD: 'DemoSalesPass123!',
      SEED_USER_EMAIL: 'user@tide.demo',
      SEED_USER_PASSWORD: 'DemoUserPass123!',
    };

    const first = await seedDemoUsers({ env: demoEnv });
    assert.equal(first.length, 3);
    assert.ok(first.every((r) => r.action === 'created'));

    const second = await seedDemoUsers({ env: demoEnv });
    assert.equal(second.length, 3);
    assert.ok(second.every((r) => r.action === 'updated'));
    assert.equal(await User.countDocuments({}), 3);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'admin@tide.demo',
      password: 'DemoAdminPass123!',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.role, 'admin');
  });
});
