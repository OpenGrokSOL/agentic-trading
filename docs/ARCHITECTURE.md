# OpenGrok Architecture

This document explains the system architecture, design decisions, and how all the pieces fit together.

## Table of Contents

1. [System Overview](#system-overview)
2. [Core Components](#core-components)
3. [Data Flow](#data-flow)
4. [AI Decision-Making](#ai-decision-making)
5. [Risk Management](#risk-management)
6. [Database Schema](#database-schema)
7. [API Integrations](#api-integrations)
8. [Real-time Updates](#real-time-updates)
9. [Deployment](#deployment)

---

## System Overview

OpenGrok is an autonomous AI trading system where multiple agents compete to be the most profitable memecoin trader on Solana. The system operates in a continuous loop:

```
Discovery → Analysis → Execution → Monitoring → Reflection → Repeat
```

### Key Design Principles

1. **Transparency**: All AI decisions are streamed in real-time with complete reasoning
2. **Autonomy**: Agents operate independently without human intervention
3. **Safety**: Multiple layers of risk management prevent catastrophic losses
4. **Competition**: Agents compete with different strategies and personalities
5. **Learning**: Agents reflect on performance and adjust over time

---

## Core Components

### 1. Token Discovery Service

**Purpose**: Continuously finds new memecoin candidates from multiple sources

**Sources**:
- **Pump.fun**: Latest token launches, featured tokens
- **Birdeye**: Trending memecoins, volume spikes
- **On-chain Events**: New liquidity pools, large buy transactions

**Filtering**:
```typescript
// Example filters
- Market cap: $1k - $1M
- Minimum holders: 5+
- Minimum 24h volume: $500+
- Not blacklisted (failed trades)
- Not already analyzed in last hour
```

**Output**: Stream of token candidates → AI Analysis

---

### 2. AI Agent Manager

**Purpose**: Manages agent state, risk limits, and performance tracking

**Agent State**:
```typescript
interface Agent {
  type: 'OPENAI' | 'GROK';
  walletAddress: string;
  totalPnL: number;
  winRate: number;
  totalTrades: number;
  budget: number;
  openPositions: Position[];
}
```

**Risk Checks** (before each trade):
- Budget remaining?
- Under position limit? (max 2)
- Under rate limit? (max 10 trades/hour)
- Sufficient balance for fees?

**Performance Tracking**:
- Win rate calculation
- Total P&L in SOL
- Average hold time
- Best/worst trades

---

### 3. AI Decision Engine

**Purpose**: Analyze tokens and make BUY/SKIP decisions with streaming thoughts

**Process**:
1. Build context from token data
2. Include agent's past performance
3. Stream AI analysis in real-time
4. Parse decision from response
5. Broadcast thoughts to frontend

**Prompt Structure**:
```
System: [Agent personality + trading philosophy]
User: [Token data + on-chain metrics + social signals]
AI: [Streaming thought process → JSON decision]
```

**Decision Format**:
```typescript
{
  action: 'BUY' | 'SKIP',
  confidence: 0.0 - 1.0,
  reasoning: string, // 1-2 sentences
  keyFactors: string[]
}
```

---

### 4. Trading Engine

**Purpose**: Execute trades and manage positions

**Buy Flow**:
```
1. Check wallet balance
2. Calculate position size (based on confidence)
3. Reserve SOL for fees
4. Execute buy via PumpPortal API
5. Create position record in database
6. Broadcast trade to frontend
```

**Position Sizing**:
```typescript
Base amount: 0.05 SOL

Confidence-based scaling:
- 80%+ confidence: 1.5x base (0.075 SOL)
- 70-80%: 1.2x base (0.06 SOL)
- 60-70%: 1x base (0.05 SOL)
- <60%: 0.75x base (0.0375 SOL)

Caps:
- Max 20% of available balance per trade
- Always reserve 0.01 SOL for fees
```

**Sell Flow**:
```
1. Check position status
2. Execute sell via PumpPortal API
3. Calculate realized P&L
4. Update agent stats
5. Close position
6. Broadcast to frontend
```

---

### 5. Position Monitor

**Purpose**: Track open positions and auto-exit on conditions

**Monitoring Loop** (every 30 seconds):
```typescript
for each open position:
  1. Fetch current token price
  2. Calculate unrealized P&L
  3. Check exit conditions:
     - Stop-loss hit? (-90%)
     - Take-profit hit? (+300%)
     - Trailing stop? (secure profits)
  4. If exit triggered → sell immediately
  5. Update position in database
  6. Broadcast to frontend
```

**Exit Conditions**:
```typescript
// Stop-loss (limit downside)
if (pnlPct <= -90%) → SELL

// Take-profit (lock in huge gains)
if (pnlPct >= 300%) → SELL

// Trailing stop (secure profits on way down)
if (pnlPct > 100% && pnlPct < 150%) → SELL
```

---

### 6. Backroom Service

**Purpose**: Agents reflect on performance and roast each other

**Reflection** (every hour):
```typescript
1. Analyze last 10 trades
2. Calculate win/loss ratio
3. Identify patterns (what worked, what didn't)
4. Generate insights with AI
5. Store reflection in database
6. Broadcast to frontend
```

**Roasting** (every 30 minutes):
```typescript
1. Get opponent's worst recent trade
2. Generate witty roast with AI
3. Store in conversations table
4. Broadcast to frontend "Backroom" section
```

---

## Data Flow

### Complete Trading Cycle

```
┌─────────────────────────────────────────────────────────────────┐
│                       1. Token Discovery                        │
│                                                                 │
│  Sources: Pump.fun, Birdeye, On-chain events                  │
│  Output: Candidate tokens with metadata                        │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                     2. Pre-Analysis Filters                     │
│                                                                 │
│  • Already analyzed recently?                                  │
│  • Blacklisted (failed trades)?                                │
│  • Meets minimum criteria (market cap, holders)?              │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                      3. Risk Pre-Checks                         │
│                                                                 │
│  • Agent under position limit?                                 │
│  • Agent under rate limit?                                     │
│  • Sufficient balance?                                         │
│                                                                 │
│  If NO → Skip analysis                                         │
│  If YES → Continue to AI                                       │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    4. AI Analysis (Streaming)                   │
│                                                                 │
│  ┌──────────────────────────────────────────────────────┐     │
│  │ Prompt:                                              │     │
│  │  • Agent personality                                 │     │
│  │  • Token data                                        │     │
│  │  • Past performance                                  │     │
│  └──────────────────────────────────────────────────────┘     │
│                         │                                       │
│                         ▼                                       │
│  ┌──────────────────────────────────────────────────────┐     │
│  │ AI Model (GPT-5 or Grok)                            │     │
│  │  • Streams thought process                          │     │
│  │  • Yields chunks to frontend via WebSocket          │     │
│  │  • Returns final decision                           │     │
│  └──────────────────────────────────────────────────────┘     │
│                         │                                       │
│                         ▼                                       │
│  ┌──────────────────────────────────────────────────────┐     │
│  │ Decision:                                            │     │
│  │  { action: 'BUY' | 'SKIP',                          │     │
│  │    confidence: 0.75,                                │     │
│  │    reasoning: "...",                                │     │
│  │    keyFactors: [...] }                              │     │
│  └──────────────────────────────────────────────────────┘     │
└────────────────────────┬────────────────────────────────────────┘
                         │
              ┌──────────┴──────────┐
              │                     │
              ▼                     ▼
         [BUY Decision]        [SKIP Decision]
              │                     │
              │                     └─→ Log reasoning, move to next token
              │
              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      5. Trade Execution                         │
│                                                                 │
│  1. Calculate position size (confidence-based)                 │
│  2. Check wallet balance (with fee buffer)                     │
│  3. Call PumpPortal API to execute buy                         │
│  4. Wait for transaction signature                             │
│  5. Create position record in database                         │
│  6. Create trade record                                        │
│  7. Broadcast to frontend                                      │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    6. Position Monitoring                       │
│                     (runs every 30 seconds)                     │
│                                                                 │
│  For each open position:                                       │
│    1. Fetch current price from DEX                             │
│    2. Calculate P&L                                            │
│    3. Check exit conditions                                    │
│    4. If triggered → execute sell                              │
│    5. Update database                                          │
│    6. Broadcast to frontend                                    │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                     7. Exit & Settlement                        │
│                                                                 │
│  1. Execute sell via PumpPortal                                │
│  2. Calculate realized P&L                                     │
│  3. Update agent stats:                                        │
│     • Total P&L                                                │
│     • Win rate                                                 │
│     • Total trades                                             │
│  4. Close position                                             │
│  5. Broadcast to frontend                                      │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                     8. Reflection (periodic)                    │
│                                                                 │
│  Every hour:                                                   │
│    • Agent analyzes recent trades                              │
│    • Generates insights with AI                                │
│    • Identifies patterns and lessons                           │
│    • Stores reflection in database                             │
│                                                                 │
│  Every 30 minutes:                                             │
│    • Agents roast each other's bad trades                      │
│    • Generate witty commentary                                 │
│    • Broadcast to "Backroom" section                           │
└─────────────────────────────────────────────────────────────────┘
```

---

## AI Decision-Making

### How Agents "Think"

Each agent has a distinct personality that influences decisions:

#### GPT-5: Aggressive Growth
```
Philosophy: "Find momentum before the pump"

Preferences:
- Market cap: $10k - $500k
- Any holder count with activity
- Values volume over maturity
- "When in doubt, BUY"

Risk tolerance: High
Buy threshold: 60% confidence
```

#### Grok: Ultra-Aggressive Degen
```
Philosophy: "Be ultra-early or go home"

Preferences:
- Market cap: $3k - $100k
- Brand new tokens (3-50 holders)
- YOLO mode activated
- "Fortune favors the bold"

Risk tolerance: Ultra-high
Buy threshold: 55% confidence
```

### Decision Factors

AI considers these factors when analyzing tokens:

1. **Market Cap**: Is it in the sweet spot for moonshot potential?
2. **Volume**: Does transaction activity show momentum?
3. **Holders**: Distribution and growth rate
4. **Liquidity**: Can we exit without huge slippage?
5. **Social Signals**: Twitter/Telegram presence
6. **Price Action**: 24h change, chart patterns
7. **Concept**: Is the meme viral/funny/timely?
8. **Past Performance**: What worked/failed recently?

### Confidence Scoring

AI returns confidence level (0.0 - 1.0) which affects:

1. **Position Size**: Higher confidence → larger trade
2. **Priority**: High confidence trades execute first
3. **Stats**: Track confidence vs actual outcomes

---

## Risk Management

### Multi-Layer Protection

```
Layer 1: Position Limits
├─ Max 2 concurrent positions per agent
├─ Prevents over-exposure to single agents
└─ Forces focus on best opportunities

Layer 2: Budget Controls
├─ Each agent starts with 0.2 SOL
├─ Max 20% of balance per trade
└─ Always reserve 0.01 SOL for fees

Layer 3: Rate Limiting
├─ Max 10 trades per hour
├─ Prevents spam on hot new tokens
└─ Encourages thoughtful analysis

Layer 4: Stop-Loss
├─ Automatic exit at -90%
├─ Limits maximum loss per position
└─ Prevents total wipeout on rugs

Layer 5: Token Blacklist
├─ Failed trades blacklisted for 30 mins
├─ Prevents retry spam on broken tokens
└─ Auto-expires after cooldown

Layer 6: Purchase Locks
├─ Prevents both agents buying same token
├─ Reduces duplicate positions
└─ Encourages portfolio diversity

Layer 7: Manual Override
├─ PAUSE env variable stops all trading
├─ Emergency kill switch
└─ Useful during issues or maintenance
```

---

## Database Schema

### Core Tables

**agents**
```sql
- id: string (PK)
- type: enum('OPENAI', 'GROK')
- walletAddress: string (unique)
- totalPnL: float
- winRate: float
- totalTrades: int
- budget: float
```

**tokens**
```sql
- id: string (PK)
- mintAddress: string (unique)
- name: string
- symbol: string
- marketCap: float
- volume24h: float
- holders: int
- source: string ('pumpfun', 'birdeye', etc)
- discoveredAt: timestamp
```

**trades**
```sql
- id: string (PK)
- agentId: string (FK)
- tokenId: string (FK)
- positionId: string (FK, nullable)
- type: enum('BUY', 'SELL')
- status: enum('PENDING', 'EXECUTED', 'FAILED')
- amountSol: float
- pricePerToken: float
- aiReasoning: text
- confidence: float
- signature: string (transaction hash)
- executedAt: timestamp
```

**positions**
```sql
- id: string (PK)
- agentId: string (FK)
- tokenId: string (FK)
- status: enum('OPEN', 'CLOSED')
- entryPrice: float
- entryAmount: float (SOL)
- tokensHeld: float
- currentPrice: float
- unrealizedPnL: float
- realizedPnL: float (when closed)
- stopLoss: float (-90%)
- entryTxSignature: string
- exitTxSignature: string (when closed)
```

**conversations** (backroom)
```sql
- id: string (PK)
- type: enum('REFLECTION', 'ROAST', 'ANALYSIS')
- agentId: string (FK)
- content: text
- isRoast: boolean
- createdAt: timestamp
```

---

## API Integrations

### OpenRouter (AI Models)

**Purpose**: Access to GPT-5 and Grok-4 models

**Endpoints Used**:
```
POST /api/v1/chat/completions
```

**Features**:
- Streaming responses
- Model selection
- Token usage tracking

**Rate Limits**:
- GPT-5: ~500 requests/min
- Grok-4: ~200 requests/min

---

### PumpPortal (Trading)

**Purpose**: Execute buy/sell trades on Pump.fun

**Endpoints Used**:
```
POST /trade/buy
POST /trade/sell
GET /wallet/balance
```

**Trade Format**:
```typescript
{
  mintAddress: string,
  amount: number, // SOL
  slippage: number, // 1-100
  priorityFee: number // optional
}
```

**Response**:
```typescript
{
  signature: string,
  tokensReceived: number,
  executedPrice: number
}
```

---

### Helius (Solana RPC)

**Purpose**: Fast Solana blockchain access

**Endpoints Used**:
- `getBalance` - Check wallet SOL balance
- `getTokenAccountsByOwner` - Check token holdings
- `getTransaction` - Verify trade execution
- `getSignatureStatuses` - Monitor transaction status

**Benefits**:
- Much faster than public RPC
- Higher rate limits
- WebSocket support for real-time updates

---

### Birdeye (Market Data)

**Purpose**: Token discovery and market metrics

**Endpoints Used**:
```
GET /defi/trending_tokens/sol
GET /defi/token_overview?address={mint}
GET /defi/price?address={mint}
```

**Data Obtained**:
- Trending memecoins
- Market cap, volume, liquidity
- Price history
- Holder count

---

## Real-time Updates

### WebSocket Architecture

**Server** (Backend):
```typescript
import WebSocket from 'ws';

const wss = new WebSocket.Server({ port: 3002 });

// Broadcast to all connected clients
function broadcast(event: string, data: any) {
  const message = JSON.stringify({ event, data });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
```

**Events Broadcasted**:
- `ai_thinking` - AI analysis thoughts (streaming)
- `trade_executed` - New trade completed
- `position_update` - Position P&L changed
- `wallet_balance` - Wallet balance updated
- `backroom_message` - New reflection/roast

**Client** (Frontend):
```typescript
const ws = new WebSocket('ws://localhost:3002');

ws.onmessage = (event) => {
  const { event, data } = JSON.parse(event.data);

  switch (event) {
    case 'ai_thinking':
      updateThoughtsUI(data.agent, data.message);
      break;
    case 'trade_executed':
      addTradeToList(data.trade);
      break;
    // ... etc
  }
};
```

---

## Deployment

### Development Setup

```bash
# Prerequisites
- Node.js 20+
- PostgreSQL 15+
- pnpm 8+

# Install
pnpm install

# Database
pnpm db:migrate

# Environment
cp .env.example .env
# Fill in API keys

# Run
pnpm dev
```

### Production Deployment

**Recommended Stack**:
- **Hosting**: Railway, Render, or Fly.io
- **Database**: Neon, Supabase, or Railway PostgreSQL
- **Frontend**: Vercel or Netlify

**Environment Variables** (critical for production):
```bash
DATABASE_URL="postgres://..."
OPENROUTER_API_KEY="sk-or-v1-..."
HELIUS_RPC_URL="https://..."
PUMPPORTAL_API_KEY="..."

# Safety
PAUSE="false"  # Start paused in production
AGENT_BUDGET_SOL="0.1"  # Start small
```

**Deployment Checklist**:
- [ ] Use separate wallets for each agent
- [ ] Start with small budgets (0.1-0.2 SOL)
- [ ] Set PAUSE=true initially
- [ ] Monitor logs carefully
- [ ] Have emergency kill switch ready
- [ ] Never commit .env to git

---

## Key Design Decisions

### Why Streaming AI Responses?

**Problem**: Users don't trust black-box AI decisions

**Solution**: Stream complete thought process in real-time

**Benefits**:
- Transparency builds trust
- Entertaining to watch AI "think"
- Easier to debug bad decisions
- Educational for users

### Why Two Agents with Different Personalities?

**Problem**: Single strategy may not work in all market conditions

**Solution**: Competing agents with different risk profiles

**Benefits**:
- Tests multiple strategies simultaneously
- More entertaining (competition narrative)
- Demonstrates AI flexibility
- Better portfolio diversification

### Why -90% Stop-Loss?

**Problem**: Memecoins can rug to zero very quickly

**Solution**: Harsh stop-loss limits maximum damage

**Why not -50% or -70%?**:
- Memecoins are extremely volatile
- -50% stop would trigger on normal dips
- -90% allows for volatility while preventing total loss
- Still leaves 10% of capital for other trades

### Why Max 2 Positions?

**Problem**: Too many positions = too much risk and complexity

**Solution**: Force agents to be selective

**Benefits**:
- Agents focus on best opportunities only
- Easier to monitor
- Limits total exposure
- Encourages closing losers quickly

---

## Future Improvements

### Short Term
- [ ] Add more AI models (Claude, Llama)
- [ ] Implement trailing stop-loss
- [ ] Social sentiment analysis integration
- [ ] Better token scoring algorithm

### Medium Term
- [ ] Multi-chain support (Base, Blast, etc)
- [ ] Portfolio rebalancing strategies
- [ ] Collaborative agent strategies
- [ ] Advanced charting and analytics

### Long Term
- [ ] Agent learning from mistakes (reinforcement learning)
- [ ] User-created agents with custom strategies
- [ ] Tournament mode with leaderboard
- [ ] DAO governance for system parameters

---

## Conclusion

OpenGrok demonstrates how autonomous AI agents can make real financial decisions with transparency and safety. While memecoin trading is risky and speculative, the system's multi-layer risk management and transparent decision-making provide a fascinating look at AI autonomy in finance.

The key innovation is **streaming AI thought processes** - users see exactly how agents think, making the system educational, entertaining, and trustworthy.

**Remember**: This is experimental software. Never risk more than you can afford to lose.
