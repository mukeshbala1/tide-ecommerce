import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcrypt';
import { v2 as cloudinary } from 'cloudinary';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { createApp } from '../src/app.js';
import { verifyUploadedProductImages } from '../src/config/cloudinary.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { Product, User } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProduction: false,
  isTest: true,
  port: 0,
  mongoUri: '',
  jwtSecret: 'phase3-test-jwt-secret-longer-than-32-characters-98765',
  jwtExpiresIn: '1h',
  allowedOrigins: ['http://localhost:5173'],
  bcryptSaltRounds: 10,
  cloudinary: {
    cloudName: 'tide-test-cloud',
    apiKey: '123456789012345',
    apiSecret: 'super-secret-cloudinary-key-never-expose',
    uploadFolder: 'tide-ecommerce/products',
  },
};

let mongoServer;
let app;
let unconfiguredCloudApp;

async function createUser(role, email) {
  const passwordHash = await bcrypt.hash('Password123', TEST_CONFIG.bcryptSaltRounds);
  return User.create({
    name: `Test ${role} (${email.split('@')[0]})`,
    email,
    passwordHash,
    role,
    isActive: true,
  });
}

function ownedImage(userId, suffix = 'img1') {
  const publicId = `tide-ecommerce/products/${userId}/${suffix}`;
  return {
    url: `https://res.cloudinary.com/tide-test-cloud/image/upload/v1700000000/${publicId}.webp`,
    publicId,
    alt: 'Headphone studio view',
  };
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  TEST_CONFIG.mongoUri = mongoServer.getUri();
  await connectDatabase(TEST_CONFIG.mongoUri, { autoIndex: true });
  await Promise.all([User.syncIndexes(), Product.syncIndexes()]);
  app = createApp(TEST_CONFIG);
  unconfiguredCloudApp = createApp({
    ...TEST_CONFIG,
    cloudinary: {
      cloudName: '',
      apiKey: '',
      apiSecret: '',
      uploadFolder: 'tide-ecommerce/products',
    },
  });
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Product.deleteMany({})]);
});

after(async () => {
  await disconnectDatabase();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Product CRUD & Ownership (/api/products)', () => {
  it('allows admin and sales creation, assigns owner from token, and blocks unauthorized users', async () => {
    const admin = await createUser('admin', 'admin@tide.test');
    const sales = await createUser('sales', 'sales@tide.test');
    const buyer = await createUser('user', 'buyer@tide.test');

    const adminToken = signAccessToken(admin, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);
    const buyerToken = signAccessToken(buyer, TEST_CONFIG);

    // Unauthenticated -> 401
    const unauthRes = await request(app).post('/api/products').send({});
    assert.equal(unauthRes.status, 401);

    // Standard user -> 403
    const buyerRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        name: 'Blocked Product',
        description: 'Standard customers must never be able to create products.',
        category: 'Headphones',
        pricePaise: 100000,
        stock: 5,
      });
    assert.equal(buyerRes.status, 403);

    // Sales attempting to mark featured -> 403
    const featuredAttempt = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        name: 'TIDE Sales Headphones',
        description: 'High fidelity wireless headphones with deep ocean tuning.',
        category: 'Headphones',
        pricePaise: 999900,
        stock: 10,
        featured: true,
      });
    assert.equal(featuredAttempt.status, 403);
    assert.equal(featuredAttempt.body.error.code, 'FORBIDDEN_PRIVILEGED_FIELD');

    // Sales attempting to inject untrusted owner field -> 400 (strict schema)
    const spoofOwner = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        name: 'Spoof Owner Product',
        description: 'Trying to inject another owner field should fail cleanly.',
        category: 'Headphones',
        pricePaise: 999900,
        stock: 10,
        owner: admin._id.toString(),
      });
    assert.equal(spoofOwner.status, 400);

    // Valid Sales creation
    const salesCreate = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({
        name: 'TIDE Wave Earbuds',
        description: 'Compact active noise cancelling earbuds with 30-hour battery.',
        category: 'Earbuds',
        pricePaise: 549900,
        stock: 20,
        images: [ownedImage(sales._id.toString(), 'wave-1')],
      });
    assert.equal(salesCreate.status, 201);
    assert.equal(salesCreate.body.data.product.owner.id, sales._id.toString());
    assert.equal(salesCreate.body.data.product.featured, false);

    // Valid Admin creation with featured: true
    const adminCreate = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'TIDE ANC-1 Flagship',
        description: 'Flagship studio over-ear headphones engineered by TIDE.',
        category: 'Headphones',
        pricePaise: 1499900,
        stock: 12,
        featured: true,
        images: [ownedImage(admin._id.toString(), 'anc1-hero')],
      });
    assert.equal(adminCreate.status, 201);
    assert.equal(adminCreate.body.data.product.owner.id, admin._id.toString());
    assert.equal(adminCreate.body.data.product.featured, true);
  });

  it('rejects invalid product data and duplicate slugs', async () => {
    const admin = await createUser('admin', 'adm-val@tide.test');
    const token = signAccessToken(admin, TEST_CONFIG);

    const badPrice = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Bad Price',
        description: 'Negative price should be rejected strictly.',
        category: 'Speakers',
        pricePaise: -500,
        stock: 5,
      });
    assert.equal(badPrice.status, 400);

    const floatPrice = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Float Price',
        description: 'Fractional paise should be rejected strictly.',
        category: 'Speakers',
        pricePaise: 1999.5,
        stock: 5,
      });
    assert.equal(floatPrice.status, 400);

    const first = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'TIDE Pulse Mini',
        slug: 'tide-pulse-mini',
        description: 'Portable Bluetooth speaker tuned for outdoor clarity.',
        category: 'Speakers',
        pricePaise: 399900,
        stock: 15,
      });
    assert.equal(first.status, 201);

    const dup = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'TIDE Pulse Mini V2',
        slug: 'tide-pulse-mini',
        description: 'Duplicate slug must return HTTP 409 Conflict.',
        category: 'Speakers',
        pricePaise: 449900,
        stock: 8,
      });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_SLUG');
  });

  it('enforces sales ownership on list/update/delete while letting admin manage any product', async () => {
    const admin = await createUser('admin', 'adm-own@tide.test');
    const salesA = await createUser('sales', 'sa@tide.test');
    const salesB = await createUser('sales', 'sb@tide.test');

    const tokenAdmin = signAccessToken(admin, TEST_CONFIG);
    const tokenA = signAccessToken(salesA, TEST_CONFIG);
    const tokenB = signAccessToken(salesB, TEST_CONFIG);

    const prodA = (
      await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          name: 'Seller A Headphone',
          description: 'Owned exclusively by Seller A for RBAC verification.',
          category: 'Headphones',
          pricePaise: 899900,
          stock: 6,
          images: [ownedImage(salesA._id.toString(), 'seller-a-1')],
        })
    ).body.data.product;

    // Sales B cannot see Sales A's product in /mine/list
    const listB = await request(app)
      .get('/api/products/mine/list')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(listB.status, 200);
    assert.equal(listB.body.data.products.length, 0);

    // Sales B cannot edit or delete Seller A's product
    const patchB = await request(app)
      .patch(`/api/products/${prodA.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ pricePaise: 100 });
    assert.equal(patchB.status, 403);

    const delB = await request(app)
      .delete(`/api/products/${prodA.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(delB.status, 403);

    // Sales A can edit their own product and retain existing image
    const patchA = await request(app)
      .patch(`/api/products/${prodA.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ pricePaise: 799900, images: prodA.images });
    assert.equal(patchA.status, 200);
    assert.equal(patchA.body.data.product.pricePaise, 799900);

    // Admin can edit and soft-delete Seller A's product
    const adminPatch = await request(app)
      .patch(`/api/products/${prodA.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ featured: true });
    assert.equal(adminPatch.status, 200);
    assert.equal(adminPatch.body.data.product.featured, true);

    const adminDelete = await request(app)
      .delete(`/api/products/${prodA.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    assert.equal(adminDelete.status, 200);
    assert.equal(adminDelete.body.data.deletedStrategy, 'soft');

    // Public list & detail MUST hide soft-deleted product
    const publicList = await request(app).get('/api/products');
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.products.length, 0);

    const publicDetail = await request(app).get(`/api/products/${prodA.id}`);
    assert.equal(publicDetail.status, 404);

    // Still exists in DB for historical order integrity
    const dbProduct = await Product.findById(prodA.id);
    assert.ok(dbProduct);
    assert.equal(dbProduct.isActive, false);

    // Admin /mine/list still shows inactive product
    const adminList = await request(app)
      .get('/api/products/mine/list')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    assert.equal(adminList.body.data.products.length, 1);
  });

  it('supports safe keyword search, category, rupee price range, sorting, pagination & hides inactive products', async () => {
    const admin = await createUser('admin', 'adm-q@tide.test');
    const token = signAccessToken(admin, TEST_CONFIG);

    const seedItems = [
      { name: 'Alpha ANC-1 Headphones', category: 'Headphones', pricePaise: 1200000, stock: 5, featured: true },
      { name: 'Beta Pro Earbuds [2027]', category: 'Earbuds', pricePaise: 450000, stock: 0, featured: false },
      { name: 'Gamma Wave Speaker', category: 'Speakers', pricePaise: 850000, stock: 12, featured: true },
      { name: 'Delta USB-C Cable', category: 'Accessories', pricePaise: 99900, stock: 50, featured: false },
    ];

    for (const item of seedItems) {
      await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          ...item,
          description: `${item.name} precision audio product engineered by TIDE.`,
        });
    }

    // Add an inactive product that must stay hidden
    await Product.create({
      name: 'Hidden Ghost Headphones',
      slug: 'hidden-ghost-headphones',
      description: 'Inactive product that must never appear publicly.',
      category: 'Headphones',
      pricePaise: 100000,
      stock: 5,
      owner: admin._id,
      isActive: false,
    });

    // Safe regex search with special bracket characters
    const regexSearch = await request(app).get('/api/products?q=' + encodeURIComponent('[2027]'));
    assert.equal(regexSearch.status, 200);
    assert.equal(regexSearch.body.data.products.length, 1);
    assert.equal(regexSearch.body.data.products[0].name, 'Beta Pro Earbuds [2027]');

    // Category filter (excludes inactive ghost headphone)
    const catRes = await request(app).get('/api/products?category=Headphones');
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.data.products.length, 1);

    // Price range filter in INR rupees (4000..10000 => 4500 & 8500)
    const priceRes = await request(app).get('/api/products?minPrice=4000&maxPrice=10000&sort=price_asc');
    assert.equal(priceRes.status, 200);
    assert.equal(priceRes.body.data.priceFilterUnit, 'INR_RUPEES');
    assert.deepEqual(
      priceRes.body.data.products.map((p) => p.pricePaise),
      [450000, 850000]
    );

    // Invalid price range (min > max)
    const badRange = await request(app).get('/api/products?minPrice=10000&maxPrice=5000');
    assert.equal(badRange.status, 400);

    // In-stock & featured filters
    const stockRes = await request(app).get('/api/products?inStock=true&featured=true');
    assert.equal(stockRes.body.data.products.length, 2);

    // Sorting + Pagination
    const page1 = await request(app).get('/api/products?sort=name_asc&page=1&limit=2');
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.products.length, 2);
    assert.deepEqual(page1.body.data.pagination, {
      page: 1,
      limit: 2,
      total: 4,
      totalPages: 2,
    });
    assert.equal(page1.body.data.products[0].name, 'Alpha ANC-1 Headphones');
    assert.equal(page1.body.data.products[1].name, 'Beta Pro Earbuds [2027]');

    // Public single product detail
    const detail = await request(app).get(`/api/products/${page1.body.data.products[0].id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.product.priceRupees, '12000.00');
  });
});

describe('Cloudinary Signed Upload & Image Ownership (/api/uploads)', () => {
  it('blocks unauthorized users and returns 503 when Cloudinary is unconfigured', async () => {
    const buyer = await createUser('user', 'cloud-buyer@tide.test');
    const sales = await createUser('sales', 'cloud-sales@tide.test');

    const buyerToken = signAccessToken(buyer, TEST_CONFIG);
    const salesToken = signAccessToken(sales, TEST_CONFIG);

    const payload = {
      fileName: 'hero.webp',
      mimeType: 'image/webp',
      fileSize: 250000,
    };

    assert.equal(
      (await request(app).post('/api/uploads/cloudinary-signature').send(payload)).status,
      401
    );
    assert.equal(
      (
        await request(app)
          .post('/api/uploads/cloudinary-signature')
          .set('Authorization', `Bearer ${buyerToken}`)
          .send(payload)
      ).status,
      403
    );

    const uncfg = await request(unconfiguredCloudApp)
      .post('/api/uploads/cloudinary-signature')
      .set('Authorization', `Bearer ${salesToken}`)
      .send(payload);
    assert.equal(uncfg.status, 503);
    assert.equal(uncfg.body.error.code, 'CLOUDINARY_NOT_CONFIGURED');
  });

  it('issues valid signed parameters without exposing apiSecret and rejects bad file metadata', async () => {
    const sales = await createUser('sales', 'sign-sales@tide.test');
    const token = signAccessToken(sales, TEST_CONFIG);

    // Unsupported format
    const badMime = await request(app)
      .post('/api/uploads/cloudinary-signature')
      .set('Authorization', `Bearer ${token}`)
      .send({ fileName: 'script.svg', mimeType: 'image/svg+xml', fileSize: 1024 });
    assert.equal(badMime.status, 400);

    // Oversized file (> 5MB)
    const tooLarge = await request(app)
      .post('/api/uploads/cloudinary-signature')
      .set('Authorization', `Bearer ${token}`)
      .send({ fileName: 'huge.png', mimeType: 'image/png', fileSize: 6 * 1024 * 1024 });
    assert.equal(tooLarge.status, 400);

    const okRes = await request(app)
      .post('/api/uploads/cloudinary-signature')
      .set('Authorization', `Bearer ${token}`)
      .send({ fileName: 'studio.webp', mimeType: 'image/webp', fileSize: 450000 });

    assert.equal(okRes.status, 200);
    const data = okRes.body.data;
    assert.equal(data.cloudName, TEST_CONFIG.cloudinary.cloudName);
    assert.equal(data.overwrite, false);
    assert.equal(data.assetFolder, `tide-ecommerce/products/${sales._id}`);
    assert.ok(data.publicId.startsWith(`${data.assetFolder}/`));
    assert.equal(JSON.stringify(okRes.body).includes(TEST_CONFIG.cloudinary.apiSecret), false);

    // Verify cryptographic signature matches official Cloudinary SDK calculation
    const expectedSig = cloudinary.utils.api_sign_request(
      {
        allowed_formats: data.allowedFormats.join(','),
        asset_folder: data.assetFolder,
        overwrite: false,
        public_id: data.publicId,
        timestamp: data.timestamp,
      },
      TEST_CONFIG.cloudinary.apiSecret
    );
    assert.equal(data.signature, expectedSig);
  });

  it('validates uploaded Cloudinary asset metadata (format, size <= 5MB, folder, URL match) and handles scoped 403 read gracefully', async () => {
    const sales = await createUser('sales', 'meta-sales@tide.test');
    const img = ownedImage(sales._id.toString(), 'meta-check');

    // Valid remote asset metadata passes
    const ok = await verifyUploadedProductImages([img], {
      config: TEST_CONFIG,
      user: sales,
      resourceFetcher: async () => ({
        public_id: img.publicId,
        format: 'webp',
        bytes: 320000,
        asset_folder: `tide-ecommerce/products/${sales._id}`,
        secure_url: img.url,
      }),
    });
    assert.equal(ok.verifiedRemotely, true);
    assert.equal(ok.verifiedCount, 1);

    // Oversized remote asset rejected (> 5 MB)
    await assert.rejects(
      () =>
        verifyUploadedProductImages([img], {
          config: TEST_CONFIG,
          user: sales,
          resourceFetcher: async () => ({
            public_id: img.publicId,
            format: 'png',
            bytes: 6 * 1024 * 1024,
            asset_folder: `tide-ecommerce/products/${sales._id}`,
            secure_url: img.url,
          }),
        }),
      /5 MB/
    );

    // Disallowed remote asset format rejected
    await assert.rejects(
      () =>
        verifyUploadedProductImages([img], {
          config: TEST_CONFIG,
          user: sales,
          resourceFetcher: async () => ({
            public_id: img.publicId,
            format: 'svg',
            bytes: 1200,
            asset_folder: `tide-ecommerce/products/${sales._id}`,
            secure_url: img.url,
          }),
        }),
      /format/i
    );

    // Wrong remote asset_folder rejected
    await assert.rejects(
      () =>
        verifyUploadedProductImages([img], {
          config: TEST_CONFIG,
          user: sales,
          resourceFetcher: async () => ({
            public_id: img.publicId,
            format: 'webp',
            bytes: 1200,
            asset_folder: 'other-folder/someone-else',
            secure_url: img.url,
          }),
        }),
      /folder/i
    );

    // Missing remote asset (404) rejected
    await assert.rejects(
      () =>
        verifyUploadedProductImages([img], {
          config: TEST_CONFIG,
          user: sales,
          resourceFetcher: async () => {
            const e = new Error('Not found');
            e.http_code = 404;
            throw e;
          },
        }),
      /does not exist/i
    );

    // Scoped key missing Admin Read (403) falls back cleanly without breaking uploads
    const fallback = await verifyUploadedProductImages([img], {
      config: TEST_CONFIG,
      user: sales,
      resourceFetcher: async () => {
        const e = new Error('Forbidden');
        e.http_code = 403;
        throw e;
      },
    });
    assert.equal(fallback.verifiedRemotely, false);
    assert.equal(fallback.reason, 'missing_read_permission');
  });

  it('rejects non-HTTPS URLs, foreign hosts, and cross-seller image ownership hijacking', async () => {
    const salesA = await createUser('sales', 'img-a@tide.test');
    const salesB = await createUser('sales', 'img-b@tide.test');
    const tokenB = signAccessToken(salesB, TEST_CONFIG);

    // HTTP URL rejected
    const httpRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        name: 'Bad URL Product',
        description: 'Insecure HTTP image URLs must be rejected by the API.',
        category: 'Headphones',
        pricePaise: 500000,
        stock: 3,
        images: [
          {
            url: `http://res.cloudinary.com/tide-test-cloud/image/upload/v1/tide-ecommerce/products/${salesB._id}/x.jpg`,
            publicId: `tide-ecommerce/products/${salesB._id}/x`,
          },
        ],
      });
    assert.equal(httpRes.status, 400);

    // Foreign cloud host rejected
    const foreignHost = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        name: 'Foreign Cloud Product',
        description: 'Images from unconfigured hosts must be rejected cleanly.',
        category: 'Headphones',
        pricePaise: 500000,
        stock: 3,
        images: [
          {
            url: `https://evil.example.com/image/upload/v1/tide-ecommerce/products/${salesB._id}/x.jpg`,
            publicId: `tide-ecommerce/products/${salesB._id}/x`,
          },
        ],
      });
    assert.equal(foreignHost.status, 400);

    // Sales B trying to attach Sales A's Cloudinary asset
    const hijackRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        name: 'Hijacked Image Product',
        description: 'Sales B must not be allowed to attach Sales A image asset.',
        category: 'Headphones',
        pricePaise: 500000,
        stock: 3,
        images: [ownedImage(salesA._id.toString(), 'private-asset')],
      });
    assert.equal(hijackRes.status, 403);
    assert.equal(hijackRes.body.error.code, 'FORBIDDEN_IMAGE_OWNERSHIP');
  });
});
