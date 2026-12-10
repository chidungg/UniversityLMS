import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MongoClient } from 'mongodb';
import { EJSON } from 'bson';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_DIR = path.join(__dirname, '../../seed-data');

async function runSeed() {
  if (!process.env.MONGO_URI) {
    throw new Error('Missing MONGO_URI in backend/.env');
  }

  if (!fs.existsSync(SEED_DIR)) {
    throw new Error(`Seed directory not found: ${SEED_DIR}`);
  }

  const client = new MongoClient(process.env.MONGO_URI);
  try {
    await client.connect();
    const db = client.db(process.env.MONGO_DB_NAME || 'UniversityLMS');
    const files = fs.readdirSync(SEED_DIR).filter((f) => f.endsWith('.json'));

    if (files.length === 0) {
      console.log('No JSON files found in seed-data.');
      return;
    }

    for (const file of files) {
      const collectionName = path
        .basename(file, '.json')
        .replace(/^UniversityLMS\./, '');
      const raw = fs.readFileSync(path.join(SEED_DIR, file), 'utf-8');
      const docs = EJSON.parse(raw);

      if (Array.isArray(docs) && docs.length > 0) {
        const collection = db.collection(collectionName);
        await collection.deleteMany({});
        await collection.insertMany(docs);
        console.log(`Seeded ${docs.length} documents into "${collectionName}"`);
      }
    }

    console.log('Database seeding completed successfully.');
  } finally {
    await client.close();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});