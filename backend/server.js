import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import jwt from 'jsonwebtoken';

import User from './models/User.js';
import Incident from './models/Incident.js';

import authRoutes from './routes/auth.js';
import incidentRoutes from './routes/incidents.js';
import voteRoutes from './routes/votes.js';
import userRoutes from './routes/users.js';
import areaRoutes from './routes/areas.js';
import contradictionRoutes from './routes/contradictions.js';
import resolutionRoutes from './routes/resolution.js';
import karmaRoutes from './routes/karma.js';
import workflowRoutes from './routes/workflow.js';
import contactRoutes from './routes/contact.js';
import dashboardRoutes from './routes/dashboard.js';
import groupRoutes from './routes/groups.js';
import { scheduleContradictionTraining } from './jobs/contradictionTraining.js';
import { errorHandler, notFound } from './middleware/error.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map(o => o.trim().replace(/\/$/, ''));

// Socket.IO setup
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 60000,
});

// Make io accessible to routes
app.set('io', io);

// ─── SECURITY MIDDLEWARE ───────────────────────────────────────────────────────

// Helmet — sets security HTTP headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS — restrict origins
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
}));

// Body parsing — limit body size to prevent payload attacks
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Cookie parser
app.use(cookieParser());

// Compression
app.use(compression());

// NoSQL injection prevention
app.use(mongoSanitize({
  replaceWith: '_',
  onSanitize: ({ req, key }) => {
    console.warn(`[SECURITY] Sanitized key: ${key} in request to ${req.originalUrl}`);
  },
}));

// HTTP Parameter Pollution protection
app.use(hpp({
  whitelist: ['category', 'severity', 'status', 'lat', 'lng'],
}));

// ─── RATE LIMITING ─────────────────────────────────────────────────────────────
//
// Three-layer strategy:
//   1. globalLimiter  — IP-based ceiling (500/15 min). Stops volumetric floods
//                       from a single origin before anything else runs.
//   2. perUserLimiter — Per-account limit (100/15 min). Keyed by the JWT user
//                       ID so each authenticated session has its own independent
//                       counter. Guests (no valid token) fall back to IP.
//   3. authLimiter    — Strict IP limit (10/15 min) on OTP and admin-login
//                       routes. Token-based keying is not useful here because
//                       the attacker does not yet hold a valid token.
//   4. accessRequestLimiter — Separate pool (20/15 min) for the public
//                       request-access form to prevent spam submissions.

// Helper: extract user ID from a Bearer JWT without full verification.
// Used only for rate-limit key generation; the real auth check happens later
// in the protect() middleware.
function resolveRateLimitKey(req) {
  try {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      const decoded = jwt.decode(auth.split(' ')[1]);
      if (decoded && decoded.id) {
        return `user_${decoded.id}`;
      }
    }
  } catch {
    // ignored — fall through to IP
  }
  return req.ip;
}

// 1. Global IP ceiling — raised from 100 to 500 to accommodate legitimate traffic
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 500,
  message: { error: 'Too many requests from this IP, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});
app.use('/api', globalLimiter);

// 2. Per-user / per-session limiter — 100 req / 15 min per account
const perUserLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_USER_MAX) || 100,
  keyGenerator: resolveRateLimitKey,
  message: { error: 'Too many requests from this account. Please slow down and try again.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: (req) => {
    // Skip per-user check on auth routes — authLimiter handles those separately
    return req.path.startsWith('/auth/');
  },
});
app.use('/api', perUserLimiter);

// 3. Strict IP limiter for OTP + admin-login (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skip: (req) => req.path === '/request-access' || req.path === '/request-access/status',
  message: { error: 'Too many authentication attempts. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});
app.use('/api/auth', authLimiter);

// 4. Access request form — separate pool to prevent spam submissions
const accessRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many access request attempts. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});
app.use('/api/auth/request-access', accessRequestLimiter);

// Secure media route (Evidence Locker)
app.get('/uploads/:filename', async (req, res, next) => {
  try {
    const filename = req.params.filename;
    const filePath = path.join(__dirname, 'uploads', filename);
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Find incident associated with this file
    const fileUrl = `/uploads/${filename}`;
    const incident = await Incident.findOne({
      $or: [
        { 'photo.url': fileUrl },
        { 'video.url': fileUrl },
        { 'resolutionProof.url': fileUrl }
      ]
    }).lean();

    // If no incident found or incident is not sensitive, serve publicly
    if (!incident || !incident.isSensitive) {
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'public, max-age=86400');
      return res.sendFile(filePath);
    }

    // Incident IS sensitive. Enforce auth.
    // Images loaded via <img> tag will send cookies but not Authorization headers.
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies.refreshToken) {
      token = req.cookies.refreshToken;
    }

    if (!token) {
      return res.status(403).json({ error: 'Access denied: Restricted media' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      try {
        decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
      } catch (e) {
        return res.status(403).json({ error: 'Access denied: Invalid token' });
      }
    }

    const user = await User.findById(decoded.id).lean();
    if (!user) {
      return res.status(403).json({ error: 'Access denied: User not found' });
    }

    const isAuthorized = 
      user.role === 'admin' || 
      user.role === 'authority' || 
      user.role === 'ngo' || 
      (incident.poster && incident.poster.toString() === user._id.toString());

    if (!isAuthorized) {
      return res.status(403).json({ error: 'Access denied: Unauthorized' });
    }

    // User is authorized, serve the file
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'private, max-age=86400');
    return res.sendFile(filePath);
    
  } catch (error) {
    console.error('[Media] Serve error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── ROUTES ────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.json({ message: 'nagarsathi API is live', version: '1.0.0' }));

app.use('/api/auth', authRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/votes', voteRoutes);
app.use('/api/users', userRoutes);
app.use('/api/areas', areaRoutes);
app.use('/api/contradictions', contradictionRoutes);
app.use('/api/resolution', resolutionRoutes);
app.use('/api/karma', karmaRoutes);
app.use('/api/workflow', workflowRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/groups', groupRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── ERROR HANDLING ────────────────────────────────────────────────────────────

app.use(notFound);
app.use(errorHandler);

// ─── SOCKET.IO ─────────────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  socket.on('join-area', (areaId) => {
    socket.join(`area:${areaId}`);
  });

  socket.on('leave-area', (areaId) => {
    socket.leave(`area:${areaId}`);
  });

  socket.on('join-incident', (incidentId) => {
    socket.join(`incident:${incidentId}`);
  });

  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
  });
});

// ─── DATABASE + SERVER START ───────────────────────────────────────────────────

const PORT = process.env.PORT || 5000;

async function startServer() {
  let mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    console.log('[DB] No MONGODB_URI configured, starting in-memory server...');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create();
    mongoUri = mongod.getUri();
  }

  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 15000, connectTimeoutMS: 15000 });
    console.log('[DB] MongoDB connected');
  } catch (err) {
    console.log('[DB] Atlas connection failed, trying in-memory server...');
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      mongoUri = mongod.getUri();
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 15000, connectTimeoutMS: 15000 });
      console.log('[DB] In-memory MongoDB started');
    } catch (fallbackErr) {
      console.error('[DB] Failed to start MongoDB:', fallbackErr);
      process.exit(1);
    }
  }

  // Ensure Admin account exists
  const adminPhone = '+919999999999';
  const adminExists = await User.findOne({ phone: adminPhone });
  
  if (!adminExists || adminExists.role !== 'admin' || !adminExists.passwordHash) {
    console.log('[DB] Seeding/Updating system admin...');
    const adminPassword = 'adminPassword123';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(adminPassword, salt);
    
    await User.findOneAndUpdate(
      { phone: adminPhone },
      { 
        phone: adminPhone,
        name: 'nagarsathi Admin',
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
  }

  // Seed sample data if empty
  if ((await User.countDocuments()) <= 1) { // Only admin exists
    const user = await User.create({
      phone: '+919876543210', name: 'Demo Citizen', isVerified: true,
      karma: { points: 150, tier: 'active' },
    });

    const incidents = [
      { title: 'Large pothole causing accidents on main road', description: 'Multiple bikes have skidded here in the past week. Very dangerous at night.', category: 'infrastructure', severity: 'high', areaName: 'FC Road, Pune', pincode: '411005', location: { type: 'Point', coordinates: [73.8406, 18.5285] }, poster: user._id },
      { title: 'Waterlogging blocking traffic near bridge', description: 'Knee-deep water after last night\'s rain. Cars stuck for hours.', category: 'disaster', severity: 'critical', isUrgent: true, areaName: 'JM Road, Pune', pincode: '411005', location: { type: 'Point', coordinates: [73.8470, 18.5195] }, poster: user._id },
      { title: 'Illegal garbage dump near school', description: 'Open garbage pile attracting stray dogs. Children at risk.', category: 'environment', severity: 'medium', areaName: 'Kothrud, Pune', pincode: '411038', location: { type: 'Point', coordinates: [73.8077, 18.5074] }, poster: user._id },
      { title: 'Streetlight broken on entire stretch', description: 'No lights for 200 meters. Women feel unsafe walking.', category: 'infrastructure', severity: 'high', areaName: 'Baner, Pune', pincode: '411045', location: { type: 'Point', coordinates: [73.7898, 18.5590] }, poster: user._id },
      { title: 'Suspicious food stall near station', description: 'Using colored oil and reheating meat from days ago.', category: 'health_food', severity: 'medium', areaName: 'Pune Station Area', pincode: '411001', location: { type: 'Point', coordinates: [73.8744, 18.5285] }, poster: user._id },
      { title: 'Road caved in after pipeline burst', description: 'Huge sinkhole formed. Very dangerous.', category: 'infrastructure', severity: 'critical', isUrgent: true, areaName: 'Shivajinagar, Pune', pincode: '411005', location: { type: 'Point', coordinates: [73.8478, 18.5314] }, poster: user._id },
    ];

    for (const inc of incidents) {
      const created = await Incident.create(inc);
      created.confirmCount = Math.floor(Math.random() * 30) + 2;
      created.disputeCount = Math.floor(Math.random() * 5);
      created.commentCount = Math.floor(Math.random() * 8);
      created.feedScore = created.calculateFeedScore();
      await created.save();
    }
    user.postCount = incidents.length;
    await user.save();

    // Seed NGO user
    await User.create({
      phone: '+919876543211', name: 'Pune Civic Watch', isVerified: true,
      role: 'ngo',
      karma: { points: 300, tier: 'trusted' },
      organization: {
        name: 'Pune Civic Watch',
        operatingArea: { pincodes: ['411005', '411038', '411045', '411001'], areaNames: ['Pune'] },
        skillTags: ['infrastructure', 'environment', 'health_food'],
        volunteers: [
          { name: 'Rajesh Volunteer', phone: '+919999999901', active: true },
          { name: 'Priya Fieldworker', phone: '+919999999902', active: true },
        ],
      },
    });

    // Seed Authority user
    await User.create({
      phone: '+919876543212', name: 'PMC Roads Division', isVerified: true,
      role: 'authority',
      karma: { points: 500, tier: 'ward_champion' },
      organization: {
        name: 'Pune Municipal Corporation — Roads',
        department: 'roads',
        operatingArea: { pincodes: ['411005', '411038', '411045', '411001'], areaNames: ['Pune'] },
      },
    });

    console.log(`[DB] Seeded ${incidents.length} sample incidents + NGO + Authority users`);
  }

  scheduleContradictionTraining();

  httpServer.listen(PORT, () => {
    console.log(`[Server] nagarsathi API running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received. Shutting down gracefully...');
  httpServer.close(() => {
    mongoose.connection.close(false, () => {
      process.exit(0);
    });
  });
});
