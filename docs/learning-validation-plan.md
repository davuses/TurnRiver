# TurnRiver — Learning Effectiveness Validation Plan

> **Scope & Epistemic Boundary:** Automated unit tests, adversarial policy suites, differential engine tests, and browser E2E checks verify **software correctness, assessment integrity, and usability**. They do **not** empirically prove that a complete beginner will achieve independent recreational poker competence in ten hours. Real-world learning effectiveness requires a controlled study with actual novices.

## 1. Operational Definition of Beginner Competence (Exit Standard)

Target format: **6-handed No-Limit Hold'em cash, 0.5/1 blinds, 100 BB stacks, no ante/rake, play chips** (with varied stack sizes and heads-up rules included in test items). Readiness to wager real money, profitability, or tournament ICM mastery are explicitly **out of scope**.

All six criterion-referenced gates (adapted from Audit §02) are scored independently using **parallel unseen forms** on separate days, with **no charts, hints, automatic odds, opponent style badges, retries, or outcome reveals before commitment**:

| Gate | Sample | Observable Performance | Proposed Pass Threshold |
|---|---|---|---|
| **A · Showdowns** | 12 unseen showdowns | Construct both best 5-card hands, rank them, identify deciding card or split (wheel, two trips, board-only tie, counterfeit, flush kickers, 0/1/2 hole cards). | 11/12 (must include board tie) |
| **B · Action Sequences** | 12 action histories | Post/move button & blinds, deal 3–1–1, track live seats, open/close streets after raises, heads-up BTN=SB exception, legal bet/raise totals, short all-ins & cumulative reopening. | 11/12 & 0 repeated illegal actions |
| **C · Chip Ledgers** | 8 stack/pot ledgers | Amount owed, raise-to vs increment, effective stack, flop SPR, return unmatched chips, retain folded chips, award main & side pots, clockwise odd-chip split. | 7/8 (must include both side pots) |
| **D · Arithmetic** | 10 calculation items | Unknown deck size, clean vs dominated outs, 1-card vs 2-card horizon, equity with ties, break-even call price, terminal Call EV, and horizon traps when future betting exists. | 8/10 (must include both horizon traps; ±2 pp / ±0.5 BB tolerance; exact chip accounting) |
| **E · Strategic Decisions** | 20 unseen spots (6 pre, 8 flop/turn, 6 river) | Opener vs defender, position/stack/texture changes, plausible ranges, value/bluff targets, small-sample caution, and outcome-reversal pairs. Action (0/1) and reasoning (0/1/2) scored separately, plus pre-commit confidence (Low/Med/High). | ≥16/20 defensible actions & ≥14/20 adequate reasons (2/2 on both outcome reversals) |
| **F · Observed Table Play** | 30 live/unassisted hands | Act in turn, manage chips, announce legal amounts, resolve showdowns on an unfamiliar surface, with 10 preselected reasoning probes (≥6 postflop, ≥2 all-in confrontations). | 0 illegal commitments/rescues & ≥8/10 adequate reasons |

## 2. Ten-Hour Active-Learning Pilot Design

1. **Formative Usability Pre-Pilot (n = 5–8 true novices):**
   - Think-aloud sessions on desktop (`1280×800`, `1440×900`) and mobile (`375×812`, `390×844`) in both EN and zh-CN, plus assistive-technology checks (keyboard + screen reader).
   - Fix comprehension and ergonomics failures before starting the comparative pilot.
2. **Randomized Equal-Time Comparative Pilot:**
   - **Arms:** TurnRiver 10-hour guided-to-independent pathway vs. an active control (a credible free poker basics curriculum + equal-time play-chip table practice).
   - **Dose:** 10 active learning hours spread across ≥5 sessions over 7–14 days (idle time logged separately; assessment time reported in addition to instruction).
   - **Screening & Stratification:** Screen out prior Hold'em experience; stratify by prior trick-taking/card-game familiarity and primary device (phone vs laptop).
   - **Blinded Scoring:** Counterbalance parallel forms (Form A vs Form B) at immediate post-test and Day-7 delayed retention test. Strip product branding from written/recorded reasoning responses; have two independent poker educators double-score a 25% subset and report inter-rater agreement (Cohen's κ).

## 3. Primary Endpoint & Decision Rule

- **Primary Endpoint:** Proportion of **all enrolled starters** (intention-to-treat; dropouts and missing Day-7 tests counted as unverified/not passed, with completer sensitivity analysis) passing all six gates (A–F) at **Day 7**.
- **Secondary Metrics:** Per-gate pass rates, immediate vs Day-7 retention drop, active time distribution, assisted-action rate, and high-confidence error rate.
- **Proposed Readiness Gate:** ≥70% of starters passing at Day 7, ≥10 percentage-point advantage over the active control with 95% confidence intervals, and no increase in critical rules errors.
- **Honest Publication Policy:** If rules gates (A–C) pass while multi-street strategic judgment (E–F) lags at 10 hours, publish the narrower verified claim ("rules & basic price literacy") and measure actual time-to-competence for E–F rather than asserting an unverified hour target.
