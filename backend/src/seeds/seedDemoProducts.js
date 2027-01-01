import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { validateEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import {
  createSignedUploadParams,
  verifyUploadedProductImages,
} from '../config/cloudinary.js';
import { Product, User } from '../models/index.js';

dotenv.config();

const DEFAULT_ASSET_DIR = process.env.DEMO_ASSET_DIR || '';

export const DEMO_CATALOG = [
  {
    name: 'TIDE ANC-1 Studio Headphones',
    slug: 'tide-anc-1-studio-headphones',
    category: 'Headphones',
    pricePaise: 1499900,
    stock: 18,
    featured: true,
    ownerRole: 'sales',
    description:
      'Flagship over-ear wireless headphones engineered with hybrid active noise cancellation, 40mm custom acoustic drivers, brushed aluminum yokes, and memory-foam cushions built for calm all-day listening.',
    imageFiles: [
      { file: 'prod_anc1_headphones_1798817492097.jpg', alt: 'TIDE ANC-1 matte ocean teal studio view' },
      { file: 'tide_hero_headphones_1798817500795.jpg', alt: 'TIDE ANC-1 low-key studio profile' },
    ],
  },
  {
    name: 'TIDE Horizon Open-Back Headphones',
    slug: 'tide-horizon-open-back-headphones',
    category: 'Headphones',
    pricePaise: 1849900,
    stock: 9,
    featured: false,
    ownerRole: 'admin',
    description:
      'Wide soundstage open-back reference headphones featuring precision-etched metal acoustic grilles, warm anodized titanium frame, and replaceable velvet-lined ear cushions tuned for critical listening.',
    imageFiles: [
      { file: 'prod_horizon_headphones_1798817508210.jpg', alt: 'TIDE Horizon open-back headphones' },
    ],
  },
  {
    name: 'TIDE Wave Pro ANC Earbuds',
    slug: 'tide-wave-pro-anc-earbuds',
    category: 'Earbuds',
    pricePaise: 799900,
    stock: 26,
    featured: true,
    ownerRole: 'sales',
    description:
      'Compact true wireless earbuds combining adaptive active noise cancellation, natural transparency mode, wireless charging pebble case, and up to 32 hours of combined playback.',
    imageFiles: [
      { file: 'prod_wave_earbuds_1798817519864.jpg', alt: 'TIDE Wave Pro earbuds with charging case' },
    ],
  },
  {
    name: 'TIDE Ripple Sport Earbuds',
    slug: 'tide-ripple-sport-earbuds',
    category: 'Earbuds',
    pricePaise: 549900,
    stock: 34,
    featured: false,
    ownerRole: 'sales',
    description:
      'Sweat-resistant wireless sport earbuds designed with soft ergonomic wingtips, balanced punchy low end, dual-mic call clarity, and a pocket-sized matte charging case.',
    imageFiles: [
      { file: 'prod_ripple_earbuds_1798817501809.jpg', alt: 'TIDE Ripple sport earbuds in charcoal and turquoise' },
    ],
  },
  {
    name: 'TIDE Chrono S2 Smartwatch',
    slug: 'tide-chrono-s2-smartwatch',
    category: 'Smartwatches',
    pricePaise: 1699900,
    stock: 14,
    featured: true,
    ownerRole: 'admin',
    description:
      'Round brushed titanium smartwatch with sapphire glass, crisp AMOLED face, all-day heart-rate and recovery tracking, 5 ATM water resistance, and a soft ocean teal fluoroelastomer strap.',
    imageFiles: [
      { file: 'prod_chrono_watch_1798817514784.jpg', alt: 'TIDE Chrono S2 titanium smartwatch' },
    ],
  },
  {
    name: 'TIDE Mariner Lite Watch',
    slug: 'tide-mariner-lite-watch',
    category: 'Smartwatches',
    pricePaise: 999900,
    stock: 22,
    featured: false,
    ownerRole: 'sales',
    description:
      'Ultra-slim aluminum everyday smartwatch featuring multi-day battery life, quiet haptic notifications, sleep insights, and a breathable sage-mint silicone strap.',
    imageFiles: [
      { file: 'prod_mariner_watch_1798817523888.jpg', alt: 'TIDE Mariner Lite smartwatch with sage-mint strap' },
    ],
  },
  {
    name: 'TIDE Pulse Desk Speaker',
    slug: 'tide-pulse-desk-speaker',
    category: 'Speakers',
    pricePaise: 1149900,
    stock: 15,
    featured: true,
    ownerRole: 'sales',
    description:
      'Architectural wireless desktop speaker wrapped in ocean teal acoustic weave with a machined aluminum control deck, room-filling stereo tuning, and seamless Bluetooth and USB-C audio input.',
    imageFiles: [
      { file: 'prod_pulse_speaker_1798817502488.jpg', alt: 'TIDE Pulse desktop wireless speaker' },
    ],
  },
  {
    name: 'TIDE Drift Portable Speaker',
    slug: 'tide-drift-portable-speaker',
    category: 'Speakers',
    pricePaise: 449900,
    stock: 30,
    featured: false,
    ownerRole: 'admin',
    description:
      'Lightweight cylindrical portable speaker finished in matte off-white with woven teal acoustic mesh, braided carry loop, splash resistance, and 18-hour playback.',
    imageFiles: [
      { file: 'prod_drift_speaker_1798817527839.jpg', alt: 'TIDE Drift portable Bluetooth speaker' },
    ],
  },
  {
    name: 'TIDE Braided USB-C Audio Cable',
    slug: 'tide-braided-usbc-audio-cable',
    category: 'Accessories',
    pricePaise: 129900,
    stock: 60,
    featured: false,
    ownerRole: 'sales',
    description:
      'Tangle-resistant 1.5m braided USB-C cable built for lossless digital audio and fast charging, finished with anodized silver housings and a stitched leather organiser tie.',
    imageFiles: [
      { file: 'prod_usbc_cable_1798817538305.jpg', alt: 'TIDE braided ocean teal USB-C cable' },
    ],
  },
  {
    name: 'TIDE Anodized Headphone Stand',
    slug: 'tide-anodized-headphone-stand',
    category: 'Accessories',
    pricePaise: 299900,
    stock: 28,
    featured: false,
    ownerRole: 'admin',
    description:
      'Sculpted brushed aluminum headphone stand resting on a weighted matte ocean teal base with a contoured silicone cradle to protect headband padding on your desk.',
    imageFiles: [
      { file: 'prod_headphone_stand_1798817499625.jpg', alt: 'TIDE anodized aluminum headphone stand' },
    ],
  },
  {
    name: 'TIDE Nomad 22L Tech Backpack',
    slug: 'tide-nomad-22l-tech-backpack',
    category: 'Backpacks',
    pricePaise: 649900,
    stock: 19,
    featured: false,
    ownerRole: 'sales',
    description:
      'Structured 22-litre daily carry backpack crafted from weatherproof ballistic nylon in deep ocean teal, featuring a suspended 16-inch laptop sleeve, quiet waterproof zips, and internal cable routing.',
    imageFiles: [
      { file: 'prod_nomad_backpack_1798817511016.jpg', alt: 'TIDE Nomad 22L ocean teal backpack' },
    ],
  },
  {
    name: 'TIDE Commuter Weatherproof Sling',
    slug: 'tide-commuter-weatherproof-sling',
    category: 'Backpacks',
    pricePaise: 349900,
    stock: 24,
    featured: false,
    ownerRole: 'admin',
    description:
      'Compact crossbody everyday sling in matte slate-teal technical fabric with turquoise zipper accents, quick-access rear pocket, and padded compartment for earbuds, phone, and chargers.',
    imageFiles: [
      { file: 'prod_commuter_sling_1798817522136.jpg', alt: 'TIDE Commuter crossbody tech sling' },
    ],
  },
];

async function uploadLocalImageSigned(filePath, alt, { config, owner }) {
  const bytes = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeType =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';

  const signed = createSignedUploadParams(config, owner._id, {
    fileName: path.basename(filePath),
    mimeType,
    fileSize: bytes.length,
  });

  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), path.basename(filePath));
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('signature', signed.signature);
  form.append('asset_folder', signed.assetFolder);
  form.append('public_id', signed.publicId);
  form.append('overwrite', String(signed.overwrite));
  form.append('allowed_formats', signed.allowedFormats.join(','));

  const res = await fetch(signed.uploadUrl, { method: 'POST', body: form });
  const json = await res.json();
  if (!res.ok || !json?.secure_url) {
    throw new Error(
      `Cloudinary upload failed for ${path.basename(filePath)} (${res.status}): ${
        json?.error?.message || 'unknown error'
      }`
    );
  }

  return {
    url: json.secure_url,
    publicId: json.public_id,
    alt,
  };
}

export async function seedDemoProducts({ assetDir = DEFAULT_ASSET_DIR } = {}) {
  if (!assetDir || !fs.existsSync(assetDir)) {
    throw new Error(
      'DEMO_ASSET_DIR must point to a valid directory containing demo product images'
    );
  }

  const config = validateEnv();
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@tide.demo').toLowerCase().trim();
  const salesEmail = (process.env.SEED_SALES_EMAIL || 'sales@tide.demo').toLowerCase().trim();

  const [adminUser, salesUser] = await Promise.all([
    User.findOne({ email: adminEmail }),
    User.findOne({ email: salesEmail }),
  ]);

  if (!adminUser || !salesUser) {
    throw new Error('Demo admin/sales users not found. Run npm run seed:demo first.');
  }

  const results = [];

  for (const item of DEMO_CATALOG) {
    const existing = await Product.findOne({ slug: item.slug });
    if (existing) {
      results.push({ slug: item.slug, action: 'skipped', images: existing.images.length });
      continue;
    }

    const owner = item.ownerRole === 'admin' ? adminUser : salesUser;
    const uploadedImages = [];

    for (const imgSpec of item.imageFiles) {
      const fullPath = path.join(assetDir, imgSpec.file);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Missing demo image file: ${imgSpec.file}`);
      }
      const uploaded = await uploadLocalImageSigned(fullPath, imgSpec.alt, {
        config,
        owner,
      });
      uploadedImages.push(uploaded);
    }

    // Fail-closed remote Cloudinary metadata verification before saving product
    await verifyUploadedProductImages(uploadedImages, { config, user: owner });

    await Product.create({
      name: item.name,
      slug: item.slug,
      description: item.description,
      category: item.category,
      pricePaise: item.pricePaise,
      stock: item.stock,
      images: uploadedImages,
      owner: owner._id,
      featured: item.featured,
      isActive: true,
    });

    results.push({
      slug: item.slug,
      action: 'created',
      category: item.category,
      images: uploadedImages.length,
    });
  }

  return results;
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  (async () => {
    try {
      const config = validateEnv();
      const conn = await connectDatabase(config.mongoUri, { autoIndex: false });
      if (conn.name !== 'tide-ecommerce') {
        throw new Error(
          `SAFETY ABORT: expected database "tide-ecommerce", connected to "${conn.name}"`
        );
      }
      const summary = await seedDemoProducts();
      console.info('Demo products seed summary:', JSON.stringify(summary, null, 2));
    } catch (err) {
      console.error('Demo products seed failed:', err?.message || 'Unknown error');
      process.exitCode = 1;
    } finally {
      await disconnectDatabase().catch(() => {});
    }
  })();
}
