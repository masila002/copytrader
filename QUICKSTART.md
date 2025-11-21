# 🚀 Quick Start Guide

Get your Deriv copy-trading system running in 5 minutes!

## ⚡ 30-Second Summary

1. **Get API tokens** from your Deriv account (account settings → API tokens)
2. **Install**: `npm install`
3. **Run**: `npm start`
4. **Open Master**: `http://localhost:3000/master` → paste token → get Channel ID
5. **Open Follower**: `http://localhost:3000/follower` → paste token + Channel ID → listen for trades

## 📋 Step-by-Step

### Step 1: Get API Tokens (2 minutes)

#### For Master Trader:
1. Log in to [Deriv](https://deriv.com)
2. Go to Account → Settings → API tokens
3. Click "Create new token"
4. Name: "Copy Trader Master"
5. Scope: Select "Trade"
6. Click "Create"
7. Copy the token (starts with `dxxx_`)

#### For Each Follower:
Repeat the same process with a different account/token.

### Step 2: Install & Start Server (1 minute)

```powershell
# Navigate to project directory
cd "c:\Users\Francis\Desktop\Projects\copy trder"

# Install dependencies
npm install

# Start the server
npm start
```

**Expected Output:**
```
╔════════════════════════════════════════════╗
║  Deriv Copy-Trading System Started         ║
║  Server running on http://localhost:3000   ║
║                                            ║
║  Master UI: http://localhost:3000/master   ║
║  Follower UI: http://localhost:3000/follower
╚════════════════════════════════════════════╝
```

Server is now running! Keep this terminal open.

### Step 3: Connect Master (1 minute)

1. Open new browser tab: **http://localhost:3000/master**
2. Paste your master API token in the text area
3. Click "Connect Master Account"
4. Wait for "✅ Connected!" message
5. **Copy your Channel ID** (e.g., `CH_abc123xyz`)

You're the master! Now set up followers.

### Step 4: Connect Followers (1 minute per follower)

For each follower:

1. Open new browser: **http://localhost:3000/follower**
2. Enter:
   - Your follower API token
   - Master's Channel ID (from Step 3)
3. Click "Join Trading Session"
4. Wait for "✅ Connected! Listening for trades..." 
5. See "🟢 Connected & Listening"

Repeat for as many followers as you want (tested up to 200+).

### Step 5: Test Execution

1. **As Master**: Execute a trade on Deriv account
   - Example: EUR/USD Call for $100, 5 minute expiry
2. **Check Followers**: Each should auto-execute same trade
   - Same symbol, type, amount, duration
   - View in "Last Executed Trade" section

Done! 🎉

## 🛑 Stopping the System

Press `Ctrl+C` in the terminal where server is running.

## ⚙️ Common Issues

| Issue | Solution |
|-------|----------|
| "Cannot find module 'express'" | Run `npm install` first |
| "Port 3000 already in use" | Change PORT in `.env` or kill other process |
| "Token is invalid" | Regenerate from Deriv (may be expired) |
| "Failed to connect to Deriv" | Check internet, verify token is correct |
| Trades not copying | Check follower shows "Connected & Listening" |

## 📖 Full Documentation

See **README.md** for:
- Complete feature list
- API endpoint documentation
- Configuration options
- Production deployment guide
- Troubleshooting help
- Security best practices

## 🆘 Need Help?

1. Check the **README.md** troubleshooting section
2. Verify server logs (bottom of terminal)
3. Open browser console (F12) for client errors
4. Check Deriv account settings and token

---

**Pro Tips:**
- Use demo tokens first to test without real money
- Keep master browser tab open while trading
- Followers can join/leave anytime
- All data cleared when server stops (memory-based)
- Works best with stable internet connection

**Ready? Start with Step 2 above!** 🚀
