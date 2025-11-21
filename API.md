# API Documentation

Complete REST API reference for Deriv Copy-Trading System.

## Base URL

```
http://localhost:3000
```

## Response Format

All responses are JSON with the following structure:

**Success Response:**
```json
{
  "success": true,
  "data": { ... }
}
```

**Error Response:**
```json
{
  "error": "Error message",
  "details": "Additional details (optional)"
}
```

---

## Endpoints

### System

#### Health Check
Check if the server is running.

```
GET /api/health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2025-11-21T10:30:45.123Z"
}
```

---

#### System Statistics
Get current system statistics and active sessions.

```
GET /api/stats
```

**Response:**
```json
{
  "sessions": {
    "totalMasters": 3,
    "totalFollowers": 15,
    "totalChannels": 3,
    "masters": [
      {
        "masterId": "MASTER_abc123xyz",
        "channelId": "CH_xyz789abc",
        "isConnected": true,
        "followersCount": 5,
        "tradesCount": 12,
        "reconnectAttempts": 0,
        "lastError": null
      }
    ],
    "followers": [
      {
        "followerId": "FOLLOWER_def456ghi",
        "channelId": "CH_xyz789abc",
        "masterId": "MASTER_abc123xyz",
        "isConnected": true,
        "lastExecutedTrade": {...},
        "reconnectAttempts": 0,
        "lastError": null
      }
    ]
  },
  "broadcaster": {
    "activeMasters": 3,
    "activeFollowers": 15,
    "mastersStatus": [...],
    "followersStatus": [...]
  },
  "timestamp": "2025-11-21T10:30:45.123Z"
}
```

---

### Master Trader

#### Register Master
Initialize a new master trading session.

```
POST /api/master/register
Content-Type: application/json
```

**Request Body:**
```json
{
  "token": "dxxx_1a2b3c4d5e6f7g8h9i0j"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "masterId": "MASTER_abc123xyz",
  "channelId": "CH_xyz789abc",
  "message": "Master registered successfully. Share this Channel ID with followers."
}
```

**Error Responses:**
- `400 Bad Request` - Missing token
- `500 Internal Server Error` - Failed to connect to Deriv API

**Example:**
```bash
curl -X POST http://localhost:3000/api/master/register \
  -H "Content-Type: application/json" \
  -d '{"token": "dxxx_1a2b3c4d5e6f7g8h9i0j"}'
```

---

#### Get Master Status
Get current status of a master trader.

```
GET /api/master/:masterId
```

**Parameters:**
- `masterId` (string, required): Master ID returned from registration

**Response (200 OK):**
```json
{
  "masterId": "MASTER_abc123xyz",
  "channelId": "CH_xyz789abc",
  "isConnected": true,
  "followersCount": 5,
  "tradesCount": 12,
  "lastTrades": [
    {
      "contractId": "12345678",
      "symbol": "EUR/USD",
      "contractType": "CALL",
      "amount": 100,
      "duration": 5,
      "durationUnit": "t",
      "entrySpot": 1.0850,
      "timestamp": 1700575200000
    }
  ],
  "reconnectAttempts": 0,
  "lastError": null
}
```

**Error Responses:**
- `404 Not Found` - Master not found

**Example:**
```bash
curl http://localhost:3000/api/master/MASTER_abc123xyz
```

---

#### Get Master Trades
Retrieve all trades executed by a master.

```
GET /api/master/:masterId/trades
```

**Parameters:**
- `masterId` (string, required): Master ID

**Response (200 OK):**
```json
{
  "masterId": "MASTER_abc123xyz",
  "tradesCount": 12,
  "trades": [
    {
      "contractId": "12345678",
      "symbol": "EUR/USD",
      "contractType": "CALL",
      "amount": 100,
      "duration": 5,
      "durationUnit": "t",
      "entrySpot": 1.0850,
      "entryTime": 1700575200,
      "payout": 185,
      "premium": 100,
      "timestamp": 1700575200000
    }
  ]
}
```

**Error Responses:**
- `404 Not Found` - Master not found

---

#### Disconnect Master
Disconnect a master trader and all their followers.

```
POST /api/master/:masterId/disconnect
```

**Parameters:**
- `masterId` (string, required): Master ID

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Master disconnected"
}
```

**Error Responses:**
- `404 Not Found` - Master not found

---

### Follower

#### Register Follower
Join a master's trading session.

```
POST /api/follower/register
Content-Type: application/json
```

**Request Body:**
```json
{
  "token": "dxxx_9i8h7g6f5e4d3c2b1a0z",
  "channelId": "CH_xyz789abc",
  "masterId": "MASTER_abc123xyz"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "followerId": "FOLLOWER_def456ghi",
  "channelId": "CH_xyz789abc",
  "masterId": "MASTER_abc123xyz",
  "message": "Follower registered successfully and listening for trades"
}
```

**Error Responses:**
- `400 Bad Request` - Missing required fields
- `404 Not Found` - Invalid channel ID
- `500 Internal Server Error` - Failed to connect to Deriv API

**Example:**
```bash
curl -X POST http://localhost:3000/api/follower/register \
  -H "Content-Type: application/json" \
  -d '{
    "token": "dxxx_9i8h7g6f5e4d3c2b1a0z",
    "channelId": "CH_xyz789abc",
    "masterId": "MASTER_abc123xyz"
  }'
```

---

#### Get Follower Status
Get current status of a follower.

```
GET /api/follower/:followerId
```

**Parameters:**
- `followerId` (string, required): Follower ID returned from registration

**Response (200 OK):**
```json
{
  "followerId": "FOLLOWER_def456ghi",
  "channelId": "CH_xyz789abc",
  "masterId": "MASTER_abc123xyz",
  "isConnected": true,
  "lastExecutedTrade": {
    "symbol": "EUR/USD",
    "contractType": "CALL",
    "amount": 100,
    "duration": 5,
    "status": "executed",
    "timestamp": 1700575200000
  },
  "reconnectAttempts": 0,
  "lastError": null
}
```

**Error Responses:**
- `404 Not Found` - Follower not found

**Example:**
```bash
curl http://localhost:3000/api/follower/FOLLOWER_def456ghi
```

---

#### Disconnect Follower
Stop a follower from copying trades.

```
POST /api/follower/:followerId/disconnect
```

**Parameters:**
- `followerId` (string, required): Follower ID

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Follower disconnected"
}
```

**Error Responses:**
- `404 Not Found` - Follower not found

---

## Data Models

### Trade Object
```json
{
  "contractId": "12345678",           // Unique contract ID
  "symbol": "EUR/USD",                 // Trading pair
  "contractType": "CALL",              // CALL or PUT
  "amount": 100,                       // Stake amount in USD
  "duration": 5,                       // Time duration
  "durationUnit": "t",                 // 't' for ticks, 'm' for minutes, 'h' for hours
  "entrySpot": 1.0850,                // Entry price
  "entryTime": 1700575200,            // Unix timestamp
  "payout": 185,                      // Potential payout
  "premium": 100,                     // Premium/stake paid
  "timestamp": 1700575200000          // JavaScript timestamp (ms)
}
```

### Master Session Object
```json
{
  "masterId": "MASTER_abc123xyz",
  "token": "dxxx_1a2b3c4d5e6f7g8h9i0j",
  "channelId": "CH_xyz789abc",
  "isConnected": true,
  "followers": ["FOLLOWER_001", "FOLLOWER_002"],
  "trades": [...],                    // Array of trade objects
  "reconnectAttempts": 0,
  "maxReconnectAttempts": 10,
  "lastError": null
}
```

### Follower Session Object
```json
{
  "followerId": "FOLLOWER_def456ghi",
  "token": "dxxx_9i8h7g6f5e4d3c2b1a0z",
  "channelId": "CH_xyz789abc",
  "masterId": "MASTER_abc123xyz",
  "isConnected": true,
  "lastExecutedTrade": {...},         // Last trade object
  "reconnectAttempts": 0,
  "maxReconnectAttempts": 10,
  "lastError": null
}
```

---

## Error Codes

| Code | Message | Cause |
|------|---------|-------|
| 400 | Token is required | Missing token in request body |
| 400 | Token, channelId, and masterId are required | Missing fields in follower registration |
| 404 | Master not found | Invalid master ID |
| 404 | Follower not found | Invalid follower ID |
| 404 | Invalid channel ID | Channel doesn't exist or master disconnected |
| 500 | Failed to connect to Deriv API | Token invalid or Deriv API unreachable |
| 500 | Internal server error | Unexpected server error |

---

## Rate Limiting (Optional)

Currently, no rate limiting is implemented. For production:

```javascript
// Add to server.js
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 100,                   // 100 requests per window
});

app.use('/api/', limiter);
```

---

## WebSocket Events (Internal)

The system uses WebSocket connections to Deriv API internally. These are not exposed to clients.

**Master Client Events:**
- `connect`: Connected to Deriv
- `disconnect`: Disconnected from Deriv
- `error`: Error occurred
- `message`: Raw message received
- `tradeUpdate`: Trade update received

**Follower Client Events:**
- `connect`: Connected to Deriv
- `disconnect`: Disconnected from Deriv
- `error`: Error occurred

---

## Example Workflows

### Complete Master Setup
```bash
# 1. Register master
curl -X POST http://localhost:3000/api/master/register \
  -H "Content-Type: application/json" \
  -d '{"token": "dxxx_token"}'

# Response: MASTER_abc123xyz, CH_xyz789abc

# 2. Check status
curl http://localhost:3000/api/master/MASTER_abc123xyz

# 3. Get trades
curl http://localhost:3000/api/master/MASTER_abc123xyz/trades
```

### Complete Follower Setup
```bash
# 1. Register follower
curl -X POST http://localhost:3000/api/follower/register \
  -H "Content-Type: application/json" \
  -d '{
    "token": "dxxx_follower_token",
    "channelId": "CH_xyz789abc",
    "masterId": "MASTER_abc123xyz"
  }'

# Response: FOLLOWER_def456ghi

# 2. Check status (poll every 2 seconds)
curl http://localhost:3000/api/follower/FOLLOWER_def456ghi
```

---

## Implementation Examples

### Python Client
```python
import requests
import time

BASE_URL = "http://localhost:3000"

# Register master
response = requests.post(f"{BASE_URL}/api/master/register", json={
    "token": "your_token"
})
master_data = response.json()
master_id = master_data["masterId"]

# Poll status
while True:
    response = requests.get(f"{BASE_URL}/api/master/{master_id}")
    status = response.json()
    print(f"Connected: {status['isConnected']}, Followers: {status['followersCount']}")
    time.sleep(2)
```

### JavaScript Client
```javascript
const BASE_URL = "http://localhost:3000";

async function registerMaster(token) {
  const response = await fetch(`${BASE_URL}/api/master/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token })
  });
  return await response.json();
}

async function getStatus(masterId) {
  const response = await fetch(`${BASE_URL}/api/master/${masterId}`);
  return await response.json();
}
```

---

## Testing

### Using cURL

Test health endpoint:
```bash
curl http://localhost:3000/api/health
```

Test registration:
```bash
curl -X POST http://localhost:3000/api/master/register \
  -H "Content-Type: application/json" \
  -d '{"token": "test_token"}'
```

### Using Postman

1. Import the endpoints
2. Create environment variables for `host`, `masterId`, `followerId`
3. Run collection tests

### Using ThunderClient (VS Code)

Quick REST client built into VS Code for testing endpoints.

---

## Deployment Notes

For production deployment:

1. **Add API Authentication**
   ```javascript
   app.use('/api/', (req, res, next) => {
     if (req.headers['x-api-key'] !== process.env.API_KEY) {
       return res.status(401).json({ error: 'Unauthorized' });
     }
     next();
   });
   ```

2. **Enable HTTPS**
   ```javascript
   const https = require('https');
   const fs = require('fs');
   
   const options = {
     key: fs.readFileSync('./key.pem'),
     cert: fs.readFileSync('./cert.pem')
   };
   
   https.createServer(options, app).listen(443);
   ```

3. **Add CORS**
   ```javascript
   const cors = require('cors');
   app.use(cors({
     origin: ['https://yourdomain.com'],
     credentials: true
   }));
   ```

---

**API Version**: 1.0  
**Last Updated**: November 21, 2025
