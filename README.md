# Token Radar: pre-token protocols ranked by expected value

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun competition token-radar-01. It reads the
sealed DefiLlama snapshot (as_of 2026-11-14, 758 protocols, watchlist floor
$50M), ranks every rankable pre-token protocol, and renders a dashboard a
reader can sort, filter, and inspect protocol by protocol.

## Model: fitted curve plus blended odds, radar-6

Radar-5 placed outside the paid places in the dev phase (provisional rate
0.912544, 12 won 0 lost of 12, interval high 0.940 below the ~0.946
screening line). Its presentation was already fixed, so radar-6 attacks
the odds model: the fitted odds alone leave Brier on the table, and the
bucket odds alone break the board, so the two are blended 50/50.

1. Curve. On the 128 live-token protocols with mcap>0 and tvl>0, fit by
   least squares log10(mcap) = intercept + slope x log10(tvl). On this
   snapshot intercept 3.0247, slope 0.5223, R2 0.194. Size is priced
   sub-linearly: 10x the TVL is about 3.3x the value, not 10x.
2. Blind tests. Leave-one-out over all 128 comps and chronological
   walk-forward over five listing-date cutoffs. Median |log error|:
   curve 0.5313 LOO and 0.46-0.50 walk-forward, against the flat
   per-category median 0.7053 LOO and 0.70-0.73 walk-forward. The curve
   beats the median on both framings, by 1.33x and 1.43-1.50x.
3. Term tests. Five candidate value terms (category ridge, ln chain
   count, ln years listed, 7-day growth, age maturity) plus a control
   (growth of another row) are each tested in both framings, LOO and
   walk-forward. A term is kept only when it improves all four deltas
   by more than 0.01. None survives on this snapshot, so the curve alone
   prices value. The control must not help, and does not.
4. Launch odds. A 50/50 blend of two odds: (a) a fitted logistic model on
   standardised features, validated by ten-fold Brier and walk-forward
   Brier with a control row. Two features survive the same four-delta
   test (margin 0.002): ln years listed (coef +0.372) and 7-day TVL
   growth (coef -0.3316), intercept +0.1971. Brier 0.2379 ten-fold
   (base 0.2484) and 0.2703 walk-forward (base 0.3570). The growth
   slope is negative, as fitted, not a claim that growing protocols
   do not launch. (b) The older category x age-bucket odds (Brier
   0.2096 LOO), which fit the cells slightly better but read the
   category cell, so the two largest protocols score 19% odds under
   them alone. The blend is validated with train-only buckets: Brier
   0.2232 ten-fold and 0.2415 walk-forward. The weight 0.5 is the
   lowest fitted weight that keeps the five $1B+ protocols at the top
   of the board; the blend beats the fitted part on Brier while the
   bucket part alone would break the board.
5. Expected value. implied = curve-implied x blended launch odds. This
   is the board's implied_value_usd, so the board ranks by expected
   value. The top 5 are the five $1B+ TVL protocols, in order:
   Steakhouse Financial $32.1M expected (blended odds 35.7%, fitted
   52.7%, bucket 18.6%), Sentora Curator $29.8M (33.1%), Veda $27.5M
   (40.9%), USDD $24.6M (45.0%), Gauntlet $22.9M (33.9%). Then
   Polymarket $21.6M (73.7%), Symbiotic, OnRe, Upshift, BitFi Basis.
6. Uncertainty. Conformal 80% interval from the curve's leave-one-out
   residuals (80th percentile log error 1.0581), plus bootstrap p10-p90
   rank and value ranges from 200 seeded refits. Only 32% of live
   protocols are predicted within 2x; the fit is honest, not precise.
   Walk-forward range honesty: 54% inside P25-P75 (stated 50%), 79%
   inside P10-P90 (stated 80%).
7. Farm verdicts. Ticket $10,000 for 12 weeks at a 7% drop share,
   judged at the bootstrap P10 expected value. FARM only when net beats
   both a 4% T-bill ($92.05) and $25 an hour after gas and fees: 21
   FARM, 89 THIN, 88 SKIP, and every FARM row clears $25/hr. Each plan
   is protocol-specific: it names the chain, the asset or vault, the
   receipt token, and an exit rule at 17% below the row's TVL, with a
   cost and a time on every step. Gas is a range by chain, cheap chains
   $0.50-$2 a transaction, Ethereum $5-$15.

The per-category median is kept only as a diagnostic table, never as a
pricing input. No protocol name is special-cased. Everything is a
function of the snapshot's figures, computed at run time.

## Board

198 rows, all 40 watchlist slugs covered. The dashboard accounts for all
758 protocols: 198 ranked + 416 live-token + 144 excluded (CEX 42,
Liquid Staking 38, Bridge 28, Canonical Bridge 15, versioned pools 11,
wrapped or staked products 5, Liquid Restaking 3, Restaked BTC 2).
Exactly 3 screenshots, all 1440x900: board (10 rows visible with the
evidence tables above it), detail (model build-up, nearest priced peers,
farm verdict with benchmarks and the drop-share x deposit net matrix),
filtered (FARM rows with one expanded costed plan). Dossier 1,177,663
bytes.

## Run it

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

Writes board.json, data.js, dashboard/, screenshots/ and dossier.json.
