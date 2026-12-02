# Token Radar — Build the best token launch radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/youtubermagang-prog/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/youtubermagang-prog/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A program plus the dashboard it writes: it reads one sealed DefiLlama snapshot,
ranks every genuine pre-token launch candidate by an implied value derived from
the snapshot's own figures, and hands in a static dashboard a reader can use to
decide what to farm next.

## The model (radar-2)

`implied = TVL × peer multiple × growth × maturity × chains`

- **Peer multiple**: the median market-cap-to-TVL ratio of the protocols whose
  tokens already trade, per category (falling back to the overall median where a
  category has fewer than five trading peers), clamped to [0.05, 1.0]. The
  multiple is read off this snapshot, never from a hand-kept list of names.
- **Growth**: `1 + clamp(7-day change, -60, 120)% × 0.6`.
- **Maturity**: `0.65 + min(age, 1095) / 1095 × 0.35` — longer with no token,
  higher the value. Unknown age counts as 365 days.
- **Chains**: `1 + 0.02 × min(chains − 1, 4)`.

Wrapped, staked and bridged products of tokens that already trade are left out
of the board entirely: a wrapped token is not a launch waiting to happen.
Live-token protocols are shown apart, at the market's own value.

## The board

198 rows: all 40 protocols on the house watchlist, plus every other pre-token
protocol that is not a wrapped, staked or bridged product. Every row carries a
six-step farm plan with what it costs and how long it takes, derived from that
protocol's own TVL, growth, age, category and chains.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

`main.ts` (Node 22, standard library only) reads the snapshot, writes
`board.json` and `data.js`, copies `dashboard/` and `screenshots/` to the
output, and writes `dossier.json`. The dashboard is a static page with no
network: open `out/dashboard/index.html` in a browser.

## Layout

- `main.ts` — the entrypoint
- `lib/model.ts` — the radar-2 model, the farm plans, the board
- `vendor/makefun-board.ts` — the kit's dossier library, vendored as shipped
- `dashboard/` — the static page (index.html, app.css, app.js)
- `screenshots/` — the board, a protocol's detail view, a filtered view

---

<sub>Entered on [make.fun](https://make.fun/?ref=1bm4cg70&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
