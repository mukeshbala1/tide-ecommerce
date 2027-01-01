import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/index.js';

dotenv.config();

/**
 * Idempotently seeds disposable demo accounts for Admin, Sales Person, and User.
 * NEVER invoked automatically during production server startup.
 */
export async function seedDemoUsers(options = {}) {
  const env = options.env || process.env;
  const saltRounds = Number(env.BCRYPT_SALT_ROUNDS || 12);

  const accounts = [
    {
      name: 'TIDE Demo Admin',
      email: (env.SEED_ADMIN_EMAIL || 'admin@tide.demo').toLowerCase().trim(),
      password: env.SEED_ADMIN_PASSWORD,
      role: 'admin',
      label: 'SEED_ADMIN_PASSWORD',
    },
    {
      name: 'TIDE Demo Sales',
      email: (env.SEED_SALES_EMAIL || 'sales@tide.demo').toLowerCase().trim(),
      password: env.SEED_SALES_PASSWORD,
      role: 'sales',
      label: 'SEED_SALES_PASSWORD',
    },
    {
      name: 'TIDE Demo User',
      email: (env.SEED_USER_EMAIL || 'user@tide.demo').toLowerCase().trim(),
      password: env.SEED_USER_PASSWORD,
      role: 'user',
      label: 'SEED_USER_PASSWORD',
    },
  ];

  const missing = accounts.filter((acc) => !acc.password || acc.password.length < 8);
  if (missing.length > 0) {
    const names = missing.map((acc) => acc.label).join(', ');
    throw new Error(
      `Missing or too-short demo seed password environment variables (min 8 chars): ${names}`
    );
  }

  const results = [];
  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password, saltRounds);
    const existing = await User.findOne({ email: account.email });

    if (existing) {
      existing.name = account.name;
      existing.role = account.role;
      existing.isActive = true;
      existing.passwordHash = passwordHash;
      await existing.save();
      results.push({ email: existing.email, role: existing.role, action: 'updated' });
    } else {
      const created = await User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        isActive: true,
      });
      results.push({ email: created.email, role: created.role, action: 'created' });
    }
  }

  return results;
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  (async () => {
    try {
      if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI is required to run demo seeding');
      }
      await connectDatabase(process.env.MONGODB_URI);
      const summary = await seedDemoUsers();
      console.info('Demo accounts seeded successfully:', summary);
    } catch (err) {
      console.error('Demo seed failed:', err?.message || 'Unknown error');
      process.exitCode = 1;
    } finally {
      await disconnectDatabase().catch(() => {});
    }
  })();
}
