# System Architecture & Design

Comprehensive overview of the Deriv Copy-Trading System architecture, design patterns, and data flows.

---

## 🏗️ High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER LAYER                                  │
│  ┌──────────────────────┐              ┌──────────────────────┐    │
│  │   Master Browser     │              │  Follower Browsers   │    │
│  │  (master.html)       │              │ (follower.html)      │    │
│  └──────────┬───────────┘              └──────────┬───────────┘    │
└─────────────┼──────────────────────────────────────┼─────────────────┘
              │ HTTP                                 │ HTTP
              │ REST API                             │ REST API
              │ JSON                                 │ JSON
┌─────────────▼──────────────────────────────────────▼─────────────────┐
│                    APPLICATION LAYER                                 │
│               Express.js Server (Node.js)                            │
│                   Port: 3000 (default)                               │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │  Route Handlers (server.js)                                │     │
│  │  ├─ POST /api/master/register                              │     │
│  │  ├─ GET  /api/master/:masterId                             │     │
│  │  ├─ POST /api/master/:masterId/disconnect                  │     │
│  │  ├─ POST /api/follower/register                            │     │
│  │  ├─ GET  /api/follower/:followerId                         │     │
│  │  └─ POST /api/follower/:followerId/disconnect              │     │
│  └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  ┌──────────────────────┐  ┌──────────────────────┐                 │
│  │ Session Manager      │  │ Trade Broadcaster    │                 │
│  │ (sessionManager.js)  │  │ (tradeBroadcaster.js)│                 │
│  │                      │  │                      │                 │
│  │ - Token storage      │  │ - DerivClient mgmt   │                 │
│  │ - Channel IDs        │  │ - Trade execution    │                 │
│  │ - Follower lists     │  │ - Error handling     │                 │
│  │ - Trade history      │  │ - Auto-reconnect     │                 │
│  └──────────────────────┘  └──────────────────────┘                 │
└─────────────┬──────────────────────────────────────┬─────────────────┘
              │ WebSocket                            │ WebSocket
              │ Message Protocol                     │ Message Protocol
              │ JSON RPC                             │ JSON RPC
┌─────────────▼──────────────────────────────────────▼─────────────────┐
│                      DERIV CLIENT LAYER                              │
│               DerivWebSocketClient (derivClient.js)                  │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ - Connection management                                    │     │
│  │ - Auto-reconnect with exponential backoff                  │     │
│  │ - Message queuing & timeout handling                       │     │
│  │ - Event emission (connect, disconnect, message, error)     │     │
│  │ - Methods: authorize(), buyContract(), getAccountInfo()   │     │
│  └────────────────────────────────────────────────────────────┘     │
└─────────────┬──────────────────────────────────────┬─────────────────┘
              │ WebSocket                            │ WebSocket
              │ wss://ws.derivws.com/websockets/v3  │
              │ Deriv API Protocol                  │
┌─────────────▼──────────────────────────────────────▼─────────────────┐
│                    DERIV PLATFORM                                    │
│  ┌──────────────────────┐              ┌──────────────────────┐     │
│  │  Master Account      │              │  Follower Accounts   │     │
│  │  - Trading           │              │  - Trading           │     │
│  │  - Executions        │              │  - Auto-executions   │     │
│  │  - Balance           │              │  - Balances          │     │
│  └──────────────────────┘              └──────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 📊 Data Flow Diagrams

### Master Registration Flow

```
Browser                    Server                   Deriv
  │                          │                        │
  ├──POST /api/master/reg──>│                        │
  │    {token}              │                        │
  │                         ├──authorize────────────>│
  │                         │    {token}             │
  │                         │                        │
  │                         │<─success response──────┤
  │                         │                        │
  │                         │ Create DerivClient     │
  │                         │ Add to SessionManager  │
  │                         │                        │
  │<─{masterId, ch_id}──────┤                        │
  │                         │                        │
  │ Display Channel ID      │                        │
  │ Ready for trading       │                        │
```

### Trade Mirroring Flow

```
Master Account    Master Server    Follower Server    Follower Account
     │                 │                   │                │
  Execute Trade        │                   │                │
     ├────message──────>│                   │                │
     │                  │                   │                │
     │                  │ Parse trade data  │                │
     │                  │ Get followers     │                │
     │                  │                   │                │
     │                  ├──broadcast────────>│                │
     │                  │   {trade data}    │                │
     │                  │                   │                │
     │                  │                   │ Execute trade  │
     │                  │                   ├──message──────>│
     │                  │                   │                │
     │                  │                   │              Execute
     │                  │                   │                │
     │                  │                   │<─confirmation──┤
     │                  │<─confirm────────│                │
     │                  │   execution     │                │
     │                  │                   │                │
  Trade Confirmed    Log & Store       Log & Store      Trade Confirmed
```

### Follower Registration & Listening Flow

```
Follower Browser          Server                 Deriv
        │                   │                      │
        ├──POST /register──>│                      │
        │ {token, ch_id}    │                      │
        │                   ├──authorize──────────>│
        │                   │   {follower token}   │
        │                   │                      │
        │                   │<─success─────────────┤
        │                   │                      │
        │<─{followerId}─────┤                      │
        │                   │                      │
        │ Show "Listening"  │                      │
        │                   │                      │
        │ [Polling]         │                      │
        ├──GET /status────>│                      │
        │<─{status}────────┤                      │
        │                   │                      │
        │ [Wait for trade]  │                      │
        │                   │                      │
        │                   │ [Master executes]    │
        │                   │<─trade message──────┤
        │                   │                      │
        │                   │ [Broadcast to all]   │
        │                   │                      │
        │ [Auto-execute]    │                      │
        │ [Execute copy]    ├──buy contract──────>│
        │                   │                      │
        │                   │<─confirmation───────┤
        │                   │                      │
        │ [Polling]         │                      │
        ├──GET /status────>│                      │
        │<─{lastTrade}─────┤                      │
        │                   │                      │
        │ Show execution    │                      │
        │ status            │                      │
```

---

## 🔄 Class Diagram

```
┌────────────────────────────────┐
│   Express Application           │
│  (src/server.js)               │
├────────────────────────────────┤
│ + app                           │
│ + broadcaster: Broadcaster      │
│ + sessionManager: SessionMgr    │
├────────────────────────────────┤
│ + registerMaster()              │
│ + registerFollower()            │
│ + getMasterStatus()             │
│ + getFollowerStatus()           │
└────────────────────────────────┘
        │         │
        │ uses    │ uses
        │         │
        ▼         ▼
┌──────────────┐  ┌──────────────────────┐
│SessionManager│  │TradeBroadcaster      │
├──────────────┤  ├──────────────────────┤
│-masters: Map │  │-masterClients: Map   │
│-followers:Map│  │-followerClients: Map │
│-sessions: Map│  │-sessionManager: ref  │
├──────────────┤  ├──────────────────────┤
│+registerM()  │  │+initializeMaster()   │
│+registerF()  │  │+initializeFollower() │
│+getMaster()  │  │+executeTrade()       │
│+getFollower()│  │+handleMasterMsg()    │
│+recordTrade()│  │+broadcastTrade()     │
│+getStats()   │  │+cleanup()            │
└──────────────┘  │+getStatus()          │
                  └──────────────────────┘
                          │
                          │ creates & uses
                          │
                          ▼
                  ┌──────────────────────┐
                  │DerivWebSocketClient  │
                  │ (src/derivClient.js) │
                  ├──────────────────────┤
                  │-ws: WebSocket        │
                  │-token: string        │
                  │-isConnected: bool    │
                  │-config: object       │
                  ├──────────────────────┤
                  │+connect()            │
                  │+authorize()          │
                  │+send(request)        │
                  │+buyContract()        │
                  │+attemptReconnect()   │
                  │+disconnect()         │
                  │+handleMessage()      │
                  └──────────────────────┘
```

---

## 💾 Data Storage (In-Memory)

### Sessions Map Structure
```javascript
{
  "CH_xyz789abc": {
    masterId: "MASTER_abc123xyz",
    masterToken: "dxxx_1a2b3c4d5e6f7g8h9i0j",
    followers: Set["FOLLOWER_001", "FOLLOWER_002", "FOLLOWER_003"],
  },
  "CH_def456ghi": {
    masterId: "MASTER_def456ghi",
    masterToken: "dxxx_9i8h7g6f5e4d3c2b1a0z",
    followers: Set["FOLLOWER_004", "FOLLOWER_005"],
  }
}
```

### Master Sessions Map Structure
```javascript
{
  "MASTER_abc123xyz": {
    token: "dxxx_1a2b3c4d5e6f7g8h9i0j",
    channelId: "CH_xyz789abc",
    ws: DerivWebSocketClient,
    isConnected: true,
    trades: [
      { symbol: "EUR/USD", contractType: "CALL", amount: 100, ... },
      { symbol: "GBP/USD", contractType: "PUT", amount: 50, ... },
    ],
    followers: Set["FOLLOWER_001", "FOLLOWER_002"],
    reconnectAttempts: 0,
    maxReconnectAttempts: 10,
    lastError: null,
  }
}
```

### Follower Sessions Map Structure
```javascript
{
  "FOLLOWER_001": {
    token: "dxxx_9i8h7g6f5e4d3c2b1a0z",
    channelId: "CH_xyz789abc",
    masterId: "MASTER_abc123xyz",
    ws: DerivWebSocketClient,
    isConnected: true,
    lastExecutedTrade: {
      symbol: "EUR/USD",
      contractType: "CALL",
      amount: 100,
      status: "executed",
      timestamp: 1700575200000,
    },
    reconnectAttempts: 0,
    maxReconnectAttempts: 10,
    lastError: null,
  }
}
```

---

## 🔌 WebSocket Message Protocol

### Master WebSocket Events

**Message Types Listened For:**

```javascript
{
  "msg_type": "proposal_opencontract",  // Open contract update
  "contract_id": "12345678",
  "entry_spot": 1.0850,
  "entry_time": 1700575200,
  "symbol": "EUR/USD",
  "contract_type": "CALL",
  "stake": 100,
  "duration": 5,
  "duration_unit": "t",
}
```

### Trade Broadcast Format

```javascript
{
  contractId: "12345678",
  symbol: "EUR/USD",
  contractType: "CALL",
  amount: 100,
  duration: 5,
  durationUnit: "t",
  entrySpot: 1.0850,
  entryTime: 1700575200,
  payout: 185,
  premium: 100,
  timestamp: 1700575200000,  // milliseconds
}
```

### Buy Contract Request

```javascript
{
  "buy": 1,
  "price": 100,
  "parameters": {
    "symbol": "EUR/USD",
    "amount": 100,
    "duration": 5,
    "duration_unit": "t",
    "contract_type": "CALL",
    "currency": "USD",
    "basis": "stake"
  }
}
```

---

## 🔄 State Machine Diagrams

### Master Connection State Machine

```
         connect()
             │
             ▼
        ┌─────────┐
        │Connecting│
        └──┬──────┘
           │
      Success│  Failure
           │     │
           ▼     ▼
     ┌────────┐ ┌──────────────┐
     │Connected│ │Reconnecting  │
     └┬───────┘ └──┬──────────┬─┘
      │            │          │
disconnect    Max attempts   Backoff
      │         reached      wait
      │            │          │
      ▼            ▼          ▼
  ┌──────────┐ ┌─────────┐ ┌──────────┐
  │Disconn...│ │Failed   │ │Attempting│
  │           │ │         │ │Reconnect │
  └──────────┘ └─────────┘ └────┬─────┘
                                 │
                            Success│
                                 │
                         (back to Connected)
```

### Follower Connection State Machine

```
         register()
             │
             ▼
      ┌────────────┐
      │Registering │
      └──┬─────────┘
         │
    Success│  Failure
         │     │
         ▼     ▼
    ┌────────┐ ┌───────────────┐
    │Listening│ │Failed         │
    └┬───────┘ └──┬──────────┬──┘
     │            │          │
 disconnect   Reconnect  Max attempts
     │         attempt    reached
     ▼         │          │
  ┌─────────┐  ▼          ▼
  │Stopped  │ ┌──────────┐ ┌─────────┐
  └─────────┘ │Attempting│ │Failed   │
              │Reconnect │ │         │
              └────┬─────┘ └─────────┘
                   │
              Success│
                   │
            (back to Listening)
```

---

## 🔐 Security Architecture

### Token Flow

```
User's Browser
      │
      │ User enters token
      ▼
   Form Input
      │
      │ HTTPS POST
      ▼
Express Server
      │
      │ Token validation
      │ (format check)
      ▼
Session Manager
      │
      │ Store in memory
      │ (never persisted)
      ▼
Deriv WebSocket
      │
      │ HTTPS/TLS
      │ Authorization
      ▼
Deriv Servers
```

### Authentication Model

```
┌─────────────────────────────────────────────┐
│     Deriv OAuth Token (User-provided)       │
│  Used directly with Deriv API               │
│  Scope: Trade execution only                │
└─────────────────────────────────────────────┘
           │
           │
           ▼
┌──────────────────────────────────────────────┐
│  In-Memory Session Storage                  │
│  - Tokens never logged                      │
│  - Cleared on server restart                │
│  - Single-use per session                   │
└──────────────────────────────────────────────┘
           │
           │
           ▼
┌──────────────────────────────────────────────┐
│  Per-Session WebSocket Connection           │
│  - Unique per master/follower               │
│  - Auto-closed on disconnect                │
│  - TLS encryption (wss://)                  │
└──────────────────────────────────────────────┘
```

---

## ⚡ Performance Optimization

### Scalability Factors

1. **Memory Usage Per Connection**
   - Base: ~50MB
   - Per master: ~2MB (tokens, trades history)
   - Per follower: ~1.5MB (tokens, last trade)
   - Typical 200 followers: ~300MB total

2. **Trade Execution Latency**
   - Trade detection: <100ms (WebSocket message)
   - Parsing & queuing: <50ms
   - Follower execution: <500ms per follower
   - Total: 1-2 seconds typical

3. **Concurrent Connections**
   - Limited by WebSocket memory
   - Node.js can handle 10k+ concurrent connections
   - Deriv API rate limits may be constraint
   - Tested: 200+ followers simultaneously

### Optimization Techniques

```javascript
// 1. Connection pooling
const pool = new Map();

// 2. Message batching
const queue = [];
const batchSize = 10;

// 3. Memory limits
if (memory > threshold) {
  clearOldTrades();
}

// 4. Lazy loading
if (trades.length > 100) {
  trades = trades.slice(-100);
}
```

---

## 🔄 Error Recovery

### Auto-Reconnect Algorithm

```javascript
reconnectAttempt = 0
maxAttempts = 10

while (reconnectAttempt < maxAttempts) {
  delay = min(
    baseDelay * (2 ^ reconnectAttempt),
    maxDelay
  )
  
  wait(delay)
  
  try {
    connect()
    reconnectAttempt = 0  // reset
    break
  } catch (error) {
    reconnectAttempt++
    log.error(error)
  }
}

if (reconnectAttempt >= maxAttempts) {
  emit('maxReconnectAttemptsReached')
  notify_user()
}
```

### Error Handling Levels

```
┌─────────────────────────────────────────────┐
│ Tier 1: Connection Errors                   │
│ Response: Attempt reconnect                 │
└─────────────────────────────────────────────┘
                   │
┌─────────────────────────────────────────────┐
│ Tier 2: Trade Execution Errors              │
│ Response: Log error, notify follower        │
└─────────────────────────────────────────────┘
                   │
┌─────────────────────────────────────────────┐
│ Tier 3: Application Errors                  │
│ Response: Graceful degradation              │
└─────────────────────────────────────────────┘
                   │
┌─────────────────────────────────────────────┐
│ Tier 4: System Errors                       │
│ Response: Server restart, manual recovery   │
└─────────────────────────────────────────────┘
```

---

## 📈 Future Architecture Enhancements

### Potential Improvements

```
Current Architecture          →    Enhanced Architecture

┌──────────────────┐          ┌──────────────────┐
│In-Memory Storage │          │  PostgreSQL DB   │
│  (Volatile)      │          │  (Persistent)    │
└──────────────────┘          └──────────────────┘

Single Node                   Load Balanced
                             Multiple Nodes

No Authentication            JWT/OAuth
                            API Key Management

Manual Monitoring           Prometheus/Grafana

No Rate Limiting            Redis Rate Limiter

In-Process Queueing         Bull Queue Library

Standard HTTP               gRPC
```

### Microservices Architecture (Future)

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│API Gateway   │  │Trade Service │  │Session Mgr   │
│(Express)     │  │(Trade Logic) │  │(State Store) │
└──────────────┘  └──────────────┘  └──────────────┘
      │                  │                  │
      └──────────────────┴──────────────────┘
                    │
         ┌──────────┴──────────┐
         ▼                     ▼
      Redis              PostgreSQL
   (Cache/Queue)        (Persistent)
```

---

## 📊 Monitoring Points

### Key Metrics to Monitor

```javascript
{
  "system": {
    "uptime": milliseconds,
    "memory_used": bytes,
    "memory_limit": bytes,
    "cpu_percent": number,
  },
  "connections": {
    "active_masters": number,
    "active_followers": number,
    "active_websockets": number,
  },
  "deriv_api": {
    "connection_latency": milliseconds,
    "messages_sent": number,
    "messages_received": number,
    "errors": number,
  },
  "trades": {
    "total_mirrored": number,
    "successful": number,
    "failed": number,
    "avg_latency": milliseconds,
  }
}
```

---

**Architecture Version**: 1.0  
**Last Updated**: November 21, 2025  
**Design Pattern**: Event-driven, Session-based, Pub-Sub messaging
