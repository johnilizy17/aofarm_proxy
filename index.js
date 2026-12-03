import express from 'express';
import axios from 'axios';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { generateWalletAccount } from './wallet/generate.js';
import fs from 'fs';
import path from 'path';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const WORKER_API_URL = process.env.WORKER_API_URL || 'https://oafarm.aofarm-tech.workers.dev/api/v1';

// Let's Encrypt ACME HTTP-01 challenge
const ACME_WEBROOT = '/var/www/acme';
app.get('/.well-known/acme-challenge/:token', (req, res) => {
  const token = req.params.token;

  if (!/^[A-Za-z0-9_-]+$/.test(token)) {
    return res.sendStatus(400);
  }

  const filePath = path.join(ACME_WEBROOT, '.well-known', 'acme-challenge', token);

  if (!fs.existsSync(filePath)) {
    return res.sendStatus(404);
  }

  res.type('text/plain');
  res.sendFile(filePath);
});

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Proxy middleware
const proxyRequest = async (req, res) => {
  try {
    const path = req.params[0] || '';
    const targetUrl = `${WORKER_API_URL}/${path}`;
    
    // Prepare headers
    const headers = {
      'Content-Type': req.headers['content-type'] || 'application/json',
    };

    // Forward authorization header if present
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization;
    }

    // Forward custom headers
    if (req.headers['x-api-key']) {
      headers['X-API-Key'] = req.headers['x-api-key'];
    }

    console.log(`[${req.method}] Proxying request to: ${targetUrl}`);

    // Make request to worker
    const response = await axios({
      method: req.method.toLowerCase(),
      url: targetUrl,
      data: req.body,
      params: req.query,
      headers,
      timeout: 30000, // 30 seconds timeout
      validateStatus: () => true, // Don't throw on any status code
    });

    // Forward response
    res.status(response.status).json(response.data);
  } catch (error) {
    console.error('Proxy error:', error.message);
    
    if (error.code === 'ECONNABORTED') {
      return res.status(504).json({ 
        error: 'Gateway Timeout', 
        message: 'Request to worker API timed out' 
      });
    }

    if (error.response) {
      return res.status(error.response.status).json(error.response.data);
    }

    res.status(500).json({ 
      error: 'Proxy Error', 
      message: error.message 
    });
  }
};

// Wallet - generate virtual account via Polaris then save to worker
app.post('/wallet/generate', generateWalletAccount);

// Catch all proxy routes
app.all('/*', proxyRequest);

// Error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal Server Error', 
    message: err.message 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Aofarm Proxy Server running on port ${PORT}`);
  console.log(`📡 Proxying requests to: ${WORKER_API_URL}`);
  console.log(`🏥 Health check: http://localhost:${PORT}/health`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  process.exit(0);
});
