// Deriv API WebSocket client with auto-reconnect logic
const WebSocket = require("ws");
const EventEmitter = require("events");

class DerivWebSocketClient extends EventEmitter {
  constructor(token, options = {}) {
    super();

    this.token = token;
    this.ws = null;
    this.isConnected = false;
    this.messageId = 1;

    // Configuration
    let url = options.url || "wss://ws.derivws.com/websockets/v3";
    
    // Append App ID to URL if provided
    const appId = options.appId || process.env.DERIV_APP_ID;
    if (appId) {
      url = `${url}?app_id=${appId}`;
    }

    this.config = {
      url,
      maxReconnectAttempts: options.maxReconnectAttempts || 10,
      reconnectDelay: options.reconnectDelay || 1000,
      maxReconnectDelay: options.maxReconnectDelay || 30000,
      messageTimeout: options.messageTimeout || 5000,
      ...options,
    };

    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.messageCallbacks = new Map();
    this.subscriptions = new Map();
  }

  // Connect to Deriv WebSocket
  connect() {
    return new Promise((resolve, reject) => {
      try {
        console.log(`[DERIV-WS] Attempting to connect to: ${this.config.url}`);
        this.ws = new WebSocket(this.config.url);

        this.ws.on("open", async () => {
          console.log(`[DERIV-WS] Connected to Deriv, authenticating...`);
          this.isConnected = true;
          this.reconnectAttempts = 0;
          
          try {
            // Authorize immediately after connecting
            const authResponse = await this.authorize();
            console.log(`[DERIV-WS] Authorized successfully`);
            this.emit("connect");
            resolve();
          } catch (authError) {
            console.error(`[DERIV-WS] Authorization failed:`, authError.message);
            reject(authError);
          }
        });

        this.ws.on("message", (data) => {
          this.handleMessage(data);
        });

        this.ws.on("error", (error) => {
          console.error(`[DERIV-WS] WebSocket error:`, error.message);
          this.isConnected = false;
          this.emit("error", error);
          // Don't throw - let the close event handle reconnect
        });

        this.ws.on("close", () => {
          console.log(`[DERIV-WS] WebSocket closed`);
          this.isConnected = false;
          this.emit("disconnect");
          this.attemptReconnect();
        });

        // Add error listener to prevent unhandled rejection
        this.ws.on("unexpected-response", (req, res) => {
          console.error(`[DERIV-WS] Unexpected response:`, res.statusCode);
          console.error(`[DERIV-WS] Response headers:`, res.headers);
          console.error(`[DERIV-WS] This usually means the WebSocket connection was rejected at the HTTP level`);
          this.isConnected = false;
          reject(new Error(`WebSocket upgrade rejected with status ${res.statusCode}`));
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  // Attempt to reconnect
  attemptReconnect() {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error(
        `[DERIV-WS] Max reconnection attempts reached (${this.config.maxReconnectAttempts})`
      );
      this.emit("maxReconnectAttemptsReached");
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.min(
      this.config.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.config.maxReconnectDelay
    );

    console.log(
      `[DERIV-WS] Attempting reconnect (${this.reconnectAttempts}/${this.config.maxReconnectAttempts}) in ${delay}ms`
    );

    this.reconnectTimer = setTimeout(() => {
      this.connect().catch((err) => {
        console.error(`[DERIV-WS] Reconnect failed:`, err.message);
      });
    }, delay);
  }

  // Handle incoming messages
  handleMessage(data) {
    try {
      const message = JSON.parse(data);

      // Check if this is a response to a specific request
      if (message.req_id) {
        const callback = this.messageCallbacks.get(message.req_id);
        if (callback) {
          this.messageCallbacks.delete(message.req_id);
          callback(message);
        }
      }

      // Handle subscription updates
      if (message.msg_type === "proposal" || message.msg_type === "proposal_opencontract") {
        this.emit("tradeUpdate", message);
      }

      // Emit all messages for debugging
      this.emit("message", message);
    } catch (error) {
      console.error(`[DERIV-WS] Failed to parse message:`, error.message);
    }
  }

  // Send a request and wait for response
  send(request) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected) {
        reject(new Error("WebSocket not connected"));
        return;
      }

      const messageId = this.messageId++;
      request.req_id = messageId;

      const timeout = setTimeout(() => {
        this.messageCallbacks.delete(messageId);
        reject(new Error(`Message timeout for request: ${JSON.stringify(request)}`));
      }, this.config.messageTimeout);

      this.messageCallbacks.set(messageId, (response) => {
        clearTimeout(timeout);
        if (response.error) {
          reject(new Error(response.error.message));
        } else {
          resolve(response);
        }
      });

      try {
        this.ws.send(JSON.stringify(request));
      } catch (error) {
        this.messageCallbacks.delete(messageId);
        clearTimeout(timeout);
        reject(error);
      }
    });
  }

  // Authorize with token
  authorize() {
    return this.send({
      authorize: this.token,
    });
  }

  // Get account info
  getAccountInfo() {
    return this.send({
      get_account_status: 1,
    });
  }

  // Get active symbols
  getSymbols() {
    return this.send({
      active_symbols: "brief",
    });
  }

  // Buy a contract
  buyContract(contractData) {
    return this.send({
      buy: 1,
      price: contractData.price || 100,
      parameters: {
        symbol: contractData.symbol,
        amount: contractData.amount,
        duration: contractData.duration,
        duration_unit: contractData.durationUnit || "t",
        contract_type: contractData.contractType,
        currency: contractData.currency || "USD",
        basis: "stake",
      },
    });
  }

  // Subscribe to trades
  subscribeTrades(callback) {
    this.on("tradeUpdate", callback);
  }

  // Close WebSocket connection
  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.ws) {
      this.ws.close();
    }
    this.isConnected = false;
  }

  // Get connection status
  getStatus() {
    return {
      isConnected: this.isConnected,
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.config.maxReconnectAttempts,
    };
  }
}

module.exports = DerivWebSocketClient;
