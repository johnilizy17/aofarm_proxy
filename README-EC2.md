# Aofarm Proxy - AWS EC2 Deployment Guide

Complete guide for deploying the Aofarm Proxy on AWS EC2 instance.

## Prerequisites

- AWS Account
- EC2 instance (t2.micro or larger recommended)
- Ubuntu 20.04 LTS or Ubuntu 22.04 LTS
- SSH access to your EC2 instance
- Domain name (optional, for production)

## Quick Start

### 1. Launch EC2 Instance

1. Go to AWS Console → EC2 → Launch Instance
2. Choose **Ubuntu Server 22.04 LTS**
3. Instance type: **t2.micro** (or larger)
4. Configure Security Group:
   - SSH (22) - Your IP
   - HTTP (80) - 0.0.0.0/0
   - HTTPS (443) - 0.0.0.0/0
   - Custom TCP (3000) - 0.0.0.0/0 (for direct access)
5. Create/select key pair
6. Launch instance

### 2. Connect to Instance

```bash
ssh -i your-key.pem ubuntu@your-ec2-ip
```

### 3. Upload Project Files

**Option A: Using Git (Recommended)**
```bash
# On EC2 instance
cd ~
git clone https://github.com/yourusername/aofarms.git
cd aofarms/aofarm_proxy
```

**Option B: Using SCP**
```bash
# On your local machine
scp -i your-key.pem -r /Users/macbook/Documents/GitHub/aofarms/aofarm_proxy ubuntu@your-ec2-ip:~/
```

### 4. Deploy Application

```bash
# On EC2 instance
cd ~/aofarm_proxy

# Make deployment script executable
chmod +x deploy.sh
chmod +x setup-nginx.sh

# Create .env file
cp .env.example .env
nano .env  # Edit with your configuration

# Run deployment script
./deploy.sh
```

### 5. Setup Nginx (Optional but Recommended)

```bash
# Setup Nginx reverse proxy with your domain
sudo ./setup-nginx.sh your-domain.com

# Or for IP-based access
sudo ./setup-nginx.sh $(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)
```

### 6. Install SSL Certificate (Production)

```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

## Configuration

### Environment Variables (.env)

```env
# Server Configuration
PORT=3000

# Worker API URL
WORKER_API_URL=https://oafarm.aofarm-tech.workers.dev/api/v1

# CORS Configuration
ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com
```

## Managing the Application

### PM2 Commands

```bash
# View status
pm2 status

# View logs
pm2 logs aofarm-proxy

# Restart application
pm2 restart aofarm-proxy

# Stop application
pm2 stop aofarm-proxy

# Monitor in real-time
pm2 monit
```

### Nginx Commands

```bash
# Check status
sudo systemctl status nginx

# Restart Nginx
sudo systemctl restart nginx

# View logs
sudo tail -f /var/log/nginx/aofarm-proxy-access.log
sudo tail -f /var/log/nginx/aofarm-proxy-error.log
```

## Testing the Deployment

### Direct Access (Port 3000)
```bash
curl http://your-ec2-ip:3000/health
```

### Via Nginx (Port 80/443)
```bash
curl http://your-domain.com/health
```

### Test Proxy Functionality
```bash
# Replace with your actual endpoint
curl http://your-domain.com/wallet
```

## Monitoring

### View Application Logs
```bash
pm2 logs aofarm-proxy --lines 100
```

### View System Resources
```bash
pm2 monit
```

### View Nginx Logs
```bash
sudo tail -f /var/log/nginx/aofarm-proxy-access.log
```

## Updating the Application

```bash
# Pull latest changes
cd ~/aofarm_proxy
git pull origin main

# Install dependencies
npm install --production

# Restart application
pm2 restart aofarm-proxy
```

## Troubleshooting

### Application not starting
```bash
# Check PM2 logs
pm2 logs aofarm-proxy

# Check if port 3000 is in use
sudo lsof -i :3000

# Restart PM2
pm2 restart aofarm-proxy
```

### Nginx 502 Bad Gateway
```bash
# Check if application is running
pm2 status

# Check Nginx error logs
sudo tail -f /var/log/nginx/aofarm-proxy-error.log

# Test Nginx configuration
sudo nginx -t
```

### Cannot connect to EC2
```bash
# Check security group rules in AWS Console
# Ensure ports 22, 80, 443, and 3000 are open

# Check if Nginx is running
sudo systemctl status nginx
```

## Security Best Practices

1. **Restrict SSH Access**
   - Only allow SSH from your IP in Security Group
   - Use key-based authentication only
   - Disable password authentication

2. **Close Port 3000** (after Nginx is setup)
   - Remove port 3000 from Security Group
   - Only expose 80 and 443

3. **Keep System Updated**
   ```bash
   sudo apt-get update
   sudo apt-get upgrade -y
   ```

4. **Setup Firewall**
   ```bash
   sudo ufw allow 22
   sudo ufw allow 80
   sudo ufw allow 443
   sudo ufw enable
   ```

5. **Monitor Logs Regularly**
   ```bash
   pm2 logs
   sudo tail -f /var/log/nginx/access.log
   ```

## Cost Estimation

- **t2.micro**: Free tier eligible (750 hours/month for 12 months)
- **t2.small**: ~$17/month
- **Data transfer**: First 1GB free, then $0.09/GB

## Backup and Recovery

### Backup Configuration
```bash
# Backup .env file
cp .env .env.backup

# Backup PM2 configuration
pm2 save
```

### Recovery
```bash
# Restore PM2 processes
pm2 resurrect
```

## Load Testing

```bash
# Install Apache Bench
sudo apt-get install apache2-utils

# Run load test
ab -n 1000 -c 10 http://your-domain.com/health
```

## Support

For issues or questions:
1. Check application logs: `pm2 logs aofarm-proxy`
2. Check Nginx logs: `sudo tail -f /var/log/nginx/aofarm-proxy-error.log`
3. Verify worker API is accessible: `curl https://oafarm.aofarm-tech.workers.dev/api/v1/health`
