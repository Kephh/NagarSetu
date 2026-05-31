import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load models
import User from '../models/User.js';
import Incident from '../models/Incident.js';
import Group from '../models/Group.js';
import AccessRequest from '../models/AccessRequest.js';
import { DEFAULT_TENANT_ID } from '../config/governance.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

async function setupDb() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('Error: MONGODB_URI not found in .env');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  try {
    await mongoose.connect(mongoUri);
    console.log('Connected successfully.');

    // 1. Ensure Indexes
    console.log('Ensuring indexes...');
    await User.createIndexes();
    await Incident.createIndexes();
    await Group.createIndexes();
    await AccessRequest.createIndexes();
    console.log('Indexes synchronized.');

    // 2. Seed Sample Accounts
    const sampleUsers = [
      {
        phone: '+919999999999',
        tenantId: DEFAULT_TENANT_ID,
        name: 'NagarSetu Admin',
        role: 'admin',
        authorityLevel: 5,
        password: 'adminPassword123',
        karma: { points: 1000, tier: 'civic_guardian' }
      },
      {
        phone: '+919876543210',
        tenantId: DEFAULT_TENANT_ID,
        name: 'Ramesh Kumar',
        role: 'citizen',
        password: 'userPassword123',
        karma: { points: 50, tier: 'new_user' }
      },
      {
        phone: '+918888888888',
        tenantId: DEFAULT_TENANT_ID,
        name: 'Green Earth NGO',
        role: 'ngo',
        password: 'ngoPassword123',
        karma: { points: 500, tier: 'ward_champion' },
        organization: {
          name: 'Green Earth Foundation',
          department: 'sanitation',
          skillTags: ['environment', 'disaster'],
          categoryScopes: ['environment', 'disaster'],
          operatingArea: { pincodes: ['411005', '411038'], areaNames: ['Pune'] }
        }
      },
      {
        phone: '+917777777777',
        tenantId: DEFAULT_TENANT_ID,
        name: 'Inspector Sharma',
        role: 'authority',
        authorityLevel: 2,
        password: 'policePassword123',
        karma: { points: 300, tier: 'trusted' },
        organization: {
          name: 'City Police',
          department: 'police',
          authorityLevel: 2,
          skillTags: ['crime_safety', 'women_safety'],
          categoryScopes: ['crime_safety', 'women_safety', 'child_safety', 'disaster'],
          operatingArea: { pincodes: ['411001', '411005', '411038', '411045'], areaNames: ['Pune'] }
        }
      }
    ];

    console.log('Seeding sample accounts...');
    const salt = await bcrypt.genSalt(10);

    for (const u of sampleUsers) {
      console.log(`Checking for ${u.role}: ${u.phone}...`);
      const existing = await User.findOne({ phone: u.phone });
      
      if (!existing || existing.role !== u.role || !existing.passwordHash) {
        const passwordHash = await bcrypt.hash(u.password, salt);
        await User.findOneAndUpdate(
          { phone: u.phone },
          { 
            ...u,
            passwordHash,
            isVerified: true,
            location: {
              coordinates: { type: 'Point', coordinates: [73.8567, 18.5204] }
            }
          },
          { upsert: true, new: true }
        );
        console.log(`- Created/Updated ${u.role} account.`);
      } else {
        console.log(`- ${u.role} account already exists.`);
      }
    }

    console.log('\n--- Setup Complete ---');
    console.log('Sample Logins:');
    sampleUsers.forEach(u => {
      console.log(`${u.role.toUpperCase()}: ${u.phone} / ${u.password}`);
    });
    console.log('-----------------------');

    process.exit(0);
  } catch (error) {
    console.error('Setup failed:', error);
    process.exit(1);
  }
}

setupDb();
