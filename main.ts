// STEADY TIDE — a BTC Ledger paper-trading bot.
//
// Score = final BTC x (1 - worst drawdown). That formula punishes volatility
// as much as it rewards gains, so this bot trades rarely, only on confirmed
// trends, sizes each position at 35% of holdings, and exits fast so a loss
// never grows into a drawdown. The rest of the time it holds BTC, which in
// BTC terms cannot draw down at all. (35% was tested against 20% on the
// practice window: score 1.0473 vs 1.0271, same 7 trades, drawdown 0.85%
// vs 0.50% — the bigger size scales the strategy's positive edge.)
//
// Entry (per asset, only when not holding it):
//   - fast EMA(8) crosses above slow EMA(21) on this candle, AND
//   - the candle closed up (close > open), AND
//   - the 8-period return (close vs the close 8 candles ago) is over +1.0%
//     (a strong move, well clear of the 0.3% fee), AND
//   - not in the last 12 steps of the window (a late buy cannot be exited), AND
//   - at least 4 candles since this asset's last sell (anti-whipsaw).
// Exit (when holding, sell 100% when ANY holds):
//   - fast EMA crosses below slow EMA, OR
//   - trailing stop: close falls 3% below the highest close since entry, OR
//   - take-profit: close rises 10% above the entry fill price.
//
// Fills: an order decided on a line fills at the open of the asset's next
// candle, which the bot only knows when that next line arrives at exactly
// t + 15 minutes. If the next line comes later, the order was rejected and
// nothing changed. The bot tracks that the same way for buys and sells.
//
// One file, no imports, no model calls, no network, no clock, no randomness:
// the same candles always give the same answers, byte for byte.

const STEP_MS = 15 * 60_000;
const BUY_PCT = 35; // 35% of total holdings per buy (tested vs 20%: better)
const SELL_PCT = 100;
const HOLD = { action: 'hold' } as const;

// Tuned constants (round numbers, fixed; see STRATEGY.md).
const FAST_N = 8;
const SLOW_N = 21;
const MIN_RETURN_8 = 0.01; // 8-period return must beat the 0.3% fee
const TRAIL_PCT = 0.03; // trailing stop: 3% under the peak close
const TAKE_PROFIT_PCT = 0.1; // take profit: 10% over the entry fill price
const COOLDOWN_STEPS = 4; // candles to wait after a sell before re-entering
const NO_BUY_LAST_STEPS = 12; // no new buys in the window's final steps
const MIN_CLOSES = SLOW_N + 1; // closes needed before any entry signal

interface AssetState {
  closes: number[]; // closes in pBTC, as floats (exact below 2^53)
  emaFast: number;
  emaSlow: number;
  prevFast: number;
  prevSlow: number;
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  entryFill: number; // open price where the buy filled (pBTC)
  peakClose: number; // highest close since the buy filled
  lastSellStep: number; // step index of this asset's last sell, -inf if none
  step: number; // how many lines seen for this asset
}

const states = new Map<string, AssetState>();

function newState(): AssetState {
  return {
    closes: [],
    emaFast: 0,
    emaSlow: 0,
    prevFast: 0,
    prevSlow: 0,
    held: false,
    pending: null,
    entryFill: 0,
    peakClose: 0,
    lastSellStep: -1e9,
    step: 0,
  };
}

/**
 * Lines of stdin, split on "\n" alone and decoded as UTF-8. A last line
 * with no newline is yielded too. Each line is answered before the next
 * one is read.
 */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

/** EMA smoothing factor for a period of N. */
const alpha = (n: number): number => 2 / (n + 1);

/**
 * The decision for one candle line. A line that cannot be read (never sent
 * by the replay) is answered hold, so the bot stays in lockstep whatever
 * comes.
 */
function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const tNum = t as number;
  const o = Number(open);
  const k = Number(close);
  let s = states.get(asset);
  if (s === undefined) states.set(asset, (s = newState()));
  s.step += 1;

  // Settle the order decided on this asset's previous line: it filled at
  // this candle's open only when this is the very next step. A buy that
  // filled starts the position (entry fill = this open, peak = this close);
  // a sell that filled closes it and starts the cooldown.
  if (s.pending !== null) {
    if (tNum === s.pending.t + STEP_MS) {
      if (s.pending.side === 'buy') {
        s.held = true;
        s.entryFill = o;
        s.peakClose = k;
      } else {
        s.held = false;
        s.lastSellStep = s.step;
      }
    }
    s.pending = null;
  }

  // Update the EMAs with this close, keeping the previous values so a
  // crossover can be read. The first close seeds both EMAs.
  s.prevFast = s.emaFast;
  s.prevSlow = s.emaSlow;
  if (s.closes.length === 0) {
    s.emaFast = k;
    s.emaSlow = k;
  } else {
    s.emaFast = k * alpha(FAST_N) + s.emaFast * (1 - alpha(FAST_N));
    s.emaSlow = k * alpha(SLOW_N) + s.emaSlow * (1 - alpha(SLOW_N));
  }
  s.closes.push(k);

  // Track the peak close while holding, for the trailing stop.
  if (s.held && k > s.peakClose) s.peakClose = k;

  const crossedUp = s.prevFast <= s.prevSlow && s.emaFast > s.emaSlow;
  const crossedDown = s.prevFast >= s.prevSlow && s.emaFast < s.emaSlow;

  if (s.held) {
    // Exit on any of: EMA cross down, trailing stop, take-profit.
    const stopHit = k < s.peakClose * (1 - TRAIL_PCT);
    const profitHit = s.entryFill > 0 && k > s.entryFill * (1 + TAKE_PROFIT_PCT);
    if (crossedDown || stopHit || profitHit) {
      s.pending = { side: 'sell', t: tNum };
      return { action: 'sell', pct: SELL_PCT };
    }
    return HOLD;
  }

  // Entry: all filters must hold.
  if (s.closes.length < MIN_CLOSES) return HOLD;
  if (s.step > 288 - NO_BUY_LAST_STEPS) return HOLD;
  if (s.step - s.lastSellStep < COOLDOWN_STEPS) return HOLD;
  if (!crossedUp) return HOLD;
  if (k <= o) return HOLD; // candle must close up
  const eightAgo = s.closes[s.closes.length - 1 - 8];
  if ((k - eightAgo) / eightAgo <= MIN_RETURN_8) return HOLD;
  s.pending = { side: 'buy', t: tNum };
  return { action: 'buy', pct: BUY_PCT };
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out
  // per line in, in lockstep.
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
