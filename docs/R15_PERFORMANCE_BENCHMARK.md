# R15 / TST-09: Equity Worker Latency & Bundle Budget Report

> **Spec Traceability:** `SPEC_V2.md` §4.2 (`REQ-EVAL-01`), §8.2 (`TST-09`), §9.1 (`R15`)  
> **Measured On:** 2026-12-11 · Windows · Node.js `v24.16.0` · Vite `v8.3.8` (`dist/` production build)

---

## 1. Equity Engine Compute Latency (`src/domain/equity.ts` / `src/workers/equityWorker.ts`)

Each workload below was warmed up once and timed across **15 sequential runs** using `performance.now()` with deterministic `xoshiro256**` seed `[1n, 2n, 3n, 4n]`:

| Workload | Mode | Samples / Runouts | p50 (ms) | p95 (ms) | Max (ms) |
|---|---|---:|---:|---:|---:|
| HU River (`AsKd` vs `QhQc`, 5-card board) | Exact | 1 | 0.05 | 0.14 | 0.14 |
| HU Turn (`AsKs` vs `QdQc`, 4-card board) | Exact | 44 | 0.05 | 0.09 | 0.09 |
| HU Flop (`AsKs` vs `QdQc`, 3-card board) | Exact | 990 | 0.22 | 0.80 | 0.80 |
| HU Preflop (`AsKs` vs `QdQc`, empty board) | Seeded MC | 10,000 | 17.21 | 20.59 | 20.59 |
| 3-Way Preflop (`AsAd` vs `KhKd` vs `JsTs`) | Seeded MC | 10,000 | 18.85 | 23.05 | 23.05 |
| Hand vs Range Flop (`AsKs` vs `22+,ATs+,KQs,AQo+`) | Seeded MC | 5,000 | 7.33 | 16.82 | 16.82 |

### Key Takeaways
- **Exact postflop runouts** (turn & flop heads-up) complete in **< 1 ms p95**, staying well below a single 16.6 ms frame even before offloading.
- **10,000-sample preflop & 3-way Monte Carlo** completes in **17–23 ms p95** on a dedicated Web Worker (`src/workers/equityWorker.ts`), keeping the main UI thread completely unblocked.
- **Cancellation (`TST-09`):** `equityWorker.ts` tracks monotonic `jobId` cancellation via `CANCEL` messages and polls `shouldCancel()` inside `computeEquity`, dropping stale jobs cleanly (verified in `src/domain/mathEquity.test.ts`).

### Reproducible Benchmark Command

```powershell
npx tsx -e "import { performance } from 'node:perf_hooks'; import { parseCardCode } from './src/domain/cards'; import { expandRangeNotation } from './src/domain/math'; import { computeEquity, type EquityRequest } from './src/domain/equity'; const c = parseCardCode; const seed = [1n, 2n, 3n, 4n] as const; const rangeCombos = expandRangeNotation('22+,ATs+,KQs,AQo+').map((cards) => ({ cards, weight: 1 })); const cases: Array<{ name: string; req: EquityRequest }> = [ { name: 'HU River Exact (1 runout)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Kd')] }, { kind: 'hand', cards: [c('Qh'), c('Qc')] }], board: [c('Ah'), c('7c'), c('2d'), c('9s'), c('3h')], mode: 'exact' } }, { name: 'HU Turn Exact (44 runouts)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Ks')] }, { kind: 'hand', cards: [c('Qd'), c('Qc')] }], board: [c('Js'), c('7s'), c('2d'), c('4c')], mode: 'exact' } }, { name: 'HU Flop Exact (990 runouts)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Ks')] }, { kind: 'hand', cards: [c('Qd'), c('Qc')] }], board: [c('Js'), c('7s'), c('2d')], mode: 'exact' } }, { name: 'HU Preflop MC (10,000 samples)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Ks')] }, { kind: 'hand', cards: [c('Qd'), c('Qc')] }], board: [], mode: 'monte_carlo', samples: 10000, seed } }, { name: '3-Way Preflop MC (10,000 samples)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Ad')] }, { kind: 'hand', cards: [c('Kh'), c('Kd')] }, { kind: 'hand', cards: [c('Js'), c('Ts')] }], board: [], mode: 'monte_carlo', samples: 10000, seed } }, { name: 'Hand vs Range Flop MC (5,000 samples)', req: { players: [{ kind: 'hand', cards: [c('As'), c('Ks')] }, { kind: 'range', combos: rangeCombos }], board: [c('Js'), c('7s'), c('2d')], mode: 'monte_carlo', samples: 5000, seed } } ]; for (const item of cases) { computeEquity(item.req); const times: number[] = []; for (let i = 0; i < 15; i++) { const t0 = performance.now(); computeEquity(item.req); times.push(performance.now() - t0); } times.sort((a, b) => a - b); const p50 = times[Math.floor(times.length * 0.5)]; const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))]; console.log(JSON.stringify({ name: item.name, p50Ms: Number(p50.toFixed(2)), p95Ms: Number(p95.toFixed(2)), maxMs: Number(times[times.length - 1].toFixed(2)) })); }"
```

---

## 2. Production Bundle Budget (`npm run build`)

- **Build time:** `~470 ms` (Vite 8 / Rolldown) · **0 chunks > 500 kB**
- **Worker isolation:** `dist/assets/equityWorker-*.js` = **`11.12 kB`** raw
- **Initial shell chunks:**
  - `dist/assets/index-*.css`: `118.70 kB` (`18.82 kB` gzip)
  - `dist/assets/vendor-react-*.js`: `218.74 kB` (`68.27 kB` gzip)
  - `dist/assets/index-*.js`: `273.81 kB` (`93.21 kB` gzip)
- **Lazy-loaded feature chunks (not downloaded on initial Overview load):**
  - `PlayTableView`: `240.81 kB` (`60.74 kB` gzip)
  - `FundamentalsView`: `186.70 kB` (`59.06 kB` gzip)
  - `Studio3DTable` + `vendor-three-core` + `vendor-three`: loaded **only** when the user switches to 3D mode (`0 kB` on mobile 2D default and excluded from the PWA precache manifest).
