import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

export function seedEnvironment(requireStripe = false) {
  if (existsSync('.env')) loadEnvFile();
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGO_URI to the evaluation replica set.');
  const key = process.env.STRIPE_SECRET_KEY || '';
  const testKey = /^sk_test_[a-zA-Z0-9]{20,}$/.test(key) ? key : null;
  if (requireStripe && !testKey) throw new Error('A Stripe test secret key is required for evaluation.');
  if (!testKey && /seed-eval-(flights|hotels)/.test(process.argv[1])) {
    console.warn('Offline fixtures only. Stripe payments and refunds cannot be demonstrated.');
  }
  return { uri, testKey };
}
