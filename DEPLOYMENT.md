# Deployment Guide

Learn how to deploy the Deriv Copy-Trading System to production environments.

## 🏠 Local Development

### Running Locally
```powershell
npm install
npm start
```

Access at: `http://localhost:3000`

### Development Mode
```powershell
$env:NODE_ENV="development"
npm start
```

---

## ☁️ Cloud Deployment Options

### Option 1: Heroku (Recommended for Beginners)

**Pros**: Easy setup, free tier available, auto-scaling  
**Cons**: Limited free tier, cold starts

#### Steps:

1. **Install Heroku CLI**
   ```powershell
   # Download from https://devcenter.heroku.com/articles/heroku-cli
   heroku --version
   ```

2. **Login to Heroku**
   ```powershell
   heroku login
   ```

3. **Create app**
   ```powershell
   cd "c:\Users\Francis\Desktop\Projects\copy trder"
   heroku create your-copy-trader-app
   ```

4. **Add Procfile** (already included, but ensure it exists)
   ```
   web: node src/server.js
   ```

5. **Deploy**
   ```powershell
   git push heroku main
   ```

6. **View logs**
   ```powershell
   heroku logs --tail
   ```

**Access**: `https://your-copy-trader-app.herokuapp.com`

---

### Option 2: AWS EC2 (Recommended for Production)

**Pros**: Full control, scalable, secure  
**Cons**: Requires configuration

#### Steps:

1. **Launch EC2 Instance**
   - AMI: Ubuntu 20.04 LTS
   - Instance Type: t3.micro (free tier)
   - Security Group: Allow ports 22, 80, 443

2. **SSH into instance**
   ```bash
   ssh -i your-key.pem ubuntu@your-ec2-ip
   ```

3. **Install Node.js**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   node --version
   ```

4. **Clone repository**
   ```bash
   git clone https://github.com/your-repo/copy-trader.git
   cd copy-trader
   npm install
   ```

5. **Install PM2** (process manager)
   ```bash
   sudo npm install -g pm2
   pm2 start src/server.js --name "copy-trader"
   pm2 startup
   pm2 save
   ```

6. **Configure Nginx** (reverse proxy)
   ```bash
   sudo apt-get install -y nginx
   sudo nano /etc/nginx/sites-available/default
   ```

   Replace with:
   ```nginx
   server {
     listen 80 default_server;
     server_name _;
     
     location / {
       proxy_pass http://localhost:3000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
     }
   }
   ```

7. **Enable SSL** (Let's Encrypt)
   ```bash
   sudo apt-get install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com
   ```

8. **Restart Nginx**
   ```bash
   sudo systemctl restart nginx
   ```

**Access**: `https://yourdomain.com`

---

### Option 3: DigitalOcean App Platform

**Pros**: Simple, affordable, good for small apps  
**Cons**: Less control than EC2

#### Steps:

1. **Connect GitHub repository**
   - Login to DigitalOcean
   - Go to Apps → Create App
   - Select your GitHub repo

2. **Configure**
   - Build command: `npm install`
   - Run command: `npm start`
   - Port: 3000

3. **Deploy**
   - DigitalOcean auto-deploys on push

**Access**: `https://your-app.ondigitalocean.app`

---

### Option 4: Railway

**Pros**: Dead simple, GitHub auto-deploy  
**Cons**: Limited free tier

#### Steps:

1. **Connect GitHub**
   - Go to railway.app
   - Login with GitHub
   - Select repo

2. **Deploy**
   - Railway auto-detects Node.js
   - Auto-deploys on push

**Access**: `https://your-app-name.railway.app`

---

### Option 5: Render

**Pros**: Free tier, easy setup  
**Cons**: Sleeps after inactivity

#### Steps:

1. **Connect GitHub**
   - Go to render.com
   - Create New → Web Service
   - Select GitHub repo

2. **Configure**
   - Build: `npm install`
   - Start: `npm start`

3. **Deploy**

**Access**: `https://your-copy-trader.onrender.com`

---

## 🔒 Production Configuration

### Environment Variables

Create `.env` file:

```env
# Server
PORT=3000
NODE_ENV=production

# Security
API_KEY=your_secret_api_key
JWT_SECRET=your_jwt_secret

# Deriv
DERIV_WS_URL=wss://ws.derivws.com/websockets/v3

# Database (if adding later)
DATABASE_URL=postgresql://user:pass@host/db

# Monitoring
SENTRY_DSN=https://your-sentry-dsn

# Email (for alerts)
SMTP_URL=smtp://user:pass@smtp.provider.com
```

### Security Checklist

- [ ] Enable HTTPS/SSL
- [ ] Add API authentication
- [ ] Enable CORS with specific origins
- [ ] Add rate limiting
- [ ] Use strong JWT secrets
- [ ] Implement logging & monitoring
- [ ] Set secure HTTP headers
- [ ] Enable CSRF protection
- [ ] Validate all inputs
- [ ] Use environment variables for secrets

### Example: Production Server Setup

```javascript
// src/server.js - Production additions

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests'
});
app.use('/api/', limiter);

// API key authentication
app.use('/api/', (req, res, next) => {
  if (req.path.includes('/health')) {
    return next();
  }
  
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

// Rest of server code...
```

---

## 📊 Monitoring & Logging

### Using PM2

```bash
# Monitor in real-time
pm2 monit

# View logs
pm2 logs copy-trader

# Save logs
pm2 logs copy-trader > app.log
```

### Using Sentry (Error Tracking)

```bash
npm install @sentry/node
```

```javascript
const Sentry = require('@sentry/node');

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 1.0,
});

app.use(Sentry.Handlers.requestHandler());
app.use(Sentry.Handlers.errorHandler());
```

### Using Winston (Logging)

```bash
npm install winston
```

```javascript
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});

logger.info('Server started');
```

---

## 🔄 CI/CD Pipeline

### GitHub Actions Example

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      
      - name: Use Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: npm install
      
      - name: Run tests
        run: npm test
      
      - name: Deploy to Heroku
        uses: akhileshns/heroku-deploy@v3.12.12
        with:
          heroku_api_key: ${{secrets.HEROKU_API_KEY}}
          heroku_app_name: your-copy-trader-app
          heroku_email: your-email@example.com
```

---

## 🚀 Scaling Tips

### Horizontal Scaling
- Deploy multiple instances behind load balancer
- Use Redis for session sharing
- Database for persistent storage

### Vertical Scaling
- Increase server RAM
- Use faster Node.js version
- Optimize database queries

### Performance Optimization
```javascript
// Enable compression
const compression = require('compression');
app.use(compression());

// Cache headers
app.use((req, res, next) => {
  res.header('Cache-Control', 'public, max-age=3600');
  next();
});
```

---

## 🆘 Troubleshooting Deployment

| Issue | Solution |
|-------|----------|
| 502 Bad Gateway | Restart app or check if port is correct |
| Connection timeout | Check firewall, security groups, port accessibility |
| High memory usage | Increase RAM or use clustering |
| Slow response | Add caching, optimize queries, use CDN |
| CORS errors | Configure CORS origins correctly |
| SSL certificate error | Renew certificate or check domain |

---

## 📋 Deployment Checklist

- [ ] Node.js version compatible
- [ ] All dependencies installed
- [ ] Environment variables set
- [ ] SSL/HTTPS configured
- [ ] Database (if needed) configured
- [ ] Monitoring enabled
- [ ] Backups scheduled
- [ ] Documentation updated
- [ ] Security review completed
- [ ] Load testing done
- [ ] Rollback plan documented

---

## 🎯 Recommended Stack

**For Small Deployments:**
- Railway or Render (free tier)
- No database needed
- GitHub auto-deploy

**For Growing Deployments:**
- DigitalOcean App Platform
- PostgreSQL for persistence
- GitHub Actions for CI/CD

**For Enterprise:**
- AWS EC2 + RDS
- Kubernetes (EKS)
- CloudFront + API Gateway
- Comprehensive monitoring

---

**Deployment Version**: 1.0  
**Last Updated**: November 21, 2025
