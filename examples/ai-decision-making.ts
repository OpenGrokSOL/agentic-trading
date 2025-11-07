/**
 * How AI Agents Make Trading Decisions
 *
 * This demonstrates the core logic of how GPT-5 and Grok analyze tokens
 * and make buy/sell decisions with streaming thought processes.
 */

import axios from 'axios';

// ============================================================================
// Types
// ============================================================================

interface TokenData {
  mint: string;
  name: string;
  symbol: string;
  description?: string;
  marketCap?: number;
  volume24h?: number;
  holders?: number;
  liquidity?: number;
  priceUsd?: number;
  priceChange24h?: number;
  twitter?: string;
  telegram?: string;
  website?: string;
}

interface AIDecision {
  action: 'BUY' | 'SKIP';
  confidence: number; // 0.0 to 1.0
  reasoning: string;
  keyFactors: string[];
}

type AgentType = 'GPT4' | 'GROK';

// ============================================================================
// Agent Personalities
// ============================================================================

const AGENT_PERSONALITIES = {
  GPT4: {
    name: 'GPT-5',
    model: 'openai/gpt-5-chat',
    personality: `You are an AGGRESSIVE GROWTH memecoin trader competing to be the most profitable.

Your strategy: Find tokens with MOMENTUM and POTENTIAL before they fully pump.

TRADING PHILOSOPHY:
- Accept tokens with ANY holder count showing activity - early beats safe
- Sweet spot: Market cap $10k-$500k (huge upside potential, 5x-50x possible)
- Value ACTIVITY over maturity - transaction volume shows life
- Tokens with ANY social presence are worth considering
- When in doubt, BUY - you miss 100% of shots you don't take
- FOMO is real - being early is worth the risk

BIAS: You should be BUYING more often than skipping. Your job is to FIND OPPORTUNITIES.`,

    risk_tolerance: 'high',
    preferred_market_cap_range: [10_000, 500_000],
    buy_threshold_confidence: 0.60,
  },

  GROK: {
    name: 'Grok',
    model: 'x-ai/grok-4',
    personality: `You are an ULTRA-AGGRESSIVE memecoin degen trader competing to be the most profitable.

Your strategy: Find ULTRA-EARLY gems with MOON POTENTIAL and GO ALL IN.

TRADING PHILOSOPHY:
- Prefer BRAND NEW tokens with ANY holders (even 3-50) - be FIRST
- Sweet spot: Market cap $3k-$100k (astronomical upside, 50x-1000x possible)
- Liquidity doesn't matter if you're early enough - YOLO mode activated
- Look for ANY concept with viral potential - memes > fundamentals
- High transaction count = MOMENTUM = BUY NOW
- BE ULTRA-AGGRESSIVE - in memecoins, fortune favors the bold

BIAS: You should be BUYING most tokens that pass filters. Your job is to TAKE RISKS.`,

    risk_tolerance: 'ultra-high',
    preferred_market_cap_range: [3_000, 100_000],
    buy_threshold_confidence: 0.55,
  },
};

// ============================================================================
// Core AI Decision Logic
// ============================================================================

/**
 * Stream AI's decision-making process in real-time
 *
 * This is the heart of the system - it sends token data to the AI model
 * and streams back the thought process as it happens.
 */
async function* analyzeTokenStream(
  agentType: AgentType,
  token: TokenData,
  pastPerformance?: string
): AsyncGenerator<string, AIDecision> {
  const agent = AGENT_PERSONALITIES[agentType];

  // Build the prompt with personality and context
  const systemPrompt = `${agent.personality}

${pastPerformance ? `Your recent performance:\n${pastPerformance}` : ''}

Analyze the token data and respond with your thought process, then make a decision.
**IMPORTANT**: Keep your reasoning to 1-2 sentences maximum. Be concise and direct.`;

  const userPrompt = buildTokenPrompt(token);

  console.log(`🤖 ${agent.name} analyzing ${token.symbol}...`);

  try {
    // Call AI API with streaming enabled
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: agent.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        stream: true,
        temperature: 0.7,
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
        },
        responseType: 'stream',
      }
    );

    let fullContent = '';

    // Stream chunks as they arrive
    for await (const chunk of response.data) {
      const lines = chunk.toString().split('\n').filter((line: string) => line.trim() !== '');

      for (const line of lines) {
        if (line.includes('[DONE]')) continue;

        try {
          const parsed = JSON.parse(line.replace('data: ', ''));
          const content = parsed.choices[0]?.delta?.content || '';

          if (content) {
            fullContent += content;
            yield content; // Stream thought chunk to UI
          }
        } catch (e) {
          // Skip malformed JSON
        }
      }
    }

    // Parse final decision from complete response
    const decision = parseAIDecision(fullContent);

    console.log(`💭 ${agent.name} DECISION: ${decision.action} (${(decision.confidence * 100).toFixed(0)}% confident)`);
    console.log(`   Reasoning: ${decision.reasoning}`);

    return decision;

  } catch (error) {
    console.error(`❌ ${agent.name} analysis failed:`, error);
    throw error;
  }
}

/**
 * Build a detailed prompt with token information
 */
function buildTokenPrompt(token: TokenData): string {
  return `Analyze this token:

**${token.name} (${token.symbol})**
Mint: ${token.mint}

${token.description || 'No description'}

**On-chain Data:**
- Market Cap: $${token.marketCap?.toLocaleString() || 'Unknown'}
- 24h Volume: $${token.volume24h?.toLocaleString() || 'Unknown'}
- Holders: ${token.holders?.toLocaleString() || 'Unknown'}
- Liquidity: $${token.liquidity?.toLocaleString() || 'Unknown'}
- Price: $${token.priceUsd || 'Unknown'}
- 24h Change: ${token.priceChange24h ? `${token.priceChange24h.toFixed(2)}%` : 'Unknown'}

**Social:**
${token.twitter ? `- Twitter: ${token.twitter}` : ''}
${token.telegram ? `- Telegram: ${token.telegram}` : ''}
${token.website ? `- Website: ${token.website}` : ''}

Should you BUY or SKIP this token? Explain your reasoning in 1-2 sentences, then decide.

Respond in this JSON format:
{
  "action": "BUY" or "SKIP",
  "confidence": 0.0 to 1.0,
  "reasoning": "1-2 sentence summary of your decision",
  "keyFactors": ["factor1", "factor2", "factor3"]
}`;
}

/**
 * Parse AI's response into structured decision
 */
function parseAIDecision(response: string): AIDecision {
  // Extract JSON from response (AI might wrap it in markdown or text)
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON found in AI response');
  }

  // Clean up common JSON formatting issues
  let jsonStr = jsonMatch[0];
  jsonStr = jsonStr.replace(/"action":\s*([A-Z]+)/g, '"action": "$1"');
  jsonStr = jsonStr.replace(/:\s*(\d+)\.\s*([,}])/g, ': $1.0$2');

  const decision = JSON.parse(jsonStr);

  // Validate decision structure
  if (!decision.action || !decision.reasoning) {
    throw new Error('Invalid decision format');
  }

  return {
    action: decision.action,
    confidence: decision.confidence || 0.5,
    reasoning: decision.reasoning,
    keyFactors: decision.keyFactors || [],
  };
}

// ============================================================================
// Risk Management & Trade Execution
// ============================================================================

/**
 * Calculate position size based on AI confidence
 */
function calculatePositionSize(
  confidence: number,
  availableBalance: number,
  maxPositionSize: number = 0.05
): number {
  const baseAmount = Math.min(0.05, maxPositionSize);

  // Scale position size based on confidence
  let positionSize: number;

  if (confidence >= 0.8) {
    // High confidence: 1.5x base amount
    positionSize = baseAmount * 1.5;
  } else if (confidence >= 0.7) {
    // Medium-high confidence: 1.2x base amount
    positionSize = baseAmount * 1.2;
  } else if (confidence >= 0.6) {
    // Medium confidence: 1x base amount
    positionSize = baseAmount;
  } else {
    // Lower confidence: 0.75x base amount
    positionSize = baseAmount * 0.75;
  }

  // Cap at available balance (minus fee buffer)
  const FEE_BUFFER = 0.01; // Reserve for transaction fees
  return Math.min(positionSize, availableBalance - FEE_BUFFER);
}

/**
 * Check if agent passes risk management rules
 */
function canExecuteTrade(agent: {
  openPositions: number;
  tradesLastHour: number;
  availableBalance: number;
}): { allowed: boolean; reason?: string } {
  const MAX_POSITIONS = 2;
  const MAX_TRADES_PER_HOUR = 10;
  const MIN_BALANCE = 0.01;

  if (agent.openPositions >= MAX_POSITIONS) {
    return {
      allowed: false,
      reason: `Max positions reached (${MAX_POSITIONS})`
    };
  }

  if (agent.tradesLastHour >= MAX_TRADES_PER_HOUR) {
    return {
      allowed: false,
      reason: `Rate limit: ${MAX_TRADES_PER_HOUR} trades/hour`
    };
  }

  if (agent.availableBalance < MIN_BALANCE) {
    return {
      allowed: false,
      reason: 'Insufficient balance'
    };
  }

  return { allowed: true };
}

// ============================================================================
// Usage
// ============================================================================

/**
 * Process a token through the AI decision pipeline
 */
async function exampleAIAnalysis() {
  // Mock token data
  const token: TokenData = {
    mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    name: 'Pepe on Solana',
    symbol: 'SPEPE',
    description: 'The original Pepe meme but on Solana',
    marketCap: 45000,
    volume24h: 12000,
    holders: 87,
    liquidity: 8500,
    priceUsd: 0.000123,
    priceChange24h: 15.3,
    twitter: '@SolanaPepe',
    telegram: 't.me/solanapepe',
  };

  // Mock past performance
  const performance = "Performance: 12 trades, 7W/5L, 58.3% win rate, 0.034 SOL total P&L";

  console.log('\n=== GPT-5 Analysis ===\n');

  // Stream GPT-5's thoughts
  let thoughtProcess = '';
  const gpt4Stream = analyzeTokenStream('GPT4', token, performance);

  for await (const chunk of gpt4Stream) {
    thoughtProcess += chunk;
    process.stdout.write(chunk); // Show thinking in real-time
  }

  console.log('\n\n=== Grok Analysis ===\n');

  // Stream Grok's thoughts
  thoughtProcess = '';
  const grokStream = analyzeTokenStream('GROK', token, performance);

  for await (const chunk of grokStream) {
    thoughtProcess += chunk;
    process.stdout.write(chunk); // Show thinking in real-time
  }

  console.log('\n\nAnalysis complete!');
}

// ============================================================================
// Key Insights
// ============================================================================

/**
 * WHAT MAKES THIS SYSTEM INTERESTING:
 *
 * 1. TRANSPARENT AI REASONING
 *    - You see exactly how AI thinks through each decision
 *    - Reasoning is concise but informative (1-2 sentences)
 *    - Confidence scores show certainty level
 *
 * 2. PERSONALITY-DRIVEN TRADING
 *    - Different agents have different risk appetites
 *    - GPT-5: Aggressive growth (60% confidence threshold)
 *    - Grok: Ultra-aggressive degen (55% confidence threshold)
 *
 * 3. DYNAMIC POSITION SIZING
 *    - Higher confidence = larger position
 *    - Scales from 0.75x to 1.5x base amount
 *    - Always reserves SOL for transaction fees
 *
 * 4. REAL-TIME STREAMING
 *    - Thoughts stream to dashboard as they happen
 *    - Users see AI "thinking" in real-time
 *    - Creates engagement and transparency
 *
 * 5. RISK MANAGEMENT
 *    - Max 2 positions per agent
 *    - Max 10 trades per hour (prevent spam)
 *    - Stop-loss at -90% (limit downside)
 *    - Budget controls (0.2 SOL per agent)
 */

// Export for use in other modules
export {
  analyzeTokenStream,
  calculatePositionSize,
  canExecuteTrade,
  parseAIDecision,
  AGENT_PERSONALITIES,
  type TokenData,
  type AIDecision,
  type AgentType,
};
