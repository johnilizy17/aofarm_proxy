import serverless from 'serverless-http';
import express from 'express';
import axios from 'axios';
import cors from 'cors';
import helmet from 'helmet';

const app = express();

// Get configuration from environment variables
const WORKER_API_URL = process.env.WORKER_API_URL || 'https://oafarm.aofarm-tech.workers.dev/api/v1';

// Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    worker_url: WORKER_API_URL 
  });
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
      timeout: 25000, // 25 seconds (AWS Lambda timeout is 29s max for API Gateway)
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

// Export handler for AWS Lambda
export const handler = serverless(app);
