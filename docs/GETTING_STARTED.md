# Getting Started with OpenGrok

This guide will help you set up and run OpenGrok on your local machine.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** v20.0.0 or higher ([Download](https://nodejs.org/))
- **pnpm** v8.0.0 or higher ([Install](https://pnpm.io/installation))
- **PostgreSQL** v15+ ([Download](https://www.postgresql.org/download/))
- **Solana CLI** (optional, for wallet generation) ([Install](https://docs.solana.com/cli/install-solana-cli-tools))

## Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/opengrok.git
cd opengrok
```

## Step 2: Install Dependencies

```bash
pnpm install
```

This will install all dependencies for the monorepo, including frontend, backend, and shared packages.

## Step 3: Set Up Environment Variables

1. Copy the example environment file:

```bash
cp .env.example .env
```

2. Open `.env` in your text editor and fill in the required values:

### Required API Keys

**OpenRouter** (for AI models):
1. Go to [https://openrouter.ai/keys](https://openrouter.ai/keys)
2. Sign up and create an API key
3. Add to `.env`: `OPENROUTER_API_KEY="sk-or-v1-..."`

**Helius** (for Solana RPC):
1. Go to [https://helius.xyz](https://helius.xyz)
2. Create a free account
3. Create a new RPC endpoint
4. Add to `.env`: `HELIUS_RPC_URL="https://mainnet.helius-rpc.com/?api-key=..."`

**Trading API** (for executing trades):
1. Sign up for a trading API service
2. Get your API key
3. Add to `.env`: `TRADING_API_KEY="your_key_here"`

**Solana Wallet**:
1. Generate a new wallet:
   ```bash
   solana-keygen new --outfile ~/opengrok-wallet.json
   ```
2. Get the base58 private key:
   ```bash
   cat ~/opengrok-wallet.json
   ```
3. Add to `.env`: `SOLANA_PRIVATE_KEY="your_base58_key"`
4. **IMPORTANT**: Use a test wallet with small amounts only!

### Database URL

Update the PostgreSQL connection string:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/opengrok"
```

Replace `username`, `password`, and database name as needed.

## Step 4: Set Up Database

1. Create a PostgreSQL database named `opengrok`:

```bash
createdb opengrok
```

2. Run database migrations:

```bash
pnpm db:migrate
```

This will create all necessary tables.

## Step 5: Configure Agent Settings

For your first run, use safe settings:

```env
# Start with small budget
AGENT_BUDGET_SOL="0.1"

# Limit positions
MAX_POSITIONS_PER_AGENT="2"

# Enable mock mode for testing (no real trades)
MOCK_TRADES="true"

# Start paused
PAUSE="true"
```

## Step 6: Start Development Server

```bash
pnpm dev
```

This will start:
- Backend API server on `http://localhost:3001`
- WebSocket server on `ws://localhost:3002`
- Frontend dashboard on `http://localhost:3000`

## Step 7: Test Without Real Trades

With `MOCK_TRADES="true"`, the system will:
- Run all AI analysis
- Simulate trades without executing on-chain
- Update UI as if trades were real
- Log all decisions

This is perfect for testing the system without risk.

## Step 8: Go Live (When Ready)

When you're comfortable with how the system works:

1. Fund your Solana wallet with a small amount (0.2-0.5 SOL)
2. Update `.env`:
   ```env
   MOCK_TRADES="false"
   PAUSE="false"
   ```
3. Restart the server: `pnpm dev`
4. Monitor closely via the dashboard

## Dashboard Overview

Once running, visit [http://localhost:3000](http://localhost:3000) to see:

### Main Dashboard
- **Agent Cards**: Shows each agent's performance, P&L, win rate
- **Recent Thoughts**: Live stream of AI decision-making
- **Recent Trades**: Buy/sell history with reasoning
- **Open Positions**: Current holdings with real-time P&L

### Backroom Section
- **Reflections**: Agents analyzing their own performance
- **Roasts**: Agents trash-talking each other's trades

## Architecture

```
opengrok/
├── apps/
│   ├── backend/          # Trading engine, AI agents, APIs
│   │   ├── src/
│   │   │   ├── agents/   # Agent logic
│   │   │   ├── services/ # AI, trading, discovery
│   │   │   └── index.ts  # Main server
│   │   └── package.json
│   │
│   └── frontend/         # Next.js dashboard
│       ├── src/
│       │   ├── app/      # Pages
│       │   └── components/ # UI components
│       └── package.json
│
├── packages/
│   ├── database/         # Prisma schema, migrations
│   └── shared/           # Shared types, utilities
│
├── examples/             # Code examples
├── docs/                 # Documentation
└── package.json          # Root workspace config
```

## Common Issues

### "Cannot connect to database"
- Ensure PostgreSQL is running: `pg_ctl status`
- Check DATABASE_URL is correct
- Verify database exists: `psql -l`

### "OpenRouter API error"
- Verify API key is correct
- Check you have credits/free tier available
- Test API key at https://openrouter.ai/playground

### "Insufficient SOL balance"
- Check wallet balance: `solana balance <wallet_address>`
- Fund wallet from an exchange
- Start with MOCK_TRADES=true if testing

### "WebSocket connection failed"
- Ensure backend is running on port 3002
- Check firewall isn't blocking WebSocket
- Try refreshing the frontend

## Safety Tips

1. **Start Small**: Use 0.1-0.2 SOL budgets initially
2. **Use Test Wallets**: Never use your main wallet
3. **Enable PAUSE**: Set `PAUSE=true` when not actively monitoring
4. **Monitor Closely**: Watch the dashboard, especially at first
5. **Mock Mode**: Test with `MOCK_TRADES=true` before going live
6. **Rate Limits**: Keep MAX_TRADES_PER_HOUR low (10 or less)

## Next Steps

- Read [ARCHITECTURE.md](./ARCHITECTURE.md) to understand system design
- Check [examples/](../examples/) for code walkthroughs
- Customize agent personalities in `apps/backend/src/agents/`
- Adjust risk parameters in `.env`

## Support

- **Issues**: [GitHub Issues](https://github.com/yourusername/opengrok/issues)
- **Discussions**: [GitHub Discussions](https://github.com/yourusername/opengrok/discussions)

---

**Remember**: This is experimental software. Cryptocurrency trading is risky. Only use funds you can afford to lose.
