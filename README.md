# STEADY TIDE — BTC Ledger trading bot

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/huangrunxin200411-glitch/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/huangrunxin200411-glitch/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A paper-trading bot for the
[make.fun BTC Ledger bounty](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4).
It starts with 1 BTC of paper money and trades ETH, SOL and RAY against BTC
on 15-minute candles, scored on final BTC times (1 - worst drawdown).

STEADY TIDE trades rarely and only on confirmed trends: it buys 20% when
fast EMA(8) crosses above slow EMA(21) with a strong up candle and a
+1.0% 8-period return, and exits on an EMA cross down, a 3% trailing stop,
or a 10% take-profit. The rest of the time it holds BTC. See STRATEGY.md
for the full rules.

Practice backtest (Dec 1–4, 2026, kit harness): final BTC 1.0322, worst
drawdown 0.50%, score 1.0271, 7 trades — vs the momentum baseline's 0.6209
and hold's 1.0000 (hold takes no prize: it never trades).

Run it with `node main.ts`: it reads candle lines on stdin and answers
each with exactly one JSON decision. One file, no imports, no network,
no model calls, fully deterministic.

Referral code: `5djcravp`
