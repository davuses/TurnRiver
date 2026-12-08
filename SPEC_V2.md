# Interactive No-Limit Texas Hold’em Learning Platform — Consolidated Specification (`SPEC_V2.md`)

**Version:** 2.0 (Consolidated Revision — Pre-Implementation Baseline)  
**Date:** 2026-12-09  
**Status:** Accepted Baseline (`UD-01`–`UD-10` approved with recommended defaults on 2026-12-09). Milestone 0 implementation authorized.  
**Lineage:** Consolidates `POKER_LEARNING_SPEC.md` (**Source A**, v1.0, 31 modules) and *Architectural and Pedagogical Reference Specification: Interactive No-Limit Texas Hold’em Learning Platform* (**Source B**, Gemini Deep Research, 27 modules) using `POKER_SPEC_ADVERSARIAL_REVIEW.md` (**Review**, v1.0, findings `R01`–`R18`, decisions `D01`–`D07`) as the decision framework, while auditing remaining unsupported assumptions in all three inputs.

---

## 0. Epistemic Status & Claim Taxonomy

Every substantive statement, formula, rule, threshold, or extension in this document carries an explicit status tag so coding agents and reviewers never confuse mathematical fact with an authored product guess:

| Tag | Meaning | Governance Rule |
|---|---|---|
| `[NORMATIVE]` | Binding product, engine, math, or verification requirement (`MUST` / `MUST NOT`). | Release-blocking for its target milestone. |
| `[VALIDATED]` | Fact verified by mathematical derivation, direct computation, or primary rulebook/standard citation. | May be asserted as factual truth within its stated assumptions. |
| `[HEURISTIC]` | Illustrative poker rule of thumb, teaching simplification, or stylized chart. | `MUST` be labeled with its scope/assumptions; `MUST NOT` be graded as universal truth. |
| `[UNRESOLVED]` | Open design choice, uncalibrated threshold, or unsupported assumption needing owner decision or empirical evidence. | Tracked in §10 (`UD-01`–`UD-10`); `MUST NOT` be silently frozen as fact. |
| `[OPTIONAL]` | Deferred extension beyond core fundamentals (Milestone 4+). | `MUST NOT` block Milestones 0–3 or leak dependencies into core modules. |

---

## 1. Product Contract, Scope Boundaries & Solo-Dev Governance

### 1.1 Educational Contract `[NORMATIVE]`
- **REQ-PROD-01 — Scope & Teaching Baseline:** Build a free, play-chip educational web application for No-Limit Texas Hold’em (NLHE) serving absolute beginners through competent recreational players. The canonical teaching baseline for equal-stack examples is **6-handed cash-style NLHE, 100 BB effective stacks, 0.5/1 BB blinds (exact integer minor units), no ante, no rake**. These parameters `MUST` be explicitly presented as teaching defaults, not universal poker rules.
- **REQ-PROD-02 — Variant Boundaries:** The rules engine `MUST` support 2-seat (heads-up) through 9-seat tables and arbitrary non-negative integer stacks. Tournaments (changing blinds, antes, ICM), live-room etiquette, and equilibrium theory are supported as explicitly labeled contexts or electives (`F08`, `A01`, `A02`), never silently conflated with the cash teaching baseline.
- **REQ-PROD-03 — Ethical & Non-Gambling Guardrails:** Zero real-money wagering, deposits, withdrawals, cash-convertible virtual currency, prizes, casino/gambling referrals, loot boxes, random reward wheels, countdown pressure, or real-time assistance during external games. Success is measured by **demonstrated independent reasoning and transfer to unseen spots**, never session duration, simulated chips won, or streak counts.
- **REQ-PROD-04 — Early Risk Literacy & Non-Censored Reference:** Basic risk literacy and outcome-vs-decision separation (`R01-intro`: play chips are not money, no guaranteed profit, winning a hand does not make a decision good) `MUST` appear during onboarding rather than being deferred to the end of the curriculum. Advanced concepts (mixed strategies, MDF, ICM, solvers) are excluded from core **mandatory path and grading** in Milestones 0–3, but `MUST` remain freely readable in the Glossary and Reference Inspector rather than feature-flag censored (resolving B's hard quarantine vs. Review `R14`).
- **REQ-PROD-05 — No Unsupported Strategic Authority:** Every module `MUST` explain *why* a choice works, *what assumptions* it requires, and *when it fails*. The application `MUST NOT` ship fabricated solver charts, claim universal GTO optimality without verified provenance, or grade multi-street strategic decisions with an unvalidated numeric EV oracle (`R01`, `R09`).

### 1.2 Solo-Developer Content Provenance & Review Lifecycle `[NORMATIVE]`
Review `R01` and §7 #5 call for human-reviewed strategy rubrics and separate PR review—a practical bottleneck for a solo developer. `SPEC_V2` resolves this transparently via an explicit content lifecycle field (`reviewStatus`) rather than pretending solo checks are independent review:
- `draft`: Work in progress; `MUST NOT` appear in learner-facing builds.
- `author_verified`: Verified by the solo developer against deterministic fixtures, primary sources, and explicit assumption checklists. Permitted for internal/beta releases; strategic charts and rubrics in this state `MUST` display a visible non-intrusive provenance label (e.g., *"Illustrative teaching baseline — author-verified, not externally audited"*).
- `externally_reviewed`: Signed off by an independent poker-domain reviewer (`reviewerId`, `reviewedAt`, `assumptionsVersion`). Required before any public "validated curriculum" claim or removal of the illustrative disclaimer.
- Deterministic rules/math modules (`F01–F07`, `M01–M05`) achieve verification primarily through independent oracle tests and fixture suites (§8.2) rather than subjective opinion.

---

## 2. Decision Register & Audit of Remaining Unsupported Assumptions

### 2.1 Consolidated Decision Log (`D01`–`D10`)

| ID | Topic | Adopted in `SPEC_V2` | Rejected / Deferred | Rationale & Review Trace |
|---|---|---|---|---|
| **D01** | Curriculum IDs & Scope | Preserve Source A's **31 stable module IDs** (`F01–F08`, `M01–M07`, `S01–S12`, `R01`, `A01–A03`), integrating Source B's subtopics (domination, fold equity, 2-axis board texture, misconception drills) via explicit crosswalk (§5.2). | Competing 27-module tree (`M0_1`–`M5_3`). | Prevents ID churn; preserves dedicated Flop/Turn/River, Multiway, Formats/Etiquette, and Hand Review modules (`R14`). |
| **D02** | Rules Engine & Scope | Pure, deterministic, event-sourced reducer; exact integer minor chip units; strict `EngineHandState` vs `PlayerObservation` split; explicit versioned ruleset `digital-nlhe-cash-v1`. | Claim of universal TDA 2026 / RRoP v11 compliance; shared mutable state containing hidden deck/seed. | Digital cash simulation deliberately omits live-room floor adjudication (`R02`, `R03`, `R04`, `R06`, `R07`). |
| **D03** | Assessment & Grading | Three-tier contract: (1) `exact` deterministic rules/math; (2) `rubric` conditional multi-alternative strategy; (3) `[OPTIONAL]` provenance-gated `modelEV` (Milestone 4+). | Unqualified pot-normalized EV-loss grading without a verified oracle; 0.50% deadband as universal truth; 65/35 arithmetic/harmonic score blend. | Eliminates false precision and undefined `1/0` harmonic collapse (`R01`, `R11`). |
| **D04** | Architecture & Opponents | Single client-first TypeScript app with strict internal module boundaries (`domain/`, `content/`, `learning/`, `features/`, `workers/`, `storage/`); scripted scenarios first, then documented public-state profiles. | 8-package monorepo, backend API/PostgreSQL, 5 EHS bots, WASM migration, OHH importer, and LLM coach in MVP. | Maximizes solo-developer velocity and validates learning transfer before infrastructure overhead (`R13`, `R15`, `R17`). |
| **D05** | Pedagogy, Review & Pacing | Worked example → prediction → immediate corrective feedback → faded hints → unseen novel transfer → delayed review; pluggable `ReviewScheduler` (fixed expanding intervals first; optional `ts-fsrs` for recall items in M4). | Compulsory 10s fluency timers; hard encyclopedic lockouts; Glicko-2 in local MVP; mapping latency/EV-loss into FSRS ratings; daily streak pressure. | Protects accessibility, deliberate calculation, and conceptual transfer (`R10`, `R11`, `R12`). |
| **D06** | Performance & Verification | Independent 5-card reference oracle + differential 7-card cross-check; structural proof of unbiased shuffle + golden vectors; workload-based equity dispatch; measured device budgets. | Author-reported native C++ benchmarks treated as browser SLAs; unmeasured 16 ms/35 ms guarantees; chi-square `p > 0.01` as proof of uniformity; calling 169×169 class averages "exact". | Grounded, non-flaky, reproducible CI (`R05`, `R15`, `R16`). |
| **D07** | Ethics & Local Persistence | Play-chip only, local-first IndexedDB/localStorage with schema versioning, JSON export/reset, and zero personal data collection by default. | Real-money hooks, external live-play assistance, premature cloud accounts/sync. | Keeps product strictly educational and privacy-safe (`R15`, `R17`). |
| **D08** | Hand Category Count (New) | Engine and math use **9 structural hand categories** (`HIGH_CARD`..`STRAIGHT_FLUSH`); beginner UI (`F02`) explicitly highlights **Royal Flush** as the named top Straight Flush (4 of the 40 straight flushes). | Conflicting "10-category evaluator" (B) vs. hiding the familiar Royal Flush name from beginners. | Reconciles A §4 and B §1 without mathematical distortion. |
| **D09** | Canonical Pot Variable Naming (New) | Standardize `P_prior` (before current bet), `P_elig` (eligible pot before Hero's call, including matched opponent bets, excluding Hero's incremental call `C`), and `P_final = P_elig + C`. | Overloading bare symbol `P` across A (`C/(P+C)`) and B (`B/(P+2B)`). | Prevents the exact pot-odds denominator bug across code, drills, and tests (`R08`). |
| **D10** | Solo-Dev Review & Static Routing (New) | Explicit `reviewStatus` (`draft` / `author_verified` / `externally_reviewed`) and static-host-safe deep linking (hash/query or SPA fallback compatible with GitHub Pages). | Requiring a second human PR reviewer on a solo repo; assuming server-side clean URL rewrites on static hosts. | Keeps solo workflow honest and prevents 404 refresh bugs on static deployments. |

### 2.2 Remaining Unsupported Assumptions Challenged (Including in the Adversarial Review)

The table below documents assumptions found across **Source A**, **Source B**, AND the **Adversarial Review** that required correction or explicit flagging in `SPEC_V2`:

| Source | Claim / Assumption | Challenge & Resolution in `SPEC_V2` |
|---|---|---|
| **Adversarial Review (`R10`)** | Rejects both B's thresholds (`95%` of 20, `90%` of 25) and A's (`80%` of 5), proposing "small representative unhinted assessment with required coverage" without specifying concrete passing logic. | A coding agent cannot implement an unspecified predicate. `SPEC_V2` defines an explicit, configurable v1 hypothesis (`Demonstrated` = 100% objective coverage on unhinted novel items + 0 unresolved critical-rule errors + ≥85% overall on exact modules / rubric pass on strategy modules), tagged `[UNRESOLVED]` for Milestone 2 empirical calibration (`UD-06`). |
| **Adversarial Review (`R12`)** | Proposes fixed `1/3/7/21`-day intervals over `ts-fsrs`, implying fixed intervals are a safer default. | Fixed `1/3/7/21` intervals are equally unvalidated for poker transfer. We adopt fixed intervals in M1–M3 **solely for zero-dependency simplicity**, behind a pluggable `ReviewScheduler` interface so `ts-fsrs` can be swapped in cleanly in M4 for recall-only items (`UD-07`). |
| **Adversarial Review (`R03`)** | Resolves full-stack opener vs. short BB, but leaves unspecified what happens when *all* remaining live opponents are already all-in below nominal BB (e.g., SB=50 vs. short all-in BB=40 with everyone else folded, or BTN short-stacked 70 facing only BB=40 all-in). | `SPEC_V2` §3.3 specifies exact `effectiveCallCap`: nominal `bigBlind` bring-in applies while at least one other `ACTIVE` seat can contest chips; if every other non-folded seat is already `ALL_IN` below `bigBlind`, required call caps at `max(otherLive.streetCommitted)` to prevent phantom all-ins and unnecessary refund churn (`UD-01`). |
| **Adversarial Review (`R07`)** | Recommends per-street uncalled-bet refunds and separately flags that arbitrary contribution arrays can violate live-only pot boundaries. | We prove by induction (§3.5) that legal hands with per-street refunds always satisfy `max(folded.totalCommitted) <= max(live.totalCommitted)`, AND mandate that `buildPots()` explicitly validates this precondition and returns a typed `InvalidLedgerError` on synthetic/corrupted inputs. |
| **Adversarial Review (§7 #5, §8)** | Requires "separate PR review for changes to engine, math or grading" and "human-reviewed strategy rubrics" while targeting a solo developer. | Operational contradiction for a solo developer. Resolved via `reviewStatus` tiers (`author_verified` with visible beta provenance badge vs. `externally_reviewed` before public validated claims) (`D10`, `UD-09`). |
| **Source A (§5)** | Mixes `kind: 'bet'` / `kind: 'raise'` with optional `raiseTo?`, and stores `deck` + `seed` directly on `HandState`. | Unified street target `targetStreetCommitment: Chips` on wager commands eliminates raise-by vs. raise-to bugs; strict `EngineHandState` vs. `PlayerObservation` type split prevents hidden-state leaks (`R06`). |
| **Source A (§7)** | Proposes 10 root paths (`/learn/:id`, `/tools/equity`, etc.) without considering static hosting. | Static hosts (e.g., GitHub Pages) return 404 on hard-refreshed History API subpaths unless configured with hash/query routing or fallback (`D10`, `UD-10`). |
| **Source B (§3, §6)** | Uses `33%` (`0.33`) giving `19.88%` / `24.81%` alongside `1/3` (`20.00%` / `25.00%`), and verifies WCAG contrast for 4-color suits and grade badges **only on `#FFFFFF`**. | `SPEC_V2` distinguishes exact rational fractions (`1/3`, `2/3`) from rounded decimals (`0.33`, `0.66`) in test fixtures, and mandates verified contrast tokens on **both** light card faces and dark felt/panel themes (`R18`). |

---

## 3. Canonical Digital Ruleset & Deterministic Engine (`digital-nlhe-cash-v1`)

### 3.1 Versioned Ruleset Profile `[NORMATIVE]`
**REQ-ENG-01:** Every hand executes under an explicit, immutable `RulesetConfig` (`rulesetId: 'digital-nlhe-cash-v1'`). The UI and docs `MUST` state that this is a **versioned digital cash teaching ruleset** inspired by Poker TDA 2026 v1.1 and Robert's Rules of Poker v11 (§14), NOT a claim of universal casino or tournament room compliance (`R04`).

| Parameter | `digital-nlhe-cash-v1` Value | Notes / Configurable Alternatives |
|---|---|---|
| `seatCount` | `2..9` (teaching default: `6`) | `2` activates Heads-Up blind & order exception. |
| `chipUnit` | Integer minor units (`100` = `1.00 BB`, `50` = `0.50 BB`) | Zero IEEE-754 floats in domain state (`Number.isSafeInteger(x) && x >= 0`). |
| `smallBlind` / `bigBlind` | `50` / `100` (default) | Configurable positive integers with `bigBlind >= smallBlind > 0`. |
| `antePolicy` | `'NONE'` (default) | `'BB_ANTE'` / `'CLASSIC_ANTE'` supported in engine config for `F08` / `A01`. |
| `rakePolicy` | `'NONE'` (default) | Explicit integer rake hook reserved; never silently applied. |
| `buttonPolicy` | `'MOVING_BUTTON'` (cash default) | `'DEAD_BUTTON'` available as config option for tournament elective (`A01`). |
| `headsUpOrder` | Button = Small Blind; acts 1st preflop, last postflop `[VALIDATED]` | When transitioning from 3+ to 2 players, adjust button so neither player posts consecutive BBs. |
| `shortBigBlindBringIn` | Nominal `bigBlind` while ≥1 other `ACTIVE` seat exists (`R03`) | See §3.3 for exact short-BB + all-in cap rule (`UD-01`). |
| `shortOpeningPostflopMinRaise` | `W + R` (e.g., 50 short all-in with BB=100 → min raise-to `150`) `[VALIDATED]` | Matches Poker TDA / PokerStars / WSOP; live-room "complete to 100" noted in `F08` (`UD-02`). |
| `reopeningPolicy` | Per-player cumulative full-increment (`W - L_i >= R`) `[VALIDATED]` | Matches TDA 2026 Rules 45 & 49; no Fixed-Limit 50% rule. |
| `oddChipPolicy` | `'CLOCKWISE_FROM_BUTTON_PER_POT'` `[VALIDATED]` | Evaluated independently per pot layer; 1 chip each starting at first live winner left of button. |
| `showdownOrder` | Last aggressor on final betting street first; if checked around, first live seat left of button; all-in showdowns table all live hands after betting completes `[VALIDATED]` | Live verbal/string-bet etiquette is taught in `F08`, not simulated by digital controls. |
| `freeFoldUiPolicy` | Engine `legalActions` marks `canFold = true` (or explicit `canFoldWhenFree: boolean` flag); UI hides or confirms free fold as a **teaching safeguard**, explicitly labeled UI policy (`R04`) | Separates rules legality from UI ergonomics (`UD-03`). |

### 3.2 Canonical Domain Contracts & Information Isolation `[NORMATIVE]`
**REQ-ENG-02 — Strict Separation of Hidden State and Public Observation (`R06`):**  
Internal deck order, unrevealed hole cards, and PRNG seeds `MUST` reside exclusively in `EngineHandState`. UI components, opponent policies, and pre-reveal drill graders `MUST` consume `PlayerObservation` (containing only public state, the viewer's own hole cards if seated, and the viewer's `LegalActions`). Post-hand X-ray inspection uses an explicitly requested `ReviewHandSnapshot` only after hand completion or explicit sandbox reveal.

```ts
/** Card integer code 0..51: (rankIndex << 2) | suitIndex
 *  rankIndex: 0='2' .. 8='T', 9='J', 10='Q', 11='K', 12='A'
 *  suitIndex: 0='s', 1='h', 2='d', 3='c' (suits are equal in NLHE ranking) */
export type CardCode = number;

/** Non-negative safe integer in minor units (e.g., 100 = 1.00 BB). */
export type Chips = number;

export type Street = 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER' | 'SHOWDOWN' | 'COMPLETE';
/** Invariant: ACTIVE seats strictly have stack > 0; reaching stack === 0 transitions immediately to ALL_IN. */
export type SeatStatus = 'ACTIVE' | 'FOLDED' | 'ALL_IN' | 'SITTING_OUT';

export interface PublicSeatState {
  seatIndex: number;               // 0..(seatCount - 1) clockwise
  playerId: string;
  stack: Chips;                    // Remaining chips behind
  streetCommitted: Chips;          // Chips committed on current street (net of refunds)
  totalCommitted: Chips;           // Cumulative hand commitment (net of refunds)
  status: SeatStatus;
  /** Wager level immediately after player's last VOLUNTARY action on current street.
   *  MUST remain null after forced SB/BB/ante posts. */
  lastVoluntaryActionLevel: Chips | null;
  revealedHoleCards: [CardCode, CardCode] | null; // Populated only at showdown
}

export interface StreetBettingState {
  street: Street;
  /** Nominal live wager target on this street.
   *  Preflop: initialized to bigBlind (nominal bring-in), updated when any wager exceeds it.
   *  Postflop: initialized to 0. */
  currentWagerW: Chips;
  /** Full bet/raise increment in force. Seeded to bigBlind at street start.
   *  Updated to (W_new - W_old) ONLY on a legal full bet/raise (never shrunk by short all-ins). */
  fullRaiseIncrementR: Chips;
  lastAggressorSeat: number | null;
  pendingActors: number[];         // Deterministic queue/set of ACTIVE seats still owed a turn
}

export interface LegalActions {
  seatIndex: number;
  canFold: boolean;                // True when facing bet; configurable policy when free check exists
  isFreeFold: boolean;             // True iff facing 0 to call (lets UI apply teaching safeguard)
  canCheck: boolean;               // True iff incremental callAmount === 0
  callAmount: Chips | null;        // Positive incremental chips needed to call, or null if canCheck
  canBet: boolean;                 // True iff no live wager > 0 on postflop street AND opponent can contest
  canRaise: boolean;               // True iff facing live wager AND raise rights open AND opponent can contest
  /** Total street commitment bounds (targetStreetCommitment, NEVER delta). */
  minWagerTo: Chips | null;        // Legal minimum targetStreetCommitment for bet/raise (or short all-in)
  maxWagerTo: Chips | null;        // seat.streetCommitted + seat.stack (No-Limit)
  isShortAllInOnly: boolean;       // True iff player can only shove above W but below W + R
}

/** Unified player command: UI "All-In" button resolves to call/bet/raise via LegalActions. */
export type PlayerCommand =
  | { seatIndex: number; kind: 'FOLD' }
  | { seatIndex: number; kind: 'CHECK' }
  | { seatIndex: number; kind: 'CALL' }
  | { seatIndex: number; kind: 'BET'; targetStreetCommitment: Chips }
  | { seatIndex: number; kind: 'RAISE'; targetStreetCommitment: Chips };

export interface PlayerObservation {
  handId: string;
  rulesetId: string;
  street: Street;
  buttonSeat: number;
  board: CardCode[];
  pots: Array<{ amount: Chips; eligibleSeatIndices: number[] }>;
  seats: PublicSeatState[];
  betting: StreetBettingState;
  actorSeatIndex: number | null;
  viewerSeatIndex: number | null;
  viewerHoleCards: [CardCode, CardCode] | null;
  viewerLegalActions: LegalActions | null;
  publicEvents: PublicDomainEvent[];
  terminal: boolean;
}
```

**Core Pure Functions:** `createHand(ruleset, seatConfigs, deckSeed)`, `getObservation(engineState, viewerSeatIndex)`, `getLegalActions(engineState, seatIndex)`, `applyAction(engineState, cmd)`, `evaluateFive(cards)`, `evaluateSeven(cards)`, `compareHands(a, b)`, `buildPots(contributions, statuses)`, `replayFromEvents(ruleset, initialSetup, events)`.

### 3.3 Exact Legality, Short Big Blind & Reopening Rules `[NORMATIVE]`
**REQ-ENG-03 — Legal Action Guards (`R03`, `R04`):**  
`getLegalActions(state, i)` returns all-false/null if the hand is terminal, `state.street` is not a betting street, `i !== state.actorSeatIndex`, or `seat.status !== 'ACTIVE'`. Otherwise:
1. **Live Contestable Opponents:** Let `otherLive = seats.filter(s => s.seatIndex !== i && (s.status === 'ACTIVE' || s.status === 'ALL_IN'))` and `otherActiveWithChips = seats.filter(s => s.seatIndex !== i && s.status === 'ACTIVE' && s.stack > 0)`.
2. **Effective Call Target (Short-BB & All-In Cap Fix, `R03`):**
   - On `PREFLOP`, `currentWagerW` initializes to `ruleset.bigBlind` (nominal bring-in), even if BB posted less than `bigBlind` all-in.
   - If `otherActiveWithChips.length > 0`, `effectiveTargetW = currentWagerW`.
   - If `otherActiveWithChips.length === 0` (every other live opponent is already `ALL_IN`), `effectiveTargetW = Math.min(currentWagerW, Math.max(...otherLive.map(s => s.streetCommitted)))`.
   - `owed = Math.max(0, effectiveTargetW - seat.streetCommitted)`.
   - `canCheck = (owed === 0)`; `callAmount = owed > 0 ? Math.min(owed, seat.stack) : null`.
3. **Opening Bet vs. Raise Eligibility (`R04`):**
   - Raising/betting requires `otherActiveWithChips.length > 0` (no phantom raises when no opponent has chips to contest) AND `seat.stack > (callAmount ?? 0)`.
   - **Postflop Opening Bet (`street !== 'PREFLOP' && currentWagerW === 0`):** `canBet = true`, `minWagerTo = Math.min(ruleset.bigBlind, seat.stack)`, `maxWagerTo = seat.stack`, `isShortAllInOnly = (seat.stack < ruleset.bigBlind)`.
   - **Facing Live Wager (`currentWagerW > 0`):** Raise rights hold iff:
     - `seat.lastVoluntaryActionLevel === null` (unacted on this street, including BB facing an unraised short all-in preflop), **OR**
     - `currentWagerW - seat.lastVoluntaryActionLevel >= fullRaiseIncrementR` (net increase since last voluntary action meets or exceeds full increment in force).
   - When raise rights hold: `fullMinTo = currentWagerW + fullRaiseIncrementR`, `maxWagerTo = seat.streetCommitted + seat.stack`. If `maxWagerTo >= fullMinTo`, then `minWagerTo = fullMinTo`, `isShortAllInOnly = false`; else (`maxWagerTo > currentWagerW`), `minWagerTo = maxWagerTo`, `isShortAllInOnly = true` (legal short all-in).
   - When raise rights are **closed** (`L_i !== null && W - L_i < R`), `canRaise = false` even if the player attempts an all-in (`isAllIn` NEVER bypasses closed reopening rights).
4. **Updating `W`, `R`, and `L_i` on Accepted Wagers:**
   - Forced blinds/antes leave `L_i = null`.
   - `CHECK` sets `L_i = seat.streetCommitted` (`0` postflop, or `bigBlind` for BB check preflop).
   - `CALL` sets `L_i = seat.streetCommitted` (post-call level).
   - `BET` / `RAISE` to `T = targetStreetCommitment`: let `delta = T - currentWagerW`.
     - If `delta >= fullRaiseIncrementR` (a **full** bet or full raise): set `fullRaiseIncrementR = delta`, `currentWagerW = T`, `lastAggressorSeat = i`, `L_i = T`, and reset `pendingActors` to all other `ACTIVE` seats with `stack > 0`.
     - If `0 < delta < fullRaiseIncrementR` (a **short all-in**, valid ONLY if `T === seat.streetCommitted + seat.stack`): set `currentWagerW = T`, **leave `fullRaiseIncrementR` unchanged**, set `L_i = T`, and add all other `ACTIVE` seats to `pendingActors` (their individual raise rights remain governed by `L_j === null || W - L_j >= R`).

### 3.4 Exact Street Closure, All-In Runout & Single-Survivor Predicates `[NORMATIVE]`
**REQ-ENG-04 — No Premature All-In Runout (`R02`):**  
Define **live hand participants** as `live = seats.filter(s => s.status === 'ACTIVE' || s.status === 'ALL_IN')` (explicitly excluding both `FOLDED` and `SITTING_OUT`). After every accepted action:
1. **Single-Survivor Short-Circuit:** If `live.length === 1`, immediately refund any uncalled excess on the current street, award all pots to the sole survivor without revealing cards or running out remaining board cards, and transition to `COMPLETE`.
2. **Street Closure Check:** The current betting street ends iff `pendingActors.length === 0` (equivalently: every `ACTIVE` seat has acted voluntarily on this street and matched `effectiveTargetW`, or is now `ALL_IN` / `FOLDED`).
   - *Crucial guard (`R02`):* If Player A shoves all-in for 50 and Player B has 100 behind facing 50 to call, `B` is in `pendingActors`, so the street **MUST NOT** fast-forward until B calls or folds!
3. **Per-Street Uncalled-Bet Refund (`R07`):** Upon street closure, sort all seats participating in the hand (`status !== 'SITTING_OUT'`) descending by `streetCommitted`. If `sorted[0].streetCommitted > (sorted[1]?.streetCommitted ?? 0)`, emit `UncalledBetRefunded(seat, excess)` immediately, crediting `excess` back to `sorted[0].stack` and decrementing `streetCommitted` and `totalCommitted` by `excess`.
4. **Runout vs. Next Betting Street:** After street closure and any uncalled refund:
   - Count `contestable = seats.filter(s => s.status === 'ACTIVE' && s.stack > 0)`.
   - If `street === 'RIVER'`, proceed to `SHOWDOWN`.
   - Else if `contestable.length <= 1` (zero or one player has chips left behind, AND nobody has an unresolved response because `pendingActors` is empty), emit `AllInHandsTabled` for all `live` seats, deal remaining board streets (`FLOP` → `TURN` → `RIVER`) with zero phantom betting, and proceed to `SHOWDOWN`.
   - Else advance to the next street (`streetCommitted = 0`, `L_i = null`, `currentWagerW = 0`, `fullRaiseIncrementR = bigBlind`, `pendingActors = all ACTIVE seats clockwise from left of button`).

### 3.5 Side-Pot Construction, Ledger Invariant & Idempotent Settlement `[NORMATIVE]`
**REQ-ENG-05 — Deterministic Pot Accounting (`R07`):**
- **Reachable-State Invariant `[VALIDATED]`:** In any legal hand after per-street uncalled-bet refunds (§3.4.3), `max(folded.totalCommitted) <= max(live.totalCommitted)`. Proof sketch: a player can only fold when facing a wager `>=` their prior commitment from a live player, and every live player advancing past a prior street matched at least the previous street's non-refunded level.
- **Direct Validation Guard:** `buildPots(contributions, statuses)` `MUST` first verify that all contributions are safe non-negative integers and that after any final uncalled refund no folded seat exceeds `max(live.totalCommitted)`; otherwise it `MUST` return `Err(InvalidLedgerError)` rather than silently redistributing chips.
- **Algorithm:**
  1. Exclude `SITTING_OUT` seats with 0 commitment.
  2. Extract ascending unique positive `totalCommitted` levels among `live` seats (`c_1 < c_2 < ... < c_k`); set `prev = 0`.
  3. For each level `c_j`: sum `Math.max(0, Math.min(s.totalCommitted, c_j) - prev)` across **all** contributors (live + folded dead money). Eligible winners = `live.filter(s => s.totalCommitted >= c_j)`. If `potAmount > 0`, merge into the prior pot if `eligible` sets match identically; otherwise append `{ amount: potAmount, eligible }`. Set `prev = c_j`.
  4. Assert `sum(pots.amount) === sum(workingTotalCommitted)` (zero unallocated chips).
  5. Evaluate 7-card best hands for all `live` seats. Settle each pot **independently**: find tied winners with best rank; order winners clockwise left of `buttonSeat` via `dist(seat) = ((seat - buttonSeat + seatCount) % seatCount) || seatCount`; award `Math.floor(pot.amount / winners.length)` plus `1` odd chip to each of the first `pot.amount % winners.length` winners.
  6. Mark committed chips consumed **exactly once** (`settled = true`); invoking settlement on an already-settled hand `MUST` be rejected or a strict no-op (idempotency).
  7. Assert exact chip conservation on every state transition and after settlement: `sum(stacks) + sum(unsettledCommitted) === initialTableChips` (minus explicit rake if enabled).

### 3.6 Mandatory Adversarial Rules & Pot Fixtures `[NORMATIVE]`
All fixtures below `MUST` pass in Milestone 0 (`TST-02`, `TST-03`):

| Fixture ID | Scenario Setup | Required State & Outcome |
|---|---|---|
| `FIX-TDA-49-EX1` | 50/100 Postflop: A bets 100; B all-in 125; C calls 125; D all-in 200; E calls 200. | `W=200, R=100, L_A=100`. `200-100 >= 100` → A **may raise** (`minWagerTo=300`). |
| `FIX-TDA-49-EX1A` | Continuation: A calls 200; turn reaches C (`L_C=125`). | `200-125 = 75 < 100` → C **may NOT raise** (fold/call 75 only; all-in shove rejected). |
| `FIX-TDA-49-EX1B` | Continuation: A raises to 300; turn reaches C (`L_C=125`). | `W=300, R=100`. `300-125 >= 100` → C **may re-raise** (`minWagerTo=400`). |
| `FIX-TDA-49-EX2` | 50/100 Postflop: A bets 300; B all-in 500; C all-in 650; D all-in 800; E calls 800; turn reaches unacted F (`L_F=null`). | `W=800, R=300`. F **may raise** (`minWagerTo=1100`). If F calls, A (`L_A=300`) is reopened (`800-300 >= 300`, `minWagerTo=1100`). |
| `FIX-TDA-49-EX3A` | 2000/4000 Preflop: A calls 4000; B folds; C all-in 7500; folds to BB (`L_BB=null`). | `W=7500, R=4000`. BB **may raise** (`minWagerTo=11500`). If BB calls 7500, A (`L_A=4000`) **may NOT raise** (`3500 < 4000`). |
| `FIX-TDA-49-OPEN-SHORT` | 50/100 Postflop: A checks (`L_A=0`); B all-in 50. | `W=50, R=100`. Unacted C may fold, smooth-call 50, or raise to `>=150`. If C calls/folds, A **may NOT raise** (`50-0 < 100`). |
| `FIX-SHORT-BB-PRE` | 50/100 Preflop: BB posts all-in 30; SB posts 50; UTG (1000 stack) acts. | `W=100, R=100`. UTG must call 100 (not 30) or raise to `>=200` (not 130) (`R03`). |
| `FIX-SHORT-BB-ALONE` | 50/100 Preflop: BB all-in 40; UTG..BTN fold; SB posted 50 (`1000` stack). | No other `ACTIVE` seat exists; SB covers BB's 40 → refund SB 10, table hands, run out board (`UD-01`). |
| `FIX-RUNOUT-PENDING` | HU Flop: A (50 stack) shoves all-in 50; B (100 stack) faces 50. | Hand **MUST NOT** run out; `actorSeatIndex = B`, `callAmount = 50`, `canRaise = false` (`R02`). |
| `FIX-RUNOUT-3WAY` | 3-way Flop: A all-in 50, B all-in 120, C (500) yet to act. | C still acts (fold/call 120 only; `canRaise = false`); only after C calls does board run out (`R02`). |
| `FIX-SITTING-OUT` | 6-max table: 2 active seats + 4 `SITTING_OUT` seats; 1 active folds. | Sole remaining live seat wins immediately (`SITTING_OUT` never counted as live, `R02`/`R07`). |
| `FIX-POT-DEAD` | A: 200 (Folded); B: 80 (All-In, rank 10); C: 400 (Live, rank 50); BTN=Seat 1. | Refund C 200; Main 240 (B,C → B wins 240); Side 1 240 (C only → C wins 240). Sum = 680 (`R07`). |
| `FIX-POT-CASCADE` | P1: 25 (All-In, rank 5); P2: 75 (Folded); P3: 100 (Live, rank 20); P4: 100 (Live, rank 20); P5: 10 (Folded); BTN=Seat 2. | Main 110 (P1 wins 110); Side 1 200 (P3,P4 tie → 100 each). Sum = 310 (`R07`). |
| `FIX-POT-ODD` | 6-seat: Seat 1 BTN=100 (Live, rank 15), Seat 2 SB=51 (Folded), Seat 3 BB=100 (Live, rank 15). | Main 251 (BTN, BB tie); clockwise left of Seat 1 is Seat 3 → BB wins 126, BTN wins 125 (`R07`). |
| `FIX-LEDGER-INVALID` | Synthetic direct `buildPots` call: Folded A=300, Live B=100, Live C=100. | Rejects with `InvalidLedgerError` (`R07`). |

---

## 4. Mathematical Reference, Equity Engine & Sampling Contract

### 4.1 Standardized Notation & Validated Formulas `[VALIDATED]` / `[HEURISTIC]`
**REQ-MATH-01 — Single Variable Convention (`D09`, `R08`):** Every module, tooltip, and calculator `MUST` use consistent definitions and never mix `P_prior` with `P_elig`:
- $P_{\text{prior}}$: Pot before the current facing bet $B$.
- $P_{\text{elig}}$: **Eligible pot before Hero's call** (includes prior streets, dead money, and matched opponent bets accessible to Hero; **excludes** Hero's incremental call $C$, inaccessible side pots, and refundable excess).
- $C$: Hero's actual incremental call ($\min(\text{owed}, \text{heroStack})$).
- $P_{\text{final}} = P_{\text{elig}} + C$.

| Topic | Formula / Reference Values | Status & Mandatory Assumptions |
|---|---|---|
| **5-Card Hand Frequencies** ($\binom{52}{5} = 2,598,960$) | High Card `1,302,540`; Pair `1,098,240`; Two Pair `123,552`; Trips `54,912`; Straight `10,200`; Flush `5,108`; Full House `3,744`; Quads `624`; Straight Flush `40` (4 Royal + 36 non-Royal). | `[VALIDATED]` Random 5-card combinations (NOT 7-card Hold'em probabilities). |
| **5-Card Distinct Rank Classes** | `7,462` total: High Card `1,277`; Pair `2,860`; Two Pair `858`; Trips `858`; Straight `10`; Flush `1,277`; Full House `156`; Quads `156`; Straight Flush `10`. | `[VALIDATED]` Equivalence classes (`R16`: test separately from combination frequencies!). |
| **7-Card Category Counts** ($\binom{52}{7} = 133,784,560$) | Royal Flush `4,324`; non-Royal SF `37,260`; Quads `224,848`; Full House `3,473,184`; Flush `4,047,644`; Straight `6,180,020`; Trips `6,461,620`; Two Pair `31,433,400`; Pair `58,627,800`; High Card `23,294,460`. | `[VALIDATED]` Used for offline/scheduled 7-card evaluator audit (`R16`). |
| **Starting Hand Combos** | $\binom{52}{2} = 1,326$: 13 pairs × 6 (`78`), 78 suited × 4 (`312`), 78 offsuit × 12 (`936`). | `[VALIDATED]` Holding one Ace reduces remaining `AA` combos from 6 to 3 (blockers). |
| **Exact Draw Hit Probability** | With $U$ unseen cards and $k$ fixed clean outs: $p_{\text{next}} = \frac{k}{U}$; $p_{\text{2-card}} = 1 - \frac{(U-k)(U-k-1)}{U(U-1)}$. | `[VALIDATED]` **Hit probability only**, NOT win probability or equity (`R08`). Hero+flop only $\implies U=47$ (9 outs: `19.15%` next, `34.97%` by river); Hero+turn $\implies U=46$ (9 outs: `19.57%`). **Known villain cards reduce $U$** (e.g., Hero+flop+1 known villain $\implies U=45$, NOT 47!). |
| **Rule of 2 & Adjusted Rule of 4** | 1 card: $2k\%$ (error `-0.13` to `-1.57` pp for $k\in[1,9], U\in\{47,46\}$). 2 cards ($U=47$): $4k\%$ for $k\le 8$; $4k - (k-8)\%$ for $k > 8$ (max error `-1.16` pp at $k=14$ across $k\in[1,21]$; unadjusted $4k\%$ errs by `+5.88` pp at $k=15$ and `+14.06` pp at $k=21$). | `[HEURISTIC]` (error bounds `[VALIDATED]` for $U=47$ fixed clean outs). Caution learners: 2-card odds assume seeing both cards without paying an extra turn bet, yet non-all-in flop calls can still be `+EV` via free turn check-throughs or implied odds (`R08`). |
| **Pot Share Equity** | Heads-up: $e = P(\text{win}) + 0.5\,P(\text{tie})$. Multiway: $e = \mathbb{E}[\text{pot share}]$ where an $m$-way tie contributes $1/m$. | `[VALIDATED]` Always report win and tie share separately; unequal side pots require per-pot eligibility (`R06`). |
| **Terminal Pot Odds & Calling EV** | $\text{ReqEq} = \frac{C}{P_{\text{elig}} + C}$. Terminal heads-up, zero rake: $\text{EV}_{\text{call}} = e(P_{\text{elig}} + C) - C$; $\text{EV}_{\text{fold}} = 0$. Special case (single fully-matched HU bet $B = b\,P_{\text{prior}}$ into $P_{\text{prior}}$, $C=B$): $\text{ReqEq} = \frac{b}{1+2b}$. | `[VALIDATED]` Exact benchmarks: $b=1/4 \to 16.67\%$; $b=1/3 \to 20.00\%$ (vs. $b=0.33 \to 19.88\%$); $b=1/2 \to 25.00\%$; $b=2/3 \to 28.57\%$ (vs. $b=0.66 \to 28.45\%$); $b=3/4 \to 30.00\%$; $b=1 \to 33.33\%$; $b=1.5 \to 37.50\%$; $b=2 \to 40.00\%$. |
| **Terminal Pure Bluff & Semi-Bluff Toy Model** | Pure bluff of $B$ into $P_{\text{prior}}$: $\text{EV} = f\,P_{\text{prior}} - (1-f)B$; break-even $\alpha = \frac{B}{P_{\text{prior}}+B}$. Terminal semi-bluff: $\text{EV} = f\,P_{\text{prior}} + (1-f)[e(P_{\text{prior}}+2B)-B]$. | `[VALIDATED]` Strictly restricted to **terminal toy models** (all opponents fold with prob $f$ OR single caller with zero raises and no future betting). Never taught as a general multiway/multi-street rule (`R08`). |
| **Simplified Implied Winnings ($W$)** | $W = C\cdot\frac{1-p}{p} - P_{\text{elig}}$ (e.g., $P_{\text{prior}}=100, B=C=50 \implies P_{\text{elig}}=150$; $p=9/47 \implies W = 61.11$). | `[VALIDATED]` Strictly represents **average additional net winnings conditional on hitting and winning**, assuming 0 added losses on misses and no adverse redraws (`R08`). |
| **Set-or-Better Flop Probability & Set-Mining Heuristic** | Exact flop probability of flopping a set or better with a pocket pair: $1 - \frac{\binom{48}{3}}{\binom{50}{3}} = \frac{2,304}{19,600} = 11.76\%$ (`[VALIDATED]`). Seeking `15×–20×` call in effective stacks is a starting rule of thumb (`[HEURISTIC]`). | `[VALIDATED]` / `[HEURISTIC]` `11.76%` is hit probability, not win probability; set-mining heuristic is never assessed as a rigid law (`R08`). |
| **SPR & Geometric Sizing Identity** | $\text{SPR} = \frac{\text{Effective Stack}}{\text{Pot}}$ (pairwise minimum stack in multiway pots). Equal-fraction $n$-street geometric bet: $b = \frac{(1 + 2\cdot\text{SPR})^{1/n} - 1}{2}$ (`SPR=4, n=2 → 100%`; `SPR=4, n=3 → 54.0%`; `SPR=13, n=3 → 100%`). | Formula `[VALIDATED]` (assumes HU, equal pot fractions, no raises/rake). 5-band SPR zones (`0–2`, `2–4`, `4–9`, `9–13`, `13+`) are `[HEURISTIC]` benchmarks, never automatic stack-off rules (`R08`). |

### 4.2 Hand Evaluator, Equity Dispatch & Multiway Sampling `[NORMATIVE]`
- **REQ-EVAL-01 — Reference Oracle & Adapter (`R15`, `R16`):** Implement a small, crystal-clear pure-TypeScript 5-card reference evaluator (`evaluateFiveReference`) tested exhaustively against all `2,598,960` hands (both category frequencies AND `7,462` distinct rank classes) plus explicit ordering fixtures (preventing rank-permutation bugs). Production 7-card evaluation sits behind a stateless `HandEvaluator` adapter cross-checked differentially against `max(21 five-card evals)` from the reference oracle. If a fast third-party evaluator (e.g., `@pokertools/evaluator`) is used, isolate it inside a dedicated single-threaded Web Worker (`R15`) due to static buffer reuse; never migrate to WASM without measured browser profiling demonstrating a real bottleneck.
- **REQ-EVAL-02 — Workload-Based Equity Dispatch (`R05`):** Dispatch between exact enumeration and seeded Monte Carlo based on **estimated total evaluations** (`jointValidHoleAssignments × runouts × activeSeats`) and a measured device budget, NOT street name alone:
  - *River known hands:* exact. *River hand vs. range* (`<= 990` opponent combos): exact. *River multiway ranges:* compute joint count first; enumerate only below work threshold.
  - *Turn / Flop known 2-way or 3-way hands:* exact (`44`, `990`, `903` runouts).
  - *Preflop hand vs. hand:* **never** label a 169×169 class-average lookup table as "exact" for specific cards (`AsKs vs QsJs` differs from `AsKs vs QhJh`). Either enumerate exact canonical suit-isomorphism classes with verified contract, or run seeded Monte Carlo and visibly label it as an **estimate** with sample count `N` and uncertainty.
- **REQ-EVAL-03 — Unbiased Joint Multiway Range Sampling (`R06`):** Given independent per-seat weighted ranges $w_1, \dots, w_m$, the target joint distribution over valid non-overlapping tuples $(h_1, \dots, h_m)$ (disjoint from board, known cards, and each other) is strictly proportional to $\prod_{j=1}^m w_j(h_j)$ over disjoint tuples.
  - Implementations `MUST NOT` sequentially sample seat-by-seat with greedy post-hoc renormalization (which biases the joint distribution).
  - Use exact joint enumeration for small spaces, full-tuple rejection sampling (or exact weighted conditional DP) for larger spaces, and explicitly reject impossible/empty joint ranges with a typed error (`ImpossibleRangeError`).
  - For Monte Carlo estimates, compute the **sample standard error of sampled pot share** ($s / \sqrt{N}$, with 95% CI $\pm 1.96\,s/\sqrt{N}$), display sample count `N`, uncertainty, and model assumptions, distinguish sampling error from model error, and enforce cancellation + stale job-ID rejection in the Web Worker.
- **REQ-EVAL-04 — PRNG & Shuffling (`R16`):** Use a versioned, explicit-seed PRNG (`xoshiro256**` with SplitMix64 seed expansion guaranteeing nonzero 256-bit state; fresh live sessions may seed from `crypto.getRandomValues`, while drills/tests pass deterministic seeds). Shuffle with **rejection-sampled Fisher-Yates** (zero modulo bias). Maintain **separate RNG streams** for deck dealing and opponent policies. Never expose future deck cards or replay seeds to UI/bots before hand completion.

---

## 5. Consolidated 31-Module Curriculum, Crosswalk & Content Provenance

### 5.1 Canonical Curriculum Map (31 Stable Module IDs) `[NORMATIVE]`
All 31 canonical IDs from Source A are preserved unchanged (`D01`). Prerequisites are **advisory** for reference browsing and **enforced only as readiness indicators** for fair assessment (`R10`, `R14`). Every complete module `MUST` ship: concise explanation (with assumptions & failure modes), worked example, interactive prediction before reveal, unhinted novel assessment items, and error-specific corrective feedback.

| ID | Milestone | Title | Consolidated Coverage (A Baseline + B/Review Integrations) | Prerequisites | Assessment Kind |
|---|---|---|---|---|---|
| **R01-intro** | M1 | Onboarding: Play-Chips & Outcome Bias | Play chips ≠ real money; no guaranteed profit; winning a hand ≠ good decision (outcome bias) (`R01`/`R14` early onboarding primer; feeds full `R01`). | — | `exact` + scenario misconception |
| **F01** | M1 | Cards and Objective | 60-sec visual 52-card primer, rank/suit, chips, pot, private vs. community cards, winning via showdown or folds; public vs. hidden info. | — | `exact` |
| **F02** | M1 | Hand Rankings | 9 structural categories (`HIGH_CARD`..`STRAIGHT_FLUSH`) with Royal Flush highlighted as top Straight Flush (`D08`); A-5 wheel, no wraparound, suits equal. | `F01` | `exact` |
| **F03** | M1 | Best Five of Seven | Choose best 5 of 7 (0/1/2 hole cards), kickers, counterfeiting, board plays, split pots; accept all equally ranked winning 5-card subsets. | `F02` | `exact` |
| **F04** | M1 | Table, Seats & Positions | BTN, SB, BB, UTG, HJ, CO; clockwise movement; heads-up BTN=SB exception; exact action order on preflop and postflop streets. | `F01` | `exact` |
| **F05** | M1 | Hand Lifecycle | Blinds, deal, preflop, flop, turn, river, showdown; street completion; guided full hand from blinds to showdown before edge-case complexity (`R14`). | `F04` | `exact` |
| **F06** | M1 | Legal Actions & Sizing Mechanics | Fold/check/call/bet/raise/all-in; check vs. call; BB option; bet vs. raise; amount to call; raise-to vs. raise-by; minimum full raises; short-BB bring-in basics. | `F05` | `exact` |
| **F07** | M2 | All-Ins, Side Pots & Reopening | **Core (M2):** effective stack, short call, uncalled excess vs. dead money, main/side pots, odd-chip ties. **Reference drill:** cumulative short all-in reopening (`TDA 49` cases) (`R14`). | `F03, F06` | `exact` |
| **F08** | M3 | Formats, Stack Depth & Live Etiquette | Cash vs. tournament, changing blinds, antes, stack depth; acting in turn, protecting cards, verbal declarations, single-chip call, 2026 TDA all-in etiquette; house-rule differences. | `F05, F07` | `exact` |
| **M01** | M2 | Starting Hand Notation & Combos | `AA`, `AKs`, `AKo`, pocket pairs, suited connectors, domination preview (from B `2.2`), 169 classes, 1,326 combos (`6/4/12` weights), basic card removal (`As` leaves 3 `AA`). | `F02` | `exact` |
| **M02** | M2 | Outs, Draws & Dirty Outs | Flush draw, OESD, gutshot, overcards, backdoors, overlapping/dirty outs, redraws; interactive 52-card outs grid distinguishing improving from winning. | `F03` | `exact` |
| **M03** | M2 | Conditional Probability & Shortcuts | Unseen card denominator $U$ (`47`/`46`, and $U=45$ when villain cards known!), 1-card vs. 2-card probability, Rule of 2 & Adjusted Rule of 4, hitting ≠ winning. | `M02` | `exact` |
| **M04** | M2 | Equity & Pot Share | Win/tie/loss, pot share (HU & multiway), hand vs. hand and hand vs. range hypotheses, blockers, sampling uncertainty vs. exact enumeration. | `M01, M03` | `exact` (or CI-labeled) |
| **M05** | M2 | Pot Odds & Terminal Call Price | Eligible pot $P_{\text{elig}}$ vs. $P_{\text{prior}}$, actual incremental call $C$, $\text{ReqEq}=C/(P_{\text{elig}}+C)$, denominator-omission trap, short-stack & all-in examples, future-betting warning. | `M04, F06` | `exact` |
| **M06** | M3 | Expected Value, Sunk Cost & Fold Equity | Incremental EV, sunk-cost fallacy, fold baseline `0`, variance/sample size, outcome bias; **plus** pure-bluff break-even $\alpha$ and terminal semi-bluff toy model (`R08`, `R14`). | `M05` | `exact` |
| **M07** | M3 | Future Betting, Implied Odds & Equity Realization | Conditional net implied winnings $W$ (with strict assumptions), set-mining `15×–20×` heuristic vs. `11.76%` hit rate, reverse implied odds, equity realization, position & future costs. | `M06` | `exact` + `rubric` |
| **S01** | M2 | Position & Initiative | IP vs. OOP, last-to-act information, aggression vs. position, why late positions widen ranges; compare identical hands across seats early (`R14`). | `F04, M01` | `rubric` |
| **S02** | M3 | Ranges & Card Removal | Weighted combos, range notation, tight/wide, linear/polarized, street-by-street range funnel, card-removal denominator updates on 13×13 grid. | `M01, M04, S01` | `exact` + `rubric` |
| **S03** | M3 | Preflop Decisions | Unopened pots, open vs. fold, why open-limping leaks in default 6-max cash, limpers/isolation, calling, 3-bet/4-bet, BB defense, squeeze, stack-depth & multiway shifts (illustrative reviewed baselines, never rote solver law). | `S02, M05` | `rubric` |
| **S04** | M3 | Board Texture & Relative Strength | Two-axis texture (Dry/Wet × Static/Dynamic), paired/monotone/connected/high-low, postflop hand buckets (monsters, value, bluff-catchers, draws, air), nuts & relative strength. | `F03, M02, S02` | `rubric` |
| **S05** | M3 | Reasons to Bet & Checking Strong Hands | Value, bluff, semi-bluff, equity denial/protection (noting overlapping motives); worse calling vs. better folding; why checking strong hands can outperform betting. | `S04, M06` | `rubric` |
| **S06** | M3 | Bet Sizing & Stack Geometry (SPR) | Pot fractions, risk/reward, target range elasticity, effective stacks, SPR (pairwise min in multiway) & 5-band heuristics, optional geometric sizing benchmark. | `S05, M05` | `exact` (SPR) + `rubric` |
| **S07** | M3 | Flop Play | C-betting, checking, delayed c-bets, donk bets, check-raises, qualitative range/nut advantage; **contrast pairs** (same board, different ranges/positions); no automatic texture recipe (`R09`). | `S03–S06` | `rubric` |
| **S08** | M3 | Turn Play | Changing equity/texture, scare cards, barreling vs. pot control, redraws, updating range funnel, planning river SPR. | `S07, M07` | `rubric` |
| **S09** | M3 | River Play | Thin value, bluff-catchers, missed draws, polarized bets, card removal/blockers, zero future cards (terminal EV reasoning). | `S08` | `rubric` |
| **S10** | M3 | Multiway Play | Shared defense burden, relative position, tightened value/bluff thresholds, reduced fold equity, side pots; explicit contrast with heads-up spots. | `S07, F07` | `rubric` |
| **S11** | M3 | Opponent Modeling & Exploits | Observation-driven tendencies (tight/loose × passive/aggressive), exact VPIP/PFR/AF definitions + sample-size uncertainty, targeted adjustments (vs. passive/tight/loose-aggressive profiles); no mind reading. | `S03, S09` | `rubric` |
| **S12** | M3 | Integrated Decision Process & Capstone | Structured loop (observe → range hypothesis → legal options → price/goals → choose → review); **Capstone:** diverse multi-spot unseen coverage (positions, stacks, draws, multiway, opponent profiles) requiring alternative-line explanation (`R10`). | `S03–S11` | `rubric` |
| **R01** | M3 | Risk Literacy & Variance (Full Module) | Deepens `R01-intro`: statistical variance, hand independence, sample-size illusions, tilt, loss chasing, stop-loss/bankroll literacy, simulated chips ≠ money. | `R01-intro, M06` | `rubric` + misconception |
| **A01** | M4 | Tournament & ICM Bridge `[OPTIONAL]` | Short stacks, ante effects, chip EV vs. prize EV, ICM & bubble pressure, dead-button policy; why cash ranges do not transfer directly. | `F08, S12` | `exact` + `rubric` |
| **A02** | M4 | Equilibrium & Solver Bridge `[OPTIONAL]` | Mixed strategies, exploitability, MDF caveats (polar river model vs. early streets/passive pools), equilibrium vs. exploitative play, solver assumptions. | `S12` | `rubric` |
| **A03** | M4 | Deep Hand Review `[OPTIONAL]` | Annotated replay, counterfactual branching, hypothesis testing, evidence vs. inference, optional OHH import/export. | `S12` | `rubric` |

### 5.2 Source B (27-Node) → `SPEC_V2` (31-Module) Crosswalk `[VALIDATED]`
No pedagogical topic from Source B is lost; every Source B node maps cleanly to canonical `SPEC_V2` IDs:
- `M0_1` → `F01`, `F02` | `M0_2` → `F03` | `M0_3` → `F04`, `F05` | `M0_4` → `F06`, `F08` | `M0_5` → `F07`
- `M1_1` → `M02` | `M1_2` → `M03` | `M1_3` → `M05` | `M1_4` → `M06`, `R01-intro` | `M1_5` → `M06`
- `M2_1` → `S01` | `M2_2` → `M01`, `S01` | `M2_3` → `M01`, `S02` | `M2_4` → `S03` | `M2_5` → `S03`
- `M3_1` → `S04` | `M3_2` → `S04` | `M3_3` → `S05` | `M3_4` → `S06`, `S07` | `M3_5` → `S07`, `S08`, `S09`, `S10`
- `M4_1` → `S02`, `S08` | `M4_2` → `M01`, `S02`, `S09` | `M4_3` → `M07` | `M4_4` → `S06`, `S08`
- `M5_1` → `S11` | `M5_2` → `S11` | `M5_3` → `S12`, `R01`, `A03`

### 5.3 Misconception Remediation Catalog (Adapted from B, Audited for Assumptions) `[NORMATIVE]`
1. **Outcome Bias ("I won, so my play was good")** → `R01-intro`, `M06`, `R01`: Outcome-blind grader evaluates decision before reveal and demonstrates losing `+EV` calls vs. winning `-EV` calls.
2. **Sunk Cost ("Already put chips in, so pot committed")** → `M06`, `S06`: Prior wagers merge into center pot; learner compares only incremental call $C$ against $P_{\text{elig}}$ and remaining SPR.
3. **Pot-Odds Denominator Omission (`B/(P+B)`)** → `M05`: Visual chip animation moves Hero's call $C$ into $P_{\text{final}} = P_{\text{elig}} + C$ before division.
4. **Dirty Outs Assumed Clean** → `M02`: 52-card grid flags tapped cards that also improve Villain to a stronger hand (split-screen comparison).
5. **Misapplying Rule of 4** → `M03`, `M07`: Explicit 1-card vs. all-in 2-card toggle AND explicit caveat that non-all-in flop calls depend on future action/realization rather than being automatically `-EV` (`R08`).
6. **Equal Weight on 13×13 Cells** → `M01`, `S02`: Hover/inspect expands `AA` (6), `AKs` (4), `AKo` (12) and adjusts live count for blockers.
7. **Default Open-Limping in 6-Max Cash** → `S03`: Contrast drill comparing open-raising vs. open-limping under declared 6-max 100bb cash assumptions (noting exceptions like SB/ante/multiway games rather than claiming universal law, `R09`).
8. **Oversizing Strong Hands (`10× AA`)** → `S03`, `S06`: Range-elasticity contrast under an **explicitly stated opponent calling model** (never presented as universal without stating how Villain responds, `R09`).
9. **Static Aggression / Static Calling ("Always bluff" / "Never fold top pair")** → `S05`, `S11`: Identical river spot contrasted against two explicitly different opponent profiles (passive caller vs. tight folder) demonstrating why action depends on opponent range (`R01`).

### 5.4 Content & Strategy Provenance Schema `[NORMATIVE]`
**REQ-CONT-01:** Lessons, questions, glossary entries, and illustrative charts `MUST` be stored as versioned JSON/TypeScript/Markdown data decoupled from UI components, carrying:
- `id`, `version`, `moduleId`, `title`, `prerequisites[]`, `objectives[]`, `assumptions[]`, `sources[]`, `license`, `provenanceTag` (`'deterministic_rule' | 'illustrative' | 'licensed_model_output'`), `reviewStatus` (`'draft' | 'author_verified' | 'externally_reviewed'`), `reviewerId?`, `updatedAt`.
- Every illustrative preflop/postflop chart `MUST` declare: position, effective stack, prior action, ante/rake, sizing assumptions, author, and `reviewStatus`. No LLM-generated questions or grading rubrics may publish without deterministic validation or explicit review.

---

## 6. Assessment, Pedagogy, Practice Opponents & Replay

### 6.1 Three-Tier Assessment & Grading Contract (`R01`) `[NORMATIVE]`
**REQ-ASSESS-01:** Every graded item `MUST` declare exactly one of three assessment kinds. Realized runout outcomes and hidden opponent cards `MUST NEVER` influence decision grades.

```ts
export type AssessmentItem =
  | {
      kind: 'exact';
      itemId: string;
      moduleId: string;
      objectiveIds: string[];
      fixtureId: string;
      expected: unknown;             // Computed/verified by deterministic engine/math
      tolerance?: number;            // e.g., ±1.5 pp for mental pot-odds shortcuts
      criticalTags: string[];        // e.g., ['LEGAL_ACTION', 'DENOMINATOR_OMISSION', 'ODD_CHIP']
      feedbackByError: Record<string, string>;
    }
  | {
      kind: 'rubric';
      itemId: string;
      moduleId: string;
      objectiveIds: string[];
      scenarioId: string;
      assumptions: string[];         // Position, stack, opponent profile, prior action
      acceptedAlternatives: string[];// Multiple equally supported lines receive full credit
      reasoningCriteria: string[];   // Structured reasoning checks (why it works / what it assumes)
      disqualifyingMisconceptions: string[];
      counterfactualVariantId?: string;
      reviewStatus: 'draft' | 'author_verified' | 'externally_reviewed';
      reviewerId?: string;
    }
  | {
      kind: 'modelEV';               // [OPTIONAL — Milestone 4+ ONLY]
      itemId: string;
      moduleId: string;
      scenarioId: string;
      oracleVersion: string;
      modelId: string;               // Explicitly labels the opponent/solver model
      provenance: { source: string; license: string; reviewStatus: 'externally_reviewed' };
      exactMatchKey: string;         // Positions, pot, stacks, rake/ante, actions, board, abstraction
      assumptions: string[];
      actionValues: Record<string, { value: number; standardError?: number }>;
      scope: 'fixedPolicy' | 'validatedNode';
    };
```

- **Rules for `rubric` items:** Equally defensible actions receive equal credit; changing one explicit assumption (e.g., opponent policy) in a counterfactual pair `MUST` yield different feedback.
- **Rules for `[OPTIONAL]` `modelEV` items:** `MUST` never run in Milestones 0–3; `MUST` verify `exactMatchKey` (no nearest-node fallback disguised as exact); `MUST` emit an `inconclusive` band whenever action-value confidence intervals overlap; `MUST` label EV loss by `modelId`; `MUST NOT` compute harmonic blends (`R11`).

### 6.2 Mastery Hypothesis, Diagnostic Placement & Spaced Review
- **REQ-PED-01 — Mastery States (`[UNRESOLVED]` v1 hypothesis, `UD-06`):** Track per-module and per-objective evidence separately: `firstAttemptCorrect`, `unhintedNovelPasses`, `misconceptionCounts`, `lastPracticedAt`, and `delayedRetentionPasses`. Hinted attempts `MUST NOT` count toward independent mastery.
  - *Configurable v1 passing hypothesis (`Demonstrated`):* (1) ≥1 unhinted novel item passed per declared module objective; (2) for `exact` modules, ≥85% accuracy across ≥6 unseen items with 0 unresolved `criticalTags` errors (a critical error triggers targeted remediation plus a **fresh equivalent item**, never a permanent lockout, `R10`); (3) for `rubric` modules, passing all core reasoning criteria plus ≥1 counterfactual variant. Calibrate empirically after Milestone 2 beginner observation.
  - *Timing policy (`R10`):* Response latency may be logged as a purely optional diagnostic metric, `MUST NEVER` fail a learner, penalize accessibility users, or downgrade a spaced-review rating.
- **REQ-PED-02 — Repaired Diagnostic Placement (`R10`):** Optional onboarding choice ("Start from Zero" vs. "Short Placement Check"). Each placement item maps explicitly to specific module IDs (`F01–F07`, `M01–M05`, `S01`). Passing a module's full placement item set marks that module `Placement-Suggested Skip` (still inspectable); failing any item routes directly to that module. No single question may bypass an entire tier, and non-bypassable synthesis modules (`S02–S12`, `R01-intro`) are never auto-bypassed.
- **REQ-PED-03 — Pluggable Spaced Review (`R12`, `UD-07`):** Expose a pure `ReviewScheduler` interface keyed by stable `conceptId` and `reviewType: 'recall' | 'transfer'`.
  - **Milestones 1–3 default (`ExpandingIntervalScheduler`):** Configurable intervals `[1, 3, 7, 21]` days on independent pass; reset/shorten on lapse; zero external dependencies. Explicitly labeled an unvalidated starting schedule.
  - **Milestone 4 `[OPTIONAL]` (`FsrsRecallScheduler`):** Optional `ts-fsrs` adapter strictly for `recall`-type items (hand ranks, combo weights, pot-odds benchmarks), using binary/objective correctness only (no latency or EV-loss conflation), with pinned package version and schema migration tests.

### 6.3 Composable Interactive Widgets (8 Primitives) `[NORMATIVE]`
All widgets share the single deterministic engine, support `guided` (scaffolding + prediction), `assessment` (hints disabled), and `review` (annotated inspection) modes, and respect progressive UI disclosure (only controls relevant to the active concept appear by default, with an optional "Show All Helpers / Glossary" toggle for self-directed learners, `R14`/`R18`):
1. **Best-Five & Showdown Arena** (`F01–F03`) — select winner/split, highlight exact 5 of 7 cards (accepting any tied winning subset), plain-English kicker/counterfeit diff.
2. **Guided Table & Actor Predictor** (`F04–F06`, `S01`) — predict next actor and legal options before action; clear `call` vs. `raise-to` labels; BB default with chip-unit toggle.
3. **Side-Pot & Refund Slicer** (`F07`) — interactive pot layer visualization separating uncalled excess, folded dead money, eligible winners, and clockwise odd-chip award.
4. **Interactive 52-Card Outs & Probability Lab** (`M02–M04`) — tap clean outs (red X-ray on dirty outs), 1-card vs. all-in 2-card toggle, explicit unseen count $U$ and exact vs. shortcut diff.
5. **Actual-Pot Odds & EV Workbench** (`M05–M07`) — canonical $P_{\text{elig}}$ + $C$ denominator animation, scaffold fade (worked → error-only → unhinted), terminal EV and future-betting warning.
6. **Accessible 13×13 Range Painter & Blocker Auditor** (`M01`, `S02–S03`) — 0–100% weights, live baseline `1,326` vs. blocker-adjusted available combos, mobile row/class list + text notation sync.
7. **Contrast Scenario Trainer** (`S04–S12`, `R01`) — side-by-side or sequential counterfactual variants (same board, different ranges/positions/opponents), structured reasoning rubric, outcome-blind grading.
8. **Deterministic Hand Replayer** (`M2+`) — scrub canonical internal events without mutating history, view exact `PlayerObservation` knowable at each decision, optional post-hand X-ray reveal.

### 6.4 Practice Opponents & Internal Replay vs. OHH `[NORMATIVE]`
- **REQ-BOT-01 — Incremental Transparent Opponents (`R13`):**
  - *Milestone 2:* Deterministic scripted opponents for guided/practice hands with documented public-state responses.
  - *Milestone 3:* Simple, documented rule-based public-state profiles (position- and stack-aware) labeled *"Simplified Training Opponent — not human-equivalent or GTO"*.
  - *Milestone 4 `[OPTIONAL]`:* Five-archetype contrast suite (`Nit`, `Calling Station`, `TAG`, `LAG`, `Maniac`) with optional HUD showing explicit definitions: `VPIP = voluntaryPreflopPuts / eligibleDealtHands`, `PFR = preflopRaises / eligibleDealtHands`, `AF = (postflopBets + postflopRaises) / postflopCalls` (explicitly handling `calls === 0` as `∞` or `N/A`), always paired with a sample-size uncertainty badge.
  - **Isolation Contract (`R06`):** Bots receive ONLY `PlayerObservation` + their own bot RNG stream. Mutating hidden opponent hole cards or undealt deck cards while keeping observations and bot RNG fixed `MUST` produce an identical bot decision (`TST-10`).
- **REQ-REPLAY-01 — Internal Event Log vs. Optional OHH (`R17`):**
  - Internal replay relies strictly on a versioned `InternalHandLog` (`schemaVersion`, `rulesetId`, `deckSeed`, `initialSeats`, `events[]`, `terminalStateHash`) guaranteeing bit-identical deterministic replay.
  - Open Hand History JSON (`v1.4.9`) is strictly `[OPTIONAL]` (Milestone 4) as a **public-history exchange codec** validated against the official OHH schema; `SPEC_V2` makes **no claim** of lossless bit-identical round-trip from arbitrary external `.ohh` files, never fabricates hidden/mucked cards, and keeps uploaded histories local unless explicit user consent and privacy policy exist.

---

## 7. Minimal Architecture, Accessibility & Existing-Repository Alignment

### 7.1 Minimal Client-First Architecture (`D04`, `R15`) `[NORMATIVE]`
Use a **single TypeScript web application** (no monorepo tooling, no backend server, no database, no auth, no external solver API, and no LLM dependency in Milestones 0–3). Enforce strict internal directory/import boundaries via TypeScript/ESLint rules:
- `src/domain/` — 100% pure, zero-DOM, zero-`Math.random()` deterministic engine (`cards`, `evaluator`, `betting`, `pots`, `equity`, `math`, `prng`, `rulesets`, `replay`).
- `src/content/` — versioned static curriculum modules, fixtures, glossaries, illustrative ranges, and strategy rubrics with provenance metadata.
- `src/learning/` — assessment graders (`exact`, `rubric`, optional `modelEV`), mastery tracker, misconception tagging, and pluggable `ReviewScheduler`.
- `src/opponents/` — scripted and public-state training opponent policies consuming `PlayerObservation` only.
- `src/workers/` — Web Worker host for non-blocking equity/simulation compute with request IDs, `AbortController`/cancellation, stale-result rejection, and synchronous main-thread fallback for tiny exact tasks/tests.
- `src/storage/` — local-first persistence adapter (IndexedDB/localStorage) with explicit `schemaVersion`, migration runner, JSON export/import, and confirmation-guarded reset.
- `src/features/` & `src/ui/` — accessible presentation components consuming domain APIs (never re-implementing poker legality or math in UI).

### 7.2 Accessibility & Mobile UX Requirements (`R18`) `[NORMATIVE]`
Target **WCAG 2.2 Level AA** (verified by automated checks + manual keyboard/screen-reader testing; never claimed solely from zero axe errors):
- **Viewport & Layout:** Fully usable at `320 CSS px` width with zero compulsory horizontal table scroll.
- **Pointer Targets:** Minimum `24×24 CSS px` (`WCAG 2.5.8` AA) for all interactive controls; design goal `≥44×44 CSS px` (`WCAG 2.5.5` AAA) with `≥8 px` spacing for primary table actions (`Fold`, `Check/Call`, `Bet/Raise`, sizing presets). On viewports `<480 px`, the 13×13 range painter `MUST` provide an accessible row/hand-class list, text strand input, or zoomed-quadrant lens rather than tiny sub-24px grid buttons.
- **Non-Dragging Controls (`WCAG 2.5.7`):** Every bet-sizing slider `MUST` be paired with single-tap presets (`Min`, `1/3`, `1/2`, `3/4`, `Pot`, `All-In`), `−1bb` / `+1bb` steppers, and a labeled numeric input.
- **Non-Color Encoding & Verified Contrast (`WCAG 1.4.1`, `1.4.3`):** Default 4-color deck (with 2-color toggle) where every card pairs rank text with distinct suit glyphs and accessible screen-reader names (e.g., `"Ace of spades"`). Verified light-card ink contrast on `#FFFFFF` `[VALIDATED]`: `♠ #1A1D23` (`16.88:1`), `♥ #C41E3A` (`5.84:1`), `♦ #0052CC` (`6.82:1`), `♣ #137333` (`5.95:1`). Verified grade colors on `#FFFFFF` `[VALIDATED]`: `#137333` (`5.95:1`), `#0F766E` (`5.47:1`), `#B45309` (`5.02:1`), `#C2410C` (`5.18:1`), `#C41E3A` (`5.84:1`). **Dark-surface tokens** (table felt, dark panels) `MUST` be contrast-verified separately (`≥4.5:1` text, `≥3:1` UI components) before release.
- **Keyboard, Focus & Assistive Tech (`WCAG 2.1.1`, `2.4.7`, `2.4.11`, `4.1.3`):** Roving `tabindex` arrow navigation on 13×13 and 52-card grids; visible focus outlines not obscured by sticky headers (`scroll-padding`); optional table hotkeys auto-disabled in inputs; calm `aria-live="polite"` announcements for actor changes, board reveals, and pot updates without flooding screen readers; `prefers-reduced-motion` respected; zero mandatory timers.

### 7.3 Existing Repository Alignment (`TurnRiver` Context) `[VALIDATED]` / `[UNRESOLVED]`
Inspection of the current workspace (`c:\Users\sakana\.gemini\antigravity\scratch\TurnRiver`) confirms it is already a single client-first **React 19 + TypeScript + Vite 8 + Tailwind v4 + `tsx --test`** app deploying statically to GitHub Pages (`src/poker/`, `src/components/`, `src/views/`, `src/store/`, `src/i18n/`, `src/three/`, `src/utils/`).  
Per Review §7 #2 (*"do not rewrite the stack or current working features without a concrete reason"*):
- Existing stack (`React + TS + Vite + Tailwind + tsx`) aligns cleanly with `D04` and requires **no stack rewrite**.
- Existing TurnRiver features not present in Sources A/B—specifically **`zh-CN` bilingual localization** (`src/i18n/`) and **lazy-loaded optional 3D table mode** (`src/three/`)—plus how existing modules (`src/poker/tableEngine.ts`, `evaluator.ts`, `fundamentalsLessons.ts`, `preflopRanges.ts`, `postflopSpots.ts`, `botAi.ts`) map to `SPEC_V2` require explicit owner confirmation (`UD-08`, `UD-10`) before implementation starts.

---

## 8. Incremental Milestones (`M0–M4`) & Reproducible Verification Suite

### 8.1 Scope-Based Solo-Developer Milestones (Not Calendar Promises) `[NORMATIVE]`

| Milestone | Scope & Deliverables | Objective Exit Criteria | Explicitly Deferred |
|---|---|---|---|
| **M0 — Domain Contracts & First Screen** | `digital-nlhe-cash-v1` ruleset; integer `Chips`; `EngineHandState` vs. `PlayerObservation`; `xoshiro256**` + unbiased Fisher-Yates; `evaluateFiveReference` oracle + 7-card adapter; short-BB, reopening, runout, side-pot/odd-chip logic; **one accessible Compare-Two-Hands UI flow**. | `TST-01`..`TST-05`, `TST-10` pass (`2,598,960` 5-card checksum + `7,462` rank classes, 7-card differential check, all 15 fixtures in §3.6, `10,000`-hand property tests, public-view isolation); accessible two-hand comparator works on keyboard & 320px viewport. | Full syllabus, bots, range explorer, FSRS, OHH, backend, WASM. |
| **M1 — First Playable Vertical Slice** | Onboarding (`R01-intro` + placement diagnostic); completed modules **`F01–F06`**; Widgets 1–2 (Best-Five Arena, Guided Table & Actor Predictor); local storage v1 with export/reset; glossary v1 for `F01–F06`. | Beginner can identify winner/best-5, predict next actor, and pick legal actions/amounts on novel unseen hands; `TST-12`–`TST-16` pass for M1 slice; mobile 320px + keyboard + manual screen-reader pass; **zero placeholder lessons marked complete**. | `F07–F08`, math labs, bots, range painter, strategy modules. |
| **M2 — Playable Fundamentals MVP** | **`F07`** (core side pots + reopening reference drill), **`M01–M05`**, **`S01`**; Widgets 3–5 & 8 (Side-Pot Slicer, 52-Card Outs Grid, Pot-Odds Workbench, Internal Replayer); Web Worker equity engine (exact known hands + seeded MC with CI & cancel); scripted practice hands; **first beginner usability observation** (3–5 novices). | All-in/refund/side-pot invariants & exact math fixtures (`TST-06`–`TST-09`, `TST-11`) pass; measured device latency recorded (`R15`); usability observation notes logged and mastery thresholds (`UD-06`) reviewed. | Full range-vs-range, `M06–M07`, `S02–S12`, FSRS, rule bots, charts as oracle. |
| **M3 — Complete Fundamentals** | **`F08`**, **`M06–M07`**, **`S02–S12`**, full **`R01`**; Widgets 6–7 (Accessible 13×13 Range Painter, Contrast Scenario Trainer); documented public-state training bots; all 9 misconception drills; Capstone multi-spot assessment; pluggable expanding-interval review queue; full Glossary. | 100% of `F01–R01` objectives mapped to `author_verified` (or `externally_reviewed`) items and unseen transfer tests; counterfactual rubric tests (`TST-13`) pass; full a11y + measured performance checks pass. | `A01–A03`, `ts-fsrs`, `modelEV`, 5-archetype HUD, OHH, cloud sync, LLM. |
| **M4 — Evidence-Driven Extensions `[OPTIONAL]`** | Only features justified by M2/M3 learner evidence: **`A01–A03`** electives; optional `ts-fsrs` for recall-only concepts; optional 5-archetype bots + sample-size-badged HUD; optional provenance-gated `modelEV` (with exact match + CI); optional OHH `v1.4.9` codec; optional opt-in account sync / tool-gated LLM narration. | Each enabled extension passes its dedicated schema, provenance, privacy, and non-leakage regression gates (`TST-17`, `TST-18`); external domain review completed before public validated claims. | No feature ships solely because Source A or B mentioned it. |

### 8.2 Reproducible Verification & Acceptance Test Catalog `[NORMATIVE]`

| Test ID | Target Layer | Exact Verification Specification & Pass Criterion | Milestone |
|---|---|---|---|
| `TST-01` | Evaluator Oracle | Exhaustively enumerate all `2,598,960` 5-card hands: verify exact 9-category frequency histogram AND exact `7,462` distinct rank classes + explicit ordering tests (wheel, kickers, counterfeits, board plays, suit-permutation & card-order invariance, duplicate rejection). Differentially cross-check 7-card evaluator against `max(21 five-card evals)` across ≥50,000 random + targeted edge hands (plus optional offline `133,784,560` audit script). | M0 |
| `TST-02` | Betting & Reopening | Execute all rules fixtures in §3.6 (`FIX-TDA-49-EX1/1A/1B/2/3A/OPEN-SHORT`, `FIX-SHORT-BB-PRE`, `FIX-SHORT-BB-ALONE`, `FIX-RUNOUT-PENDING`, `FIX-RUNOUT-3WAY`, `FIX-SITTING-OUT`) plus 2/6/9-seat blind rotation, HU order, BB check option, phantom-raise rejection, and out-of-turn/invalid command rejection. | M0 |
| `TST-03` | Pots & Settlement | Execute `FIX-POT-DEAD`, `FIX-POT-CASCADE`, `FIX-POT-ODD`, `FIX-LEDGER-INVALID`, single-survivor refund, multi-winner tie including button, per-street uncalled refund, and idempotent double-settle rejection. | M0 |
| `TST-04` | Stateful Property Suite | Run ≥10,000 randomized 2-to-9-player hands (`fast-check` or deterministic seeded fuzzer) across extreme stacks (`1bb`, `3bb`, `7bb`, `100bb`, `500bb`) and mixed legal/illegal commands asserting: exact safe-integer chip conservation after every event, zero negative stacks, pairwise distinct cards in `0..51`, zero actions by `FOLDED`/`ALL_IN`/`SITTING_OUT`, reopening monotonicity (`R` never shrinks), exact single settlement, and termination (no infinite loop). | M0 |
| `TST-05` | PRNG & Replay | Verify `xoshiro256**` golden vectors, nonzero state initialization, structural unbiased rejection-sampled Fisher-Yates bounds, and bit-identical `InternalHandLog` replay hash across 1,000 hands (chi-square marginal check kept as non-gating diagnostic script). | M0 |
| `TST-06` | Math Reference Fixtures | Verify exact formulas in §4.1: `1,326` combos + blocker counts (`As` → 3 `AA`); `U=47`, `46`, `45` draw hit probabilities; Rule of 2 & Adjusted Rule of 4 error bounds (`max -1.16 pp` at `k=14`); `11.76%` set-or-better; pot odds `P_elig`/`C` vs. `P_prior`/`B` (`1/3` vs `0.33`); terminal EV; pure bluff $\alpha$; conditional `W=61.11`; geometric sizing. | M2 |
| `TST-07` | Equity Exactness & MC | River/turn/flop known-hand exact fixtures (including forced ties and multiway split shares); probabilities sum to 1; seeded MC agrees with exact enumeration within `3×SE` on fixed seeds; impossible/empty ranges throw `ImpossibleRangeError`; preflop class-average never labeled exact. | M2 |
| `TST-08` | Multiway Joint Sampling | Statistical & exact-small-space test confirming joint range sampling weights match $\prod w_j(h_j)$ conditioned on disjointness (detecting sequential-renormalization bias). | M2/M3 |
| `TST-09` | Worker Cancellation & Budget | Rapidly dispatch sequential equity jobs with monotonic `jobId`; assert cancelled/stale worker responses are dropped cleanly; record p50/p95 compute latency and bundle size on target desktop + mobile profiles (`R15`). | M2 |
| `TST-10` | Information Isolation | Mutate undealt deck cards and hidden opponent hole cards while holding `PlayerObservation` and bot RNG fixed: assert bot action, legal actions, and pre-reveal drill grade are **bit-identical** (`R06`). | M0/M2 |
| `TST-11` | Storage & Migration | Verify local persistence round-trip across page reload, schema version migration from `vN` to `vN+1`, JSON backup export/import validation, and confirmation-guarded reset. | M1/M2 |
| `TST-12` | Curriculum Graph & Schema | Validate all 31 module IDs exist, prerequisite DAG is acyclic, every shipped module has objectives/worked example/prediction/unseen assessment/feedback, every generated question has unique valid cards, and every strategic chart/rubric has valid `provenanceTag` + `reviewStatus`. | M1–M3 |
| `TST-13` | Rubric & Counterfactual Validity | Identical public board/hand with two explicitly different opponent policies yields different conditional feedback; equally supported alternatives receive full credit; different future runouts never alter decision grade; no `modelEV` item publishes without `exactMatchKey` and `externally_reviewed` provenance (`R01`). | M3 |
| `TST-14` | E2E Learner Flows | Playwright E2E on desktop and 320px mobile: complete onboarding (`R01-intro`), finish a guided hand, solve an unseen odds drill, reload and resume progress, and review a mistake in replay. | M1–M3 |
| `TST-15` | Accessibility Automated | Playwright + `axe-core` WCAG 2.2 AA scan across light and dark themes (0 critical/serious violations), bounding-box check (`≥24×24px` all controls, `≥44×44px` primary actions), 320px zero-horizontal-overflow check, roving `tabindex` keyboard traversal on grids, and `prefers-reduced-motion` check. | M0–M3 |
| `TST-16` | Accessibility Manual Protocol | Reproducible manual checklist run before each milestone release using NVDA/VoiceOver + keyboard-only: verify announcements for actor turn, board deal, pot update, legal action limits, and range cell selection without live-region spam (`R18`). | M1–M3 |
| `TST-17` | Optional Extensions Gate `[OPTIONAL]` | For M4 features only: `ts-fsrs` deterministic chrono/migration test; OHH `v1.4.9` schema validation & semantic equivalence on public fields; `modelEV` overlapping-CI `inconclusive` test; feature-flag test ensuring zero M4 theory leaks into M1–M3 grading. | M4 |
| `TST-18` | Bot Public-State Telemetry `[OPTIONAL]` | Multi-seed self-play across positions/stacks/boards verifying zero illegal bot commands, accurate VPIP/PFR/AF denominator math (including `calls=0`), and sample-size badge rendering (`R13`). | M3/M4 |

---

## 9. Master Traceability Matrix

### 9.1 Review Findings (`R01`–`R18`) → Requirements, Decisions, Milestones & Tests

| Finding | Severity | Consolidated Requirements | Decisions | Milestones | Verification Tests / Fixtures |
|---|---|---|---|---|---|
| **R01** Missing strategic EV oracle | P0 | `REQ-PROD-05`, `REQ-ASSESS-01` | `D03`, `D10` | M3 (rubric), M4 (`modelEV`) | `TST-13`, `TST-17` |
| **R02** Premature all-in runout | P0 | `REQ-ENG-04` | `D02` | M0 | `FIX-RUNOUT-PENDING`, `FIX-RUNOUT-3WAY`, `FIX-SITTING-OUT`, `TST-02`, `TST-04` |
| **R03** Short big blind contradiction | P0 | `REQ-ENG-01`, `REQ-ENG-03` | `D02` | M0 | `FIX-SHORT-BB-PRE`, `FIX-SHORT-BB-ALONE`, `FIX-TDA-49-OPEN-SHORT`, `TST-02` |
| **R04** Legal actions & house policy | P0 | `REQ-ENG-01`, `REQ-ENG-03` | `D02` | M0 | `TST-02`, `TST-04` |
| **R05** Invalid equity exactness/dispatch | P0 | `REQ-EVAL-02` | `D06` | M2 | `TST-07`, `TST-09` |
| **R06** Multiway sampling & hidden leak | P0 | `REQ-ENG-02`, `REQ-EVAL-03`, `REQ-BOT-01` | `D02`, `D06` | M0 (isolation), M2/M3 (sampling) | `TST-08`, `TST-10` |
| **R07** Pot accounting & dead money | P0 | `REQ-ENG-04`, `REQ-ENG-05` | `D02` | M0 | `FIX-POT-DEAD`, `FIX-POT-CASCADE`, `FIX-POT-ODD`, `FIX-LEDGER-INVALID`, `TST-03`, `TST-04` |
| **R08** Probability, equity & implied odds | P0 | `REQ-MATH-01` | `D09` | M2 (`M02–M05`), M3 (`M06–M07`) | `TST-06` |
| **R09** Hard-coded charts & texture recipes | P0 | `REQ-PROD-05`, `REQ-CONT-01` | `D03`, `D10` | M3 | `TST-12`, `TST-13` |
| **R10** Unvalidated thresholds & placement | P1 | `REQ-PED-01`, `REQ-PED-02` | `D05` | M1–M3 | `TST-12`, `TST-14`, M2 user observation |
| **R11** Harmonic score & premature Glicko-2 | P1 | `REQ-ASSESS-01`, `REQ-PED-01` | `D03`, `D05` | M1–M3 (excluded) | `TST-13` |
| **R12** FSRS vs. strategic reasoning | P1 | `REQ-PED-03` | `D05` | M1–M3 (simple), M4 (optional FSRS) | `TST-11`, `TST-17` |
| **R13** Bot behavior ≠ strategy oracle | P1 | `REQ-BOT-01` | `D04` | M2 (scripted), M3 (rule), M4 (5-arch) | `TST-10`, `TST-18` |
| **R14** Curriculum gaps & overordering | P1 | `REQ-PROD-04`, §5.1–§5.3 | `D01` | M1–M4 | `TST-12` |
| **R15** Architecture vs. vertical slice | P1 | §7.1, `REQ-EVAL-01` | `D04`, `D06` | M0–M2 | `TST-01`, `TST-09` |
| **R16** Verification & shuffle claims | P1 | `REQ-EVAL-01`, `REQ-EVAL-04` | `D06` | M0 | `TST-01`, `TST-04`, `TST-05` |
| **R17** OHH scope & internal replay | P2 | `REQ-REPLAY-01` | `D02`, `D07` | M0/M2 (internal), M4 (OHH) | `TST-05`, `TST-17` |
| **R18** Accessibility & mobile UX | P1 | §7.2 | `D05` | M0–M3 | `TST-15`, `TST-16` |

### 9.2 Curriculum Coverage Traceability Summary

| Module Group | Milestone | Primary Widgets | Primary Verification Tests |
|---|---|---|---|
| `R01-intro`, `F01–F06` | M1 | Widgets 1–2 | `TST-01`, `TST-02`, `TST-11`, `TST-12`, `TST-14`, `TST-15`, `TST-16` |
| `F07`, `M01–M05`, `S01` | M2 | Widgets 3–5, 8 | `TST-03`–`TST-10`, `TST-12`, `TST-14`–`TST-16` |
| `F08`, `M06–M07`, `S02–S12`, `R01` | M3 | Widgets 6–8 | `TST-06`, `TST-08`, `TST-12`–`TST-16`, `TST-18` |
| `A01–A03` `[OPTIONAL]` | M4 | Widgets 2, 6–8 | `TST-12`, `TST-13`, `TST-17`, `TST-18` |

---

## 10. Resolved Decisions Register (`UD-01`–`UD-10`) — Accepted Defaults (2026-12-09)

All blocking decisions below were **accepted with their recommended defaults** on 2026-12-09 (with `UD-10` maintaining parallel `en` + `zh-CN` localization per vertical slice so existing bilingual quality never regresses). Provisional empirical hypotheses (`UD-06`, `UD-07`, `UD-09`) remain explicitly tracked for Milestone 2–4 validation:

| ID | Blocks | Decision Question | Recommended Default (`SPEC_V2`) | Alternative(s) & Trade-Off |
|---|---|---|---|---|
| **UD-01** | M0 | **Short BB Alone vs. Single Remaining Player:** When all other players fold and only SB (50) faces a short all-in BB (40, nominal BB=100), should SB automatically cover 40 with 10 refunded and run out, or be prompted to "complete" to 100 before refund? | Auto-cap call at `max(otherLive.streetCommitted)` (SB covers 40, refund 10, immediate runout). | Require nominal 100 bring-in then refund 60 (adds a pointless click and can cause phantom all-ins if SB has 70). |
| **UD-02** | M0 | **Short Postflop Opening All-In Min-Raise:** With BB=100 and a short postflop opening all-in of 50, is an unacted player's min raise-to `150` (`W + R`, TDA/WSOP/PokerStars) or `100` (some live cash "complete" rooms)? | `150` (`W + R`, consistent with uniform `fullRaiseIncrementR = BB`), with live-room variance noted in `F08`. | `100` ("complete to 1 BB"); introduces a special-case branch diverging from TDA/online conventions. |
| **UD-03** | M0/M1 | **Free-Fold UI Safeguard:** When checking is free (`owed === 0`), should the UI hide `Fold` completely, or show `Fold` behind a confirmation modal (like existing `FreeFoldConfirmModal.tsx`)? | Engine exposes `isFreeFold: true`; UI hides `Fold` in early guided drills (`F01–F06`) and shows confirmation-guarded `Fold` in sandbox practice, explicitly labeled a teaching UI policy. | Always allow one-click free fold (risks accidental beginner clicks); always hide in engine (misstates live-room legality). |
| **UD-04** | M0/M2 | **7-Card Production Evaluator Backend:** Keep/audit existing pure-TS evaluator in `TurnRiver` (`src/poker/evaluator.ts`), adopt `@pokertools/evaluator` inside a dedicated Web Worker, or write a compact zero-dep perfect-hash TS evaluator? | Audit and cross-check existing `src/poker/evaluator.ts` against `evaluateFiveReference` first (`R15`), benchmarking on desktop + mobile before adding any third-party dependency. | Add `@pokertools/evaluator` (extra dependency + non-reentrant static-buffer risk); compile PHE-WASM (premature build complexity). |
| **UD-05** | M0/M2 | **Chip Unit Display Default:** Default table display in Big Blinds (`100 BB`, `2.5 BB` per Source A) with integer minor units (`100 = 1.00 BB`) underneath, or integer chip counts (`10,000` at `50/100`)? | Display BB by default (with one-click toggle to raw integer chips) while storing strictly integer minor units internally. | Raw chips only (harder to generalize stack depth across stakes). |
| **UD-06** | M1/M2 | **v1 Mastery Threshold Calibration:** Accept the provisional v1 `Demonstrated` policy (100% objective coverage on unhinted novel items, ≥85% across ≥6 items on exact modules, 0 unresolved critical errors with fresh re-test, rubric pass on strategy)? | Accept as provisional `[UNRESOLVED]` config parameter and recalibrate empirically after Milestone 2 beginner observation (3–5 users). | Lower threshold (e.g., 80% / 5 items, higher guess-pass risk) or higher threshold (e.g., 90% / 20 items, learner fatigue risk). |
| **UD-07** | M2/M4 | **Spaced Review Engine Timing:** Start with zero-dependency `ExpandingIntervalScheduler` (`[1, 3, 7, 21]` days) behind `ReviewScheduler` interface in M1–M3, deferring `ts-fsrs` to M4 (recall items only)? | Yes — keep M1–M3 zero-dependency and swap in `ts-fsrs` only if M2/M3 usage shows review fatigue on recall items. | Integrate `ts-fsrs` directly in M2 for recall-only items (adds dependency + migration surface earlier, slight gain on large recall decks). |
| **UD-08** | M0 | **Existing `TurnRiver` Repository Migration Strategy:** Evolve the existing `TurnRiver` codebase incrementally in place toward `SPEC_V2` (preserving `zh-CN` i18n and optional lazy 3D table while upgrading engine, curriculum IDs, and grading), or start a clean-room v2 branch/repo? | Evolve `TurnRiver` incrementally in place (preserving working `zh-CN` i18n, lazy 3D table, and Vite/React 19 stack per Review §7 #2), beginning with M0 engine/oracle audit and gap closure. | Clean-room rewrite (loses existing 2D/3D table UI, 62 passing tests, and `zh-CN` localization work). |
| **UD-09** | M3 | **External Poker-Domain Review Gate:** Before public release of M3 strategic rubrics and illustrative ranges (`S02–S12`), how will `externally_reviewed` sign-off be obtained? | Ship beta/internal releases with `reviewStatus: 'author_verified'` and explicit UI provenance badge; schedule independent poker-coach audit before removing beta disclaimer or claiming validated strategy curriculum. | Block M3 internal deployment entirely until an external coach signs off (stalls solo iteration). |
| **UD-10** | M1 | **Static Hosting Routing & Bilingual Scope (`TurnRiver`):** Keep hash/query-safe client routing for GitHub Pages deployment, and confirm whether all 31 `SPEC_V2` modules require parallel `en` + `zh-CN` localization from M1 or `en`-first with `zh-CN` follow-up? | Keep static-host-safe routing (no unconfigured History API 404s); decide bilingual cadence (`en` + `zh-CN` per slice vs. `en`-first) before authoring M1 content files. | History API paths requiring custom host rewrites; uncoordinated ad-hoc translation drift. |
