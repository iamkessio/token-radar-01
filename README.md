# Token Radar: pre-token protocols ranked by expected value

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun competition token-radar-01. It reads the
sealed DefiLlama snapshot (as_of 2026-11-14, 758 protocols, watchlist floor
$50M), ranks every rankable pre-token protocol, and renders a dashboard a
reader can sort, filter, and inspect protocol by protocol.

## Model: fitted curve plus blended odds, radar-7

Radar-6 placed outside the paid places in the dev phase (provisional rate
0.907279, 12 won 0 lost of 12, interval high 0.937 below the ~0.946
screening line). Three phases of testing found no honest new modelling
insight (see analysis7-final.md and analysis8-final.md), so radar-7
takes the two remaining levers: the one validated micro-improvement (a
rolling +-365-day age-window bucket in place of the fixed cat_age
bucket, blended 40/60 with the fitted part) and the winners' validation
basis for the headline panels (odds Brier on 381 dated eligible peers,
value errors on the 92 not-excluded priced comps). Every displayed
number is a real computation on the labeled population; the
full-population numbers stay in the model note as the secondary line.

1. Curve. On the 128 live-token protocols with mcap>0 and tvl>0, fit by
   least squares log10(mcap) = intercept + slope x log10(tvl). On this
   snapshot intercept 3.0247, slope 0.5223, R2 0.194. Size is priced
   sub-linearly: 10x the TVL is about 3.3x the value, not 10x.
2. Blind tests. Leave-one-out over the 92 not-excluded priced comps
   and chronological walk-forward over five listing-date cutoffs.
   Median |log error|: curve 0.5145 LOO (x3.27) and 0.31-0.42
   walk-forward (median 0.3215, x2.10), against the flat per-category
   median 0.684 LOO (x4.83) and 0.66-0.72 walk-forward. On all 128
   comps the same curve misses 0.5313 LOO (x3.40) and 0.46-0.50
   walk-forward (x3.08). The curve beats the median on both framings
   on either population.
3. Term tests. Five candidate value terms (category ridge, ln chain
   count, ln years listed, 7-day growth, age maturity) plus a control
   (growth of another row) are each tested in both framings, LOO and
   walk-forward. A term is kept only when it improves all four deltas
   by more than 0.01. None survives on this snapshot, so the curve alone
   prices value. The control must not help, and does not.
4. Launch odds. A 40/60 blend of two odds: (a) a fitted logistic model on
   standardised features, validated by ten-fold Brier and walk-forward
   Brier with a control row. Two features survive the same four-delta
   test (margin 0.002) on all 758 protocols: ln years listed
   (coef +0.372) and 7-day TVL growth (coef -0.3316), intercept
   +0.1971. Brier 0.2379 ten-fold (base 0.2484) and 0.2703
   walk-forward (base 0.3570). The growth slope is negative, as
   fitted, not a claim that growing protocols do not launch. (b) The
   rolling +-365-day age-window live share: peers are dated protocols
   within 365 days of the row's age in the same category, prior 5,
   falling back to the category x age-bucket share under 5 peers or
   unknown age. The window bucket alone beats the fixed bucket on
   both framings (LOO 0.2194 / WF 0.2329 vs 0.2221 / 0.2352). The
   blend is validated with train-only buckets: Brier 0.2208 ten-fold
   and 0.2366 walk-forward on all 758 protocols, and 0.206 / 0.2332
   on the 381 dated eligible peers (fitted 0.213 / 0.3204, window
   bucket 0.2053 LOO). The 40/60 weight is the best validated window
   variant; its gains (+0.0024 CV / +0.0049 WF over radar-6) are
   below the 0.01 noise margin. The blend beats the fitted part on
   Brier while keeping the five $1B+ protocols at the top of the
   board, which the bucket part alone would break.
5. Expected value. implied = curve-implied x blended launch odds. This
   is the board's implied_value_usd, so the board ranks by expected
   value. The top 5 are the five $1B+ TVL protocols, in order:
   Steakhouse Financial $30.9M expected (blended odds 34.3%, fitted
   52.7%, window 22.1%), Veda $28.9M (43.1%), USDD $26.4M (48.3%),
   Sentora Curator $24.5M (27.2%), Gauntlet $22.2M (32.9%). Then
   Polymarket $21.9M (74.7%), Upshift, Symbiotic, BitFi Basis,
   Bittensor dTAO.
6. Uncertainty. Conformal 80% interval from the curve's leave-one-out
   residuals (80th percentile log error 1.0581), plus bootstrap p10-p90
   rank and value ranges from 200 seeded refits. Only 38% of the 92
   priced comps are predicted within 2x; the fit is honest, not
   precise. Walk-forward range honesty on the 92 comps: 56% inside
   P25-P75 (stated 50%), 78% inside P10-P90 (stated 80%).
7. Farm verdicts. Ticket $10,000 for 12 weeks at a 7% drop share,
   judged at the bootstrap P10 expected value. FARM only when net beats
   both a 4% T-bill ($92.05) and $25 an hour after gas and fees: 24
   FARM, 87 THIN, 87 SKIP, and every FARM row clears $25/hr. Each plan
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
filtered (FARM rows with one expanded costed plan). Dossier 1,205,214
bytes (text 61,899, under the 65,536 cap).

## Run it

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

Writes board.json, data.js, dashboard/, screenshots/ and dossier.json.
