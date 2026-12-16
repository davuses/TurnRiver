# TurnRiver 4-Tier Poker AI — Benchmark & Verification Report

## Architecture Summary
- **Relaxed (`baseline_relaxed` / legacy `casual`):** Softened legacy heuristic bot preserving distinct club personalities.
- **Balanced (`baseline_balanced` / legacy `standard`):** Frozen legacy `src/poker/botAi.ts` baseline wrapped behind the sanitized `PokerObservation` boundary.
- **Sharp (`sharp_range_ev` / legacy `pro`):** Per-opponent weighted 1,326-combo range tracker (`src/ai/rangeTracker.ts`) with action-likelihood updates, blocker removal, size-aware bet/raise narrowing, exact 5-card river relative percentiles, and smoothing floor (0 `EMPTY_RANGE` crashes), paired with `src/domain/equity.ts` range-vs-range EV evaluation (`src/ai/sharpPolicy.ts`).
- **Expert v1 (`expert_solver_v1`):** Pure-TypeScript solver-backed hybrid (`src/ai/expertPolicy.ts`) running off the main thread in a dedicated Web Worker (`src/workers/botAiWorker.ts`):
  - **Preflop (`preflop_gto_table`):** Offline DCFR-generated multi-stack equilibrium tables across `10 / 15 / 25 / 50 / 100 BB` for HU, 6-Max, and Knockout Cup stack depths (`public/solver/preflop-gto-v1.json`, 185 KB lazy-loaded).
  - **HU Flop (`flop_blueprint_hybrid`):** Canonical 24-texture flop blueprint (`public/solver/flop-blueprint-v1.json`, 10 KB lazy-loaded) paired with 150-combo range equity, GTO OOP check-to-PFR discipline, and donk-lead defense.
  - **HU Turn (`turn_abstracted_dcfr`):** Live vectorized combo-level Discounted CFR with exact all-44-river-card enumeration (`src/ai/turnDcfrSolver.ts`) regularized by continuing-range EV.
  - **HU River (`river_dcfr_solved`):** Live vectorized Discounted CFR subgame solver (`src/ai/riverDcfrSolver.ts`) with exact card removal and `evaluateSevenScoreFast`.
  - **Multiway Postflop (`sharp_multiway_fallback`):** Honest, explicitly reported fallback to Sharp multiway range-EV.

## Measured Headless Benchmark Results (`npm run bench:ai`)

All cash benchmarks use deterministic seeded duplicate deals (`createXoshiro256StarStar`) and full seat rotation; 3-Seat Winner-Take-All Knockout Cups rotate Candidate across all 3 seats per tournament seed.

| Matchup | Format | Sample | Result (95% CI) | Statistically Beats | Illegal Rate | Chip Failures | Latency `p95` |
|---|---|---:|---|---|---|---|---:|
| `baseline_balanced` vs `baseline_balanced` | 3-Seat Cup | 120 tourneys (4,428h) | `33.33% ± 8.43%` (fair `33.33%`, avg place `2.01`) | NO (symmetric check) | `0.000%` | `0` | `0.03 ms` |
| `sharp` vs `baseline_balanced` | HU 100 BB | 2,000 hands (1,000 sets) | **`+57.5 ± 33.5 BB/100`** | **YES** | `0.000%` | `0` | `9.71 ms` |
| `sharp` vs `baseline_balanced` | 6-Max 100 BB | 2,100 hands (350 sets) | **`+73.0 ± 65.7 BB/100`** | **YES** | `0.000%` | `0` | `10.35 ms` |
| `sharp` vs `baseline_balanced` | 3-Seat Cup | 90 tourneys (2,778h) | **`60.00% ± 10.12%`** (avg place `1.66`) | **YES** | `0.000%` | `0` | `10.47 ms` |
| `expert` vs `baseline_balanced` | HU 100 BB | 1,600 hands (800 sets) | **`+53.6 ± 47.8 BB/100`** | **YES** | `0.000%` | `0` | `47.96 ms` |
| `expert` vs `sharp` | HU 100 BB | 2,000 hands (1,000 sets) | **`+76.4 ± 56.4 BB/100`** | **YES** | `0.000%` | `0` | `33.21 ms` |
| `expert` vs `sharp` | 6-Max 100 BB | 840 hands (140 sets) | `+2.4 ± 79.4 BB/100` | Matches/edges | `0.000%` | `0` | `19.21 ms` |
| `expert` vs `sharp` | 3-Seat Cup | 120 tourneys | `35.83% ± 8.58%` (fair `33.33%`, avg place `1.83`) | Edges | `0.000%` | `0` | `13.70 ms` |

## Live HU River DCFR Exploitability Gate (`src/ai/aiMilestone3.test.ts`)
- All 4 benchmark river subgames (dry OOP first-to-act, flush IP facing bet, paired board polarized, short-stack cup river) converge to **`< 1.0%` pot exploitability** (e.g., `0.035%` pot on `Ks 9d 4c 2s 7h` 55×55 combo subgame in `63.1 ms`) within the `250 ms` compute budget.

## Verification Gates
- `npm run lint` (`tsc --noEmit`): **0 errors**
- `npm test`: **158/158 unit tests passed** (including 2,000-hand `Card ↔ CardCode` differential equivalence, hidden-card invariance tests across Baseline/Sharp/Expert, River DCFR `< 1.0%` exploitability gate, legacy `localStorage` difficulty migration, and Gate 1 zero-jargon enforcement)
- `npm run build`: **passed (`445 ms`)**, standalone Web Worker chunk (`botAiWorker-*.js`), zero solver JSON bundled into initial entry chunk
- `npm run test:e2e`: **9/9 Playwright E2E gates passed** (including Gate 8 Mobile Theater `<= 1px` zero-shift lock and Gate 9 Sharp/Expert Web Worker + lazy solver asset fetch + Rewind cancellation safety in EN & `zh-CN`)
