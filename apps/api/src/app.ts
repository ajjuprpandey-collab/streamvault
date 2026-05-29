import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { apiRateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';

// Import routers
import authRouter from './routes/auth';
import videosRouter from './routes/videos';
import searchRouter from './routes/search';
import creatorRouter from './routes/creatorDashboard';
import adminRouter from './routes/admin';
import paymentsRouter from './routes/payments';
import webhooksRouter from './routes/webhooks';
import notificationsRouter from './routes/notifications';

const app = express();

// Security middlewares
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false,
}));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

app.use(cookieParser());

// Webhook routes must bypass general JSON parser because of Stripe raw signature verify.
// Webhook route has its own parser inside of it.
app.use('/api/webhooks', webhooksRouter);

// Standard JSON parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Apply rate limiter to all APIs
app.use('/api', apiRateLimiter);

// Health check endpoints
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Map routes
app.use('/api/auth', authRouter);
app.use('/api/videos', videosRouter);
app.use('/api/search', searchRouter);
app.use('/api/creator', creatorRouter);
app.use('/api/admin', adminRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/notifications', notificationsRouter);

// Global Error Handler
app.use(errorHandler);

export default app;
