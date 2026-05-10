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

    // 2. Seed Admin Account
    const adminPhone = '+919999999999';
    const adminPassword = 'adminPassword123';
    
    console.log(`Checking for admin account (${adminPhone})...`);
    const adminExists = await User.findOne({ phone: adminPhone });

    if (!adminExists || adminExists.role !== 'admin' || !adminExists.passwordHash) {
      console.log('Seeding system admin...');
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(adminPassword, salt);
      
      await User.findOneAndUpdate(
        { phone: adminPhone },
        { 
          phone: adminPhone,
          name: 'NagarSetu Admin',
          role: 'admin',
          passwordHash,
          isVerified: true,
          karma: { points: 1000, tier: 'civic_guardian' },
          location: {
            coordinates: { type: 'Point', coordinates: [73.8567, 18.5204] }
          }
        },
        { upsert: true, new: true }
      );
      console.log('Admin account created/updated.');
    } else {
      console.log('Admin account already exists.');
    }

    console.log('\n--- Setup Complete ---');
    console.log('Admin Phone: ' + adminPhone);
    console.log('Admin Pass:  ' + adminPassword);
    console.log('-----------------------');

    process.exit(0);
  } catch (error) {
    console.error('Setup failed:', error);
    process.exit(1);
  }
}

setupDb();
