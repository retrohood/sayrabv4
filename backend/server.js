import dns from 'dns';
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import donationRoutes from './routes/donationRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import referralRoutes from './routes/referralRoutes.js';
import productRoutes from './routes/productRoutes.js';
import designRoutes from './routes/designRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import platformRoutes from './routes/platformRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import storeRoutes from './routes/storeRoutes.js';
import withdrawalRoutes from './routes/withdrawalRoutes.js';
import payoutRoutes from './routes/payoutRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import manufacturingRoutes from './routes/manufacturingRoutes.js';
import manufacturerRoutes from './routes/manufacturerRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import quotationRoutes from './routes/quotationRoutes.js';
import quotationJobRoutes from './routes/quotationJobRoutes.js';
import { callmakerIngestRouter } from './routes/callmakerInboxRoutes.js';
import { startQuotationWorker, stopQuotationWorker } from './services/quotationJobQueue.js';
import techpackRoutes from './routes/techpackRoutes.js';
import mockupStudioRoutes from './routes/mockupStudioRoutes.js';
import catalogMediaRoutes from './routes/catalogMediaRoutes.js';
import { CAMPAIGN_CATEGORIES, PRODUCT_CATEGORIES, SORT_OPTIONS } from './constants/index.js';

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)), override: true });

const app = express();
const PORT = process.env.PORT || 5000;

const normalizeOrigin = (value) => String(value || '').trim().replace(/\/+$/, '');
const configuredOrigins = [
  ...(process.env.CLIENT_URL || '').split(','),
  ...(process.env.CORS_ORIGINS || '').split(','),
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : []),
]
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = Array.from(new Set(configuredOrigins));

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalized = normalizeOrigin(origin);
    if (allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-API-Key'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const statusCode = process.env.NODE_ENV === 'production' && !dbConnected ? 503 : 200;
  res.status(statusCode).json({
    status: dbConnected ? 'ok' : 'degraded',
    api: 'available',
    database: dbConnected ? 'connected' : 'disconnected',
    message: dbConnected ? 'Sayrab API is running' : 'Sayrab API is running (database disconnected)',
  });
});

app.get('/api/constants', (req, res) => {
  res.json({
    campaignCategories: CAMPAIGN_CATEGORIES,
    productCategories: PRODUCT_CATEGORIES,
    sortOptions: Object.values(SORT_OPTIONS),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/products', productRoutes);
app.use('/api/designs', designRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/platform', platformRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/manufacturer', manufacturerRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/payouts', payoutRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/manufacturing', manufacturingRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/v1/quotations', quotationJobRoutes);
app.use('/v1/callmaker-inbox', callmakerIngestRouter);
app.use('/api/techpacks', techpackRoutes);
app.use('/api/mockup-studio', mockupStudioRoutes);
app.use('/api/catalog-media', catalogMediaRoutes);
app.use('/webhook', webhookRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Internal server error' });
});

const start = async () => {
  let databaseConnected = false;

  try {
    await connectDB();
    databaseConnected = true;
  } catch (error) {
    console.warn('MongoDB unavailable:', error.message);
    if (process.env.NODE_ENV === 'production') {
      console.error('Fatal: Database is required in production mode. Exiting...');
      throw error;
    }
    console.warn('Starting in demo mode. Auth data will not be saved until MongoDB is connected.');
  }

  startQuotationWorker();
  const listenWithRetry = (attempts = 5) => {
    const server = app.listen(PORT, () => {
      const mode = databaseConnected ? 'MongoDB connected' : 'demo mode';
      console.log(`Sayrab server running on port ${PORT} (${mode})`);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && attempts > 0) {
        console.warn(`Port ${PORT} is busy, retrying in 1s... (${attempts} retries left)`);
        setTimeout(() => {
          listenWithRetry(attempts - 1);
        }, 1000);
      } else {
        console.error('Server error:', err);
      }
    });

    const shutdown = () => {
      stopQuotationWorker();
      server.close(() => process.exit(0));
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  };

  listenWithRetry();
};

start();
