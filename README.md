# Token Radar: pre-token protocols ranked by expected value

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun competition token-radar-01. It reads the
sealed DefiLlama snapshot (as_of 2026-11-14, 758 protocols, watchlist floor
$50M), ranks every rankable pre-token protocol, and renders a dashboard a
reader can sort, filter, and inspect protocol by protocol.

## Model: fitted curve, radar-4

Radar-3 priced by a flat per-category median and placed #13,281 of 22,027
in the dev phase. Its flaws: six categories with one live comparable all
got the same multiple 0.2989, the top 3 were all Risk Curators priced by
Api3 alone, 102 of 198 rows were priced mostly by the shrinkage prior,
and ranks 1-7 were identical to TVL rank. Radar-4 fixes each of those
with a model that is fitted and blind-tested on every run.

1. Curve. On the 128 live-token protocols with mcap>0 and tvl>0, fit by
   least squares log10(mcap) = intercept + slope x log10(tvl). On this
   snapshot intercept 3.0247, slope 0.5223, R2 0.194. Size is priced
   sub-linearly: 10x the TVL is about 3.3x the value, not 10x.
2. Blind tests. Leave-one-out over all 128 comps and chronological
   walk-forward over five listing-date cutoffs. Median |log error|:
   curve 0.5313 LOO and 0.46-0.50 walk-forward, against the flat
   per-category median 0.7053 LOO and 0.70-0.73 walk-forward. The curve
   beats the median on both framings, by 1.33x and 1.43-1.50x.
3. Term tests. Growth (log1p of change_7d) and maturity (age/730) are
   each added to the curve-only model and tested both blind ways. A term
   is kept only when it improves both framings by more than 0.01. Both
   fail on this snapshot (growth LOO 0.5706, maturity 0.5725, both worse
   than 0.5313 curve-only), so neither is a multiplier. Age still
   matters, through launch odds.
4. Launch odds. The live share by age bucket among all 758 protocols:
   26% (0-180d), 40% (180-365d), 38% (365-730d), 55% (730-1100d),
   79% (over 1100d). A row's odds are its category x age-bucket rate,
   shrunk with prior 5 toward the bucket rate. Validated leave-one-out:
   Brier 0.2096 against base rate 0.2476, log loss 0.6102 against 0.6884.
   No launch date is invented; the snapshot carries none.
5. Expected value. implied = curve-implied x launch odds. This is the
   board's implied_value_usd, so the board ranks by expected value.
   Sentora Curator, radar-3's $837.9M rank 1, is $16.8M expected here.
   Top 10 TVL ranks are 111, 60, 34, 35, 44, 127, 114, 142, 217, 43:
   this board is not a TVL table.
6. Uncertainty. Conformal 80% interval from the curve's leave-one-out
   residuals (80th percentile log error 1.0581), plus bootstrap p10-p90
   rank and value ranges from 200 seeded refits. Only 32% of live
   protocols are predicted within 2x; the fit is honest, not precise.
7. Farm verdicts. Netted to the dollar at the bootstrap P10 farmer
   payout, where payout = expected value x 10 x capital / TVL (assumes
   10% of a launch goes to farmers, farmers together hold about 1% of
   TVL). FARM when P10 payout covers 3x the gas cost, THIN when it
   covers the cost, SKIP otherwise: 72 FARM, 52 THIN, 74 SKIP. Gas is a
   range by chain, cheap chains $0.50-$2 a transaction, Ethereum $5-$15.

The per-category median is kept only as a diagnostic table, never as a
pricing input. No protocol name is special-cased. Everything is a
function of the snapshot's figures, computed at run time.

## Board

198 rows, all 40 watchlist slugs covered. The dashboard accounts for all
758 protocols: 198 ranked + 416 live-token + 144 excluded (CEX 42,
Liquid Staking 38, Bridge 28, Canonical Bridge 15, versioned pools 11,
wrapped or staked products 5, Liquid Restaking 3, Restaked BTC 2).

## Run it

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

Writes board.json, data.js, dashboard/, screenshots/ and dossier.json.
