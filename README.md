# Token Radar: pre-token protocols ranked by implied value

[![Token Radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/iamkessio/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01)

A token launch radar for make.fun competition token-radar-01. It reads the
sealed DefiLlama snapshot (as_of 2026-11-14, 758 protocols, watchlist floor
$50M), ranks every rankable pre-token protocol, and renders a dashboard a
reader can sort, filter, and inspect protocol by protocol.

## Model: comparables, radar-3

Implied value is what a protocol token would be worth if it traded like
tokens that already trade in its category. No protocol name is special-cased.

1. Live comparables. For every live-token protocol with a positive market
   cap and positive TVL, take mcap_usd / tvl_usd, cap any single ratio at
   2.0 (winsorise to 0.005 to 2.0), and take the median per category. The
   overall median over all 128 such protocols is 0.2138.
2. Shrinkage. Each category median is shrunk toward the overall median
   with a prior weight of 20 protocols:
   multiple = (n * category_median + 20 * 0.2138) / (n + 20).
   Categories with no live protocol, and protocols with no category, use
   0.2138. The result is clamped to 0.08 to 0.35 and rounded to 4 places.
   A single live comparable can no longer set a category at 0.50: Risk
   Curators, one live protocol with a winsorised median of 2.0000, now
   prices at 0.2989 instead of 0.5000.
3. Growth. change_7d is clamped to -40% to +60%, then
   growth_mult = 1 + clamped_change / 100 * 0.7. A missing 7-day change
   is null, not 0%: its multiplier is 1.0000 and the dashboard shows null.
4. Maturity. Age is days from listed_at to as_of; unknown age counts as
   180 days. maturity_mult = 0.75 + min(age, 365) / 365 * 0.25, so it runs
   from 0.75 to 1.00 after one year, flat after that.
5. Implied value.
   implied = max(1, round(tvl_usd * category_multiple
                          * growth_mult * maturity_mult))

Category multiples (live n, winsorised median mcap/TVL, multiple used)
include: Lending 15, 0.1324, 0.1789; Dexs 11, 0.3424, 0.2594; RWA 9,
0.2748, 0.2327; Yield 9, 0.1914, 0.2068; Basis Trading 7, 0.6544,
0.3280; Risk Curators 1, 2.0000, 0.2989; Bridge 6, 0.5567, 0.2138;
Canonical Bridge 8, 0.7464, 0.2138; Liquid Staking 9, 0.0406, 0.2138.
Excluded categories use the overall median 0.2138, whatever their live
median is, so a bridge's high mcap/TVL never prices a ranked row. The
full table is computed at run time and listed in the dashboard; the same
table is in the header comment of lib/model.ts.

## Board

198 rows: all 40 watchlist slugs plus 158 early pre-token protocols below
the floor. A protocol is rankable when it records no token (mcap, gecko
id, and symbol all null) and is not a bridge, wrapped, staked, or
exchange product: its category is not Bridge, Canonical Bridge, Liquid
Staking, Liquid Restaking, Restaked BTC, or CEX; its name carries no whole
word wrapped, staked, or staking; its name does not begin with an exchange
name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini);
and its name does not end in a version marker. This is the watchlist
definition from the kit's input/README.md, applied to the whole board.
On this snapshot it excludes 91 of the 289 pre-token protocols the old
rule ranked, including the old top four, Coinbase Bridge, WBTC, Binance
Bitcoin, and USDT0. Ranks are 1 to 198 exactly once, implied values
are strictly decreasing, and every row carries 7 farm steps.

Farm steps are derived from the protocol's own record: category decides
the action, TVL decides the capital tier ($50, $100, $150, or $250), age
decides the hold (30 days over 365 days old, 45 days 90 to 365 days,
60 days under 90 days, with the reason stated), and the first chain
decides where the action happens. Step 3 names the weekly category
action on the first chain, step 5 is a category-specific risk check
(CDP collateral ratio, RWA issuer, Dex impermanent loss, Lending borrow
rate, Risk Curators vault curator, and others), then claim and log.
Each step states its cost and time. No step invents a points program,
a token name, or a launch date.

The dashboard also shows a separate live-token view (24 protocols by
market cap) so protocols whose token already trades are never mixed into
the ranking, and a category-multiples table so the model can be checked.
The live view uses the same search, category, chain, and sorting controls
as the board, and its rows open a detail view showing market cap instead
of implied value.

## How to run

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

Inside the grader the program reads /input/snapshot.json and writes
/output. It writes board.json, data.js, dashboard/, screenshots/, and
dossier.json. Node 22, standard library only, no install, no network.

## Files

- main.ts: entry point, reads the snapshot, writes the output.
- lib/model.ts: the comparables model, board, farm plans, live view.
- vendor/makefun-board.ts: make.fun dossier library, copied from the kit.
- dashboard/index.html, dashboard/app.css, dashboard/app.js: the page.
- dashboard/data.js: generated by main.ts from the same board.
- screenshots/1-board.png, 2-detail.png, 3-filtered.png: 1440x874 views
  of the dashboard (board, Sentora Curator detail, Risk Curators
  filter).
- LICENSE: MIT.

## Top of the board

1. Sentora Curator, TVL $2.76B, implied $0.84B, Risk Curators 0.2989
2. Steakhouse Financial, TVL $2.75B, implied $0.81B, Risk Curators 0.2989
3. Gauntlet, TVL $1.58B, implied $0.49B, Risk Curators 0.2989
4. Veda, TVL $1.56B, implied $0.29B, Onchain Capital Allocator 0.1955
5. USDD, TVL $1.06B, implied $0.22B, CDP 0.2079

The top is no longer clamped at 0.5000 for Risk Curators: with prior
weight 20 and a 0.35 cap, that category prices at 0.2989, and the gap
between Gauntlet and Veda is now driven by their category multiples
and growth, not by a clamp. No bridge, wrapped, or staked product
appears anywhere on the board: the exclusion rule keeps them out, and
their categories price nothing.
