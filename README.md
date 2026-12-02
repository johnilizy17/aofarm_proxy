# Aofarm Proxy Server

A Node.js proxy server that forwards requests to the Aofarm Cloudflare Worker API.

## Features

- ✅ Proxies all requests to `https://oafarm.aofarm-tech.workers.dev/api/v1`
- ✅ CORS support
- ✅ Rate limiting (100 requests per 15 minutes per IP)
- ✅ Security headers with Helmet
- ✅ Request/Response logging
- ✅ Health check endpoint
- ✅ Environment configuration
- ✅ Graceful shutdown

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file:
```bash
cp .env.example .env
```

3. Configure environment variables in `.env`:
```env
PORT=3000
WORKER_API_URL=https://oafarm.aofarm-tech.workers.dev/api/v1
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001
```

## Usage

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

## API Endpoints

### Health Check
```
GET /health
```
Returns the server status.

### Proxy All Requests
All other requests are automatically proxied to the worker API:

```bash
# Example: Get wallet
GET http://localhost:3000/wallet

# Example: Create payment
POST http://localhost:3000/payment/create
```

The proxy will:
1. Forward the request method (GET, POST, PUT, DELETE, etc.)
2. Forward request body
3. Forward query parameters
4. Forward `Authorization` header
5. Forward custom headers like `X-API-Key`
6. Return the exact response from the worker

## Deployment

### Deploy to Vercel
```bash
npm i -g vercel
vercel
```

### Deploy to Railway
```bash
# Install Railway CLI
npm i -g @railway/cli

# Login and deploy
railway login
railway init
railway up
```

### Deploy to Render
1. Connect your GitHub repository
2. Set environment variables
3. Deploy

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `WORKER_API_URL` | Cloudflare Worker API URL | `https://oafarm.aofarm-tech.workers.dev/api/v1` |
| `ALLOWED_ORIGINS` | Comma-separated allowed CORS origins | `*` |

## Security

- Rate limiting: 100 requests per 15 minutes per IP
- Helmet for security headers
- CORS configuration
- Request timeout: 30 seconds

## License

MIT
# aofarm_proxy
