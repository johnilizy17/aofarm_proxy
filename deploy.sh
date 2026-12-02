#!/bin/bash

# Aofarm Proxy Deployment Script for EC2
# Usage: ./deploy.sh

set -e

echo "🚀 Starting Aofarm Proxy deployment..."

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
   echo -e "${RED}Please do not run as root${NC}"
   exit 1
fi

# Update system packages
echo -e "${YELLOW}Updating system packages...${NC}"
sudo apt-get update

# Install Node.js if not installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Installing Node.js...${NC}"
    curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
    sudo apt-get install -y nodejs
fi

echo -e "${GREEN}Node version: $(node --version)${NC}"
echo -e "${GREEN}NPM version: $(npm --version)${NC}"

# Install PM2 globally if not installed
if ! command -v pm2 &> /dev/null; then
    echo -e "${YELLOW}Installing PM2...${NC}"
    sudo npm install -g pm2
fi

# Install dependencies
echo -e "${YELLOW}Installing dependencies...${NC}"
npm install --production

# Create logs directory
mkdir -p logs

# Check if .env file exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}Creating .env file from example...${NC}"
    cp .env.example .env
    echo -e "${RED}⚠️  Please update .env file with your configuration${NC}"
    exit 1
fi

# Stop existing PM2 process if running
if pm2 list | grep -q "aofarm-proxy"; then
    echo -e "${YELLOW}Stopping existing process...${NC}"
    pm2 stop aofarm-proxy
    pm2 delete aofarm-proxy
fi

# Start the application with PM2
echo -e "${YELLOW}Starting application with PM2...${NC}"
pm2 start ecosystem.config.js

# Save PM2 process list
pm2 save

# Setup PM2 to start on system boot
echo -e "${YELLOW}Setting up PM2 startup script...${NC}"
sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u $USER --hp $HOME

echo -e "${GREEN}✅ Deployment completed successfully!${NC}"
echo -e "${GREEN}Application is running on port 3000${NC}"
echo ""
echo -e "${YELLOW}Useful commands:${NC}"
echo "  pm2 status          - Check application status"
echo "  pm2 logs            - View application logs"
echo "  pm2 restart all     - Restart application"
echo "  pm2 stop all        - Stop application"
echo ""
echo -e "${YELLOW}Configure Nginx reverse proxy:${NC}"
echo "  sudo bash setup-nginx.sh"
