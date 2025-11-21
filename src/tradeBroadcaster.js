// Trade broadcast manager for coordinating master and follower trades
const DerivWebSocketClient = require("./derivClient");

class TradeBroadcaster {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.masterClients = new Map(); // masterId -> DerivWebSocketClient
    this.followerClients = new Map(); // followerId -> DerivWebSocketClient
    this.masterContractIds = new Map(); // masterId -> Set of known contract IDs (for tracking new trades)
    this.tradeQueue = [];
    this.processingTrade = false;
  }

  // Initialize master trader
  async initializeMaster(masterId, token) {
    try {
      const client = new DerivWebSocketClient(token);

      // Add error listener BEFORE connecting
      client.on("error", (error) => {
        this.sessionManager.updateMasterError(masterId, error.message);
        console.log(`[BROADCASTER] Master ${masterId} error: ${error.message}`);
      });

      client.on("disconnect", () => {
        this.handleMasterDisconnect(masterId);
      });

      await client.connect();

      // Authorize
      const authResponse = await client.authorize();
      console.log(`[BROADCASTER] Master ${masterId} authorized`);

      // Store client
      this.masterClients.set(masterId, client);
      this.sessionManager.setMasterWebSocket(masterId, client);

      // Subscribe to open contracts to keep connection alive and receive trade updates
      try {
        await client.send({
          proposal_open_contract: 1,
          subscribe: 1,
        });
        console.log(`[BROADCASTER] Master ${masterId} subscribed to open contracts`);
      } catch (err) {
        console.log(`[BROADCASTER] Subscription request sent (may not have immediate response)`);
      }

      // Store client
      this.masterClients.set(masterId, client);
      this.masterContractIds.set(masterId, new Set());

      // Set up trade listener for all messages
      client.on("message", (message) => {
        this.handleMasterMessage(masterId, message);
      });

      // Start periodic polling for new trades (every 3 seconds)
      const pollInterval = setInterval(async () => {
        if (!this.masterClients.has(masterId)) {
          clearInterval(pollInterval);
          return;
        }
        try {
          const response = await client.send({
            portfolio: 1,
          });
          
          if (response.portfolio && response.portfolio.contracts) {
            const knownIds = this.masterContractIds.get(masterId) || new Set();
            
            response.portfolio.contracts.forEach((contract) => {
              if (!knownIds.has(contract.contract_id)) {
                // New trade detected!
                console.log(`[BROADCASTER] New trade detected for ${masterId}:`, contract);
                knownIds.add(contract.contract_id);
                
                // Record and broadcast the trade
                const tradeData = {
                  contractId: contract.contract_id,
                  symbol: contract.symbol,
                  contractType: contract.contract_type,
                  amount: contract.stake,
                  duration: contract.duration,
                  durationUnit: contract.duration_unit,
                  entrySpot: contract.entry_spot,
                  entryTime: contract.entry_time,
                  payout: contract.payout,
                  premium: contract.premium,
                };
                
                this.sessionManager.recordMasterTrade(masterId, tradeData);
                this.broadcastTradeToFollowers(masterId, tradeData);
              }
            });
          }
        } catch (err) {
          // Ignore polling errors
        }
      }, 3000);

      return {
        success: true,
        masterId,
        message: "Master connected successfully",
      };
    } catch (error) {
      this.sessionManager.updateMasterError(masterId, error.message);
      console.error(`[BROADCASTER] Failed to initialize master:`, error.message);
      // Don't throw - return error response to client instead
      return {
        success: false,
        masterId,
        error: error.message,
        message: "Failed to connect to Deriv API - check your token",
      };
    }
  }

  // Initialize follower trader
  async initializeFollower(followerId, token) {
    try {
      const client = new DerivWebSocketClient(token);

      // Add error listener BEFORE connecting
      client.on("error", (error) => {
        this.sessionManager.updateFollowerError(followerId, error.message);
        console.log(`[BROADCASTER] Follower ${followerId} error: ${error.message}`);
      });

      client.on("disconnect", () => {
        this.handleFollowerDisconnect(followerId);
      });

      await client.connect();

      // Authorize
      const authResponse = await client.authorize();
      console.log(`[BROADCASTER] Follower ${followerId} authorized`);

      // Subscribe to open contracts to keep connection alive
      try {
        await client.send({
          proposal_open_contract: 1,
          subscribe: 1,
        });
        console.log(`[BROADCASTER] Follower ${followerId} subscribed to open contracts`);
      } catch (err) {
        console.log(`[BROADCASTER] Subscription request sent (may not have immediate response)`);
      }

      // Store client
      this.followerClients.set(followerId, client);
      this.sessionManager.setFollowerWebSocket(followerId, client);

      return {
        success: true,
        followerId,
        message: "Follower connected successfully",
      };
    } catch (error) {
      this.sessionManager.updateFollowerError(followerId, error.message);
      console.error(`[BROADCASTER] Failed to initialize follower:`, error.message);
      // Don't throw - return error response to client instead
      return {
        success: false,
        followerId,
        error: error.message,
        message: "Failed to connect to Deriv API - check your token",
      };
    }
  }

  // Handle messages from master
  handleMasterMessage(masterId, message) {
    // Log all messages for debugging
    if (message.echo_req) {
      console.log(`[BROADCASTER] Master ${masterId} sent request:`, message.echo_req);
    }

    // Listen for completed trades (buy responses)
    if (message.buy) {
      console.log(`[BROADCASTER] Detected BUY trade:`, message.buy);
      const tradeData = {
        contractId: message.buy.contract_id,
        symbol: message.buy.symbol,
        contractType: message.buy.contract_type,
        amount: message.buy.stake,
        duration: message.buy.duration,
        durationUnit: message.buy.duration_unit,
        entrySpot: message.buy.entry_spot,
        entryTime: message.buy.entry_time,
        payout: message.buy.payout,
        premium: message.buy.premium,
      };

      // Record the trade
      this.sessionManager.recordMasterTrade(masterId, tradeData);

      // Broadcast to followers
      this.broadcastTradeToFollowers(masterId, tradeData);
    }

    // Also listen for trade updates (open contracts)
    if (message.proposal_opencontract) {
      console.log(`[BROADCASTER] Detected proposal_opencontract:`, message.proposal_opencontract);
    }

    // Listen for proposal responses
    if (message.proposal) {
      console.log(`[BROADCASTER] Detected proposal:`, message.proposal);
    }
  }

  // Broadcast trade to all followers
  async broadcastTradeToFollowers(masterId, tradeData) {
    const masterSession = this.sessionManager.getMasterSession(masterId);
    if (!masterSession) {
      console.error(`[BROADCASTER] Master session not found: ${masterId}`);
      return;
    }

    const followers = this.sessionManager.getFollowersForChannel(masterSession.channelId);

    console.log(
      `[BROADCASTER] Broadcasting trade to ${followers.length} followers`,
      tradeData
    );

    for (const followerSession of followers) {
      if (followerSession && followerSession.isConnected) {
        try {
          const followerClient = this.followerClients.get(followerSession.masterId || followerSession.followerId.replace("FOLLOWER_", ""));
          // Extract follower ID properly
          const followerId = Array.from(this.followerClients.keys()).find(
            (key) => this.followerClients.get(key) === followerClient
          );

          if (followerClient && followerClient.isConnected) {
            await this.executeTrade(followerId, tradeData);
          }
        } catch (error) {
          console.error(
            `[BROADCASTER] Failed to execute trade for follower:`,
            error.message
          );
        }
      }
    }
  }

  // Execute trade for a follower
  async executeTrade(followerId, tradeData) {
    const client = this.followerClients.get(followerId);
    if (!client || !client.isConnected) {
      throw new Error(`Follower client not available: ${followerId}`);
    }

    try {
      const contractData = {
        symbol: tradeData.symbol,
        amount: tradeData.amount,
        duration: tradeData.duration,
        durationUnit: tradeData.durationUnit,
        contractType: tradeData.contractType,
        currency: "USD",
        price: 100,
      };

      const response = await client.buyContract(contractData);

      const executionData = {
        symbol: tradeData.symbol,
        contractType: tradeData.contractType,
        amount: tradeData.amount,
        duration: tradeData.duration,
        status: "executed",
        timestamp: Date.now(),
      };

      this.sessionManager.recordFollowerExecution(followerId, executionData);

      console.log(
        `[BROADCASTER] Trade executed for follower ${followerId}:`,
        executionData
      );

      return {
        success: true,
        followerId,
        contractId: response.buy?.contract_id,
        executionData,
      };
    } catch (error) {
      console.error(
        `[BROADCASTER] Failed to execute trade for follower ${followerId}:`,
        error.message
      );

      const failureData = {
        symbol: tradeData.symbol,
        contractType: tradeData.contractType,
        amount: tradeData.amount,
        duration: tradeData.duration,
        status: "failed",
        error: error.message,
        timestamp: Date.now(),
      };

      this.sessionManager.recordFollowerExecution(followerId, failureData);

      throw error;
    }
  }

  // Handle master disconnect
  handleMasterDisconnect(masterId) {
    console.log(`[BROADCASTER] Master ${masterId} disconnected`);
    const client = this.masterClients.get(masterId);
    if (client) {
      client.disconnect();
      this.masterClients.delete(masterId);
    }
    this.masterContractIds.delete(masterId); // Clear tracked contracts
    this.sessionManager.removeMaster(masterId);
  }

  // Handle follower disconnect
  handleFollowerDisconnect(followerId) {
    console.log(`[BROADCASTER] Follower ${followerId} disconnected`);
    const client = this.followerClients.get(followerId);
    if (client) {
      client.disconnect();
      this.followerClients.delete(followerId);
    }
    this.sessionManager.removeFollower(followerId);
  }

  // Get broadcaster status
  getStatus() {
    return {
      activeMasters: this.masterClients.size,
      activeFollowers: this.followerClients.size,
      mastersStatus: Array.from(this.masterClients.entries()).map(
        ([masterId, client]) => ({
          masterId,
          isConnected: client.isConnected,
          reconnectAttempts: client.reconnectAttempts,
        })
      ),
      followersStatus: Array.from(this.followerClients.entries()).map(
        ([followerId, client]) => ({
          followerId,
          isConnected: client.isConnected,
          reconnectAttempts: client.reconnectAttempts,
        })
      ),
    };
  }

  // Clean up all connections
  cleanup() {
    console.log("[BROADCASTER] Cleaning up all connections");

    for (const client of this.masterClients.values()) {
      try {
        client.disconnect();
      } catch (e) {
        // ignore
      }
    }
    this.masterClients.clear();

    for (const client of this.followerClients.values()) {
      try {
        client.disconnect();
      } catch (e) {
        // ignore
      }
    }
    this.followerClients.clear();
  }
}

module.exports = TradeBroadcaster;
