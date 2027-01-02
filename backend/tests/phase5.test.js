import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Cart, Product, User, Wishlist } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProduction: false,
  isTest: true,
  port: 0,
  mongoUri: '',
  jwtSecret: 'phase5-test-jwt-secret-longer-than-32-characters-65432',
  jwtExpiresIn: '1h',
  allowedOrigins: ['http://localhost:5173'],
  bcryptSaltRounds: 10,
  cloudinary: {
    cloudName: 'tide-test-cloud',
    apiKey: '123456789',
    apiSecret: 'test-secret',
    uploadFolder: 'tide-ecommerce/products',
  },
};

let mongoServer;
let app;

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
    name: `TIDE Test Item ${suffix}`,
    slug: `tide-test-item-${suffix}`,
    description: 'Precision ocean teal test product for cart and wishlist verification.',
    category: 'Headphones',
    pricePaise: 500000,
    stock: 10,
    images: [],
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
    Wishlist.syncIndexes(),
  ]);
  app = createApp(TEST_CONFIG);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Wishlist.deleteMany({}),
  ]);
});

after(async () => {
  await disconnectDatabase();
  if (mongoServer) await mongoServer.stop();
});

describe('Wishlist API (/api/wishlist)', () => {
  it('requires authentication and isolates wishlists per user', async () => {
    const seller = await createUser('sales', 'wl-seller@tide.test');
    const userA = await createUser('user', 'wl-a@tide.test');
    const userB = await createUser('user', 'wl-b@tide.test');
    const prod = await createProduct(seller._id);

    const tokenA = signAccessToken(userA, TEST_CONFIG);
    const tokenB = signAccessToken(userB, TEST_CONFIG);

    // Unauthenticated -> 401
    assert.equal((await request(app).get('/api/wishlist')).status, 401);
    assert.equal((await request(app).post(`/api/wishlist/items/${prod._id}`)).status, 401);

    // Add + duplicate prevention
    const add1 = await request(app)
      .post(`/api/wishlist/items/${prod._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(add1.status, 200);
    assert.equal(add1.body.data.itemCount, 1);

    const addDup = await request(app)
      .post(`/api/wishlist/items/${prod._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(addDup.status, 200);
    assert.equal(addDup.body.data.itemCount, 1);

    // Cross-user isolation: User B sees empty wishlist
    const getB = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(getB.status, 200);
    assert.equal(getB.body.data.itemCount, 0);

    // Inactive product flagged safely and still removable
    prod.isActive = false;
    await prod.save();

    const afterInactive = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(afterInactive.body.data.items[0].available, false);
    assert.equal(afterInactive.body.data.items[0].reason, 'inactive');

    // Cannot add inactive product fresh
    const addInactive = await request(app)
      .post(`/api/wishlist/items/${prod._id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(addInactive.status, 404);

    // Remove succeeds even after product became inactive
    const rem = await request(app)
      .delete(`/api/wishlist/items/${prod._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(rem.status, 200);
    assert.equal(rem.body.data.itemCount, 0);
  });
});

describe('Shopping Cart API (/api/cart)', () => {
  it('enforces auth, validates input, blocks untrusted fields, and isolates users', async () => {
    const seller = await createUser('sales', 'c-seller@tide.test');
    const userA = await createUser('user', 'c-a@tide.test');
    const userB = await createUser('user', 'c-b@tide.test');
    const prod = await createProduct(seller._id, { stock: 5 });

    const tokenA = signAccessToken(userA, TEST_CONFIG);
    const tokenB = signAccessToken(userB, TEST_CONFIG);

    // Unauthenticated -> 401
    assert.equal((await request(app).get('/api/cart')).status, 401);

    // Reject untrusted pricePaise / userId fields
    const spoofPrice = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: prod._id.toString(), quantity: 1, pricePaise: 1 });
    assert.equal(spoofPrice.status, 400);

    const spoofUser = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: prod._id.toString(), quantity: 1, userId: userB._id.toString() });
    assert.equal(spoofUser.status, 400);

    // Invalid quantities
    for (const badQty of [0, -2, 1.5, 100]) {
      const res = await request(app)
        .post('/api/cart/items')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ productId: prod._id.toString(), quantity: badQty });
      assert.equal(res.status, 400);
    }

    // Valid add does NOT deduct product stock
    const addRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: prod._id.toString(), quantity: 2 });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.body.data.totalQuantity, 2);
    assert.equal(addRes.body.data.subtotalPaise, 1000000);

    const dbProd = await Product.findById(prod._id);
    assert.equal(dbProd.stock, 5);

    // User B cannot see User A's cart
    const cartB = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(cartB.status, 200);
    assert.equal(cartB.body.data.itemCount, 0);
  });

  it('handles quantity updates, stock limits, live price recalculation, inactive items & clear cart', async () => {
    const seller = await createUser('sales', 'q-seller@tide.test');
    const user = await createUser('user', 'q-user@tide.test');
    const prod = await createProduct(seller._id, { pricePaise: 250000, stock: 4 });
    const token = signAccessToken(user, TEST_CONFIG);

    // Add 2
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: prod._id.toString(), quantity: 2 });

    // Exceeding stock on PATCH -> 409
    const overPatch = await request(app)
      .patch(`/api/cart/items/${prod._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 5 });
    assert.equal(overPatch.status, 409);
    assert.equal(overPatch.body.error.code, 'INSUFFICIENT_STOCK');

    // Valid PATCH -> 4
    const okPatch = await request(app)
      .patch(`/api/cart/items/${prod._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 4 });
    assert.equal(okPatch.status, 200);
    assert.equal(okPatch.body.data.subtotalPaise, 1000000);

    // Live DB price change reflects immediately in GET /api/cart
    prod.pricePaise = 300000;
    await prod.save();

    const afterPrice = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(afterPrice.body.data.subtotalPaise, 1200000);
    assert.equal(afterPrice.body.data.subtotalRupees, '12000.00');

    // Product stock drops below cart qty -> flagged, canCheckout = false
    prod.stock = 2;
    await prod.save();
    const afterStockDrop = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(afterStockDrop.body.data.hasStockIssues, true);
    assert.equal(afterStockDrop.body.data.canCheckout, false);
    assert.equal(afterStockDrop.body.data.items[0].issue, 'exceeds_stock');

    // Product deactivated -> flagged unavailable, still removable
    prod.isActive = false;
    await prod.save();
    const afterInactive = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(afterInactive.body.data.hasUnavailableItems, true);
    assert.equal(afterInactive.body.data.canCheckout, false);

    // Out-of-stock fresh product rejected
    const oosProd = await createProduct(seller._id, { stock: 0 });
    const oosRes = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: oosProd._id.toString(), quantity: 1 });
    assert.equal(oosRes.status, 409);
    assert.equal(oosRes.body.error.code, 'OUT_OF_STOCK');

    // Remove & clear
    const rem = await request(app)
      .delete(`/api/cart/items/${prod._id}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(rem.status, 200);
    assert.equal(rem.body.data.itemCount, 0);

    const activeProd = await createProduct(seller._id, { stock: 10 });
    await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: activeProd._id.toString(), quantity: 3 });

    const clr = await request(app)
      .delete('/api/cart')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(clr.status, 200);
    assert.equal(clr.body.data.totalQuantity, 0);
    assert.equal(clr.body.data.subtotalPaise, 0);
  });

  it('handles concurrent add-to-cart requests atomically without duplicates or over-stock', async () => {
    const seller = await createUser('sales', 'race-seller@tide.test');
    const user = await createUser('user', 'race-user@tide.test');
    const prod = await createProduct(seller._id, { stock: 3 });
    const token = signAccessToken(user, TEST_CONFIG);

    // Fire 5 simultaneous adds of qty 1 when only 3 units are in stock
    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        request(app)
          .post('/api/cart/items')
          .set('Authorization', `Bearer ${token}`)
          .send({ productId: prod._id.toString(), quantity: 1 })
      )
    );

    const okCount = responses.filter((r) => r.status === 200).length;
    const conflictCount = responses.filter((r) => r.status === 409).length;
    assert.equal(okCount, 3);
    assert.equal(conflictCount, 2);

    const cartDoc = await Cart.findOne({ user: user._id });
    assert.equal(cartDoc.items.length, 1); // ZERO duplicate line items!
    assert.equal(cartDoc.items[0].quantity, 3); // Exact stock cap respected!
  });
});
