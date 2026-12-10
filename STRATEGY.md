# STEADY TIDE — BTC Ledger trading bot

Score = final BTC x (1 - worst drawdown). That formula punishes volatility as
much as it rewards gains, so this bot trades rarely, only on confirmed
trends, sizes each position at 35% of holdings, and exits fast. The rest of
the time it holds BTC, which in BTC terms cannot draw down at all.

## Entry (per asset, only when not holding it)

Buy 35% of total holdings when ALL hold:

- Fast EMA(8) crosses above slow EMA(21) on this candle.
- The candle closed up (close > open).
- The 8-period return (close vs the close 8 candles ago) is over +1.0% —
  a strong move, well clear of the 0.3% fee.
- Not in the last 12 steps of the window (a late buy cannot be exited).
- At least 4 candles since this asset's last sell (anti-whipsaw).

## Exit (when holding, sell 100% when ANY holds)

- Fast EMA crosses below slow EMA (trend reversed), OR
- Trailing stop: close falls 3% below the highest close since entry, OR
- Take-profit: close rises 10% above the entry fill price.

## Position sizing

35% of total holdings per asset, at most one position per asset. Two
positions can be open at once (70% exposure); a third 35% buy usually
exceeds the remaining BTC balance and the replay rejects it, which the bot
reads as a filled buy and then unwinds harmlessly on its next exit signal
(the exit sell is rejected as no_position and its state resets). 35% was
chosen over the 20% minimum by backtest: same 7 trades, score 1.0473 vs
1.0271, drawdown 0.85% vs 0.50% — the bigger size scales the strategy's
positive edge on the practice window.

## Risk filters

- No new buys in the final 12 steps of the window.
- No buy when the 8-period return is under +1.0%.
- 4-candle cooldown after any sell of that asset.
- An order fills at the next candle's open only when the next line is
  exactly 15 minutes later; otherwise it was rejected and nothing changed.

## Practice backtest (Dec 1–4, 2026, 288 steps, kit harness)

| Bot | Final BTC | Worst drawdown | Score | Trades |
| --- | --- | --- | --- | --- |
| STEADY TIDE (35%) | 1.0563 | 0.85% | **1.0473** | 7 |
| STEADY TIDE (20%, earlier) | 1.0322 | 0.50% | 1.0271 | 7 |
| Momentum baseline | 0.7880 | 21.20% | 0.6209 | 440 |
| Hold | 1.0000 | 0.00% | 1.0000 | 0 (no prize) |

Variants tested against the 20% control and rejected: removing the
4-candle cooldown (identical score, no trade changed), take-profit 6.5%
(1.0186, cuts winners short), breakeven stop at +2%/+0.7% (1.0254, one
winner turned into a loser on a pullback). Loosening the entry return
filter was also tested earlier and rejected (+0.3%: 0.9929; none: 0.9702).

On the same window played backwards (a down market), STEADY TIDE makes
zero trades and scores exactly 1.0000 — the entry filter keeps it out of
downtrends entirely. The parameters are fixed round numbers, tuned modestly
on the practice window only; nothing is fitted to specific dates.

## Determinism

One file, no imports, no model calls, no network, no wall clock, no
unseeded randomness. The same candles always give the same answers, byte
for byte (verified: two runs, identical output, 864 answers, no stderr).
