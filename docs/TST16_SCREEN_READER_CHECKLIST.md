# TST-16: Manual Screen-Reader & Keyboard-Only Accessibility Protocol

> **Spec Traceability:** `SPEC_V2.md` §7.2, §8.2 (`TST-16`), §9.1 (`R18`)  
> **Companion Automated Gate:** `e2e/accessibility.spec.ts` (`TST-15`, enforced in CI via `.github/workflows/deploy-pages.yml`)

Run this protocol before each milestone release using **NVDA + Firefox/Chrome (Windows)** and/or **VoiceOver + Safari (macOS / iOS)** with **keyboard-only navigation** (no mouse/touch).

---

## 1. Pre-Flight Environment

- [ ] Build and serve the production bundle locally (`npm run build; npm run preview`) or test the live GitHub Pages deployment.
- [ ] Start with a clean `localStorage` state (private window or `localStorage.clear()`).
- [ ] Verify automated `TST-15` suite is green (`npm run test:e2e`).
- [ ] Confirm OS reduced-motion setting (`prefers-reduced-motion: reduce`) disables smooth scrolling and non-essential motion.

---

## 2. Global Shell & Landmarks

1. **Skip Link:** Press `Tab` once on initial load.
   - [ ] "Skip to main content" receives visible focus and announces as a link.
   - [ ] Pressing `Enter` moves focus directly into `<main>`.
2. **Primary Navigation & Route Announcements:**
   - [ ] Tab across top navigation (`Learn`, `Preflop`, `Postflop`, `Odds & EV`, `Hand Reading`, `Bot Arena`, `Leak Tracker`).
   - [ ] Activating a view announces the route change cleanly via the polite status region (`role="status"`) without repeating the full page header.
3. **Bilingual Toggle (`en` ↔ `zh-CN`):**
   - [ ] Activate the language toggle (`中文` / `EN`) with `Enter` or `Space`.
   - [ ] `document.documentElement.lang` updates (`en` ↔ `zh-CN`) and visible headings/labels announce in the selected language.

---

## 3. Curriculum & Interactive Widgets (`/?view=learn`)

1. **Onboarding & Module Rail (`R01-intro`):**
   - [ ] Complete onboarding ("Start from Zero") using keyboard only.
   - [ ] Verify Predict-Before-Reveal and exact assessment items announce feedback via `role="status"` once per submission (no duplicate spam).
2. **13×13 Range Grid (`S02` — `RangePainterWidget`):**
   - [ ] Tab into the `role="grid"` matrix; verify **exactly one** cell enters the tab sequence (`tabindex="0"`).
   - [ ] Use `ArrowRight`, `ArrowLeft`, `ArrowDown`, `ArrowUp` to move focus across combos (`AA`, `AKs`, `AKo`, etc.).
   - [ ] Verify each focused cell announces its combo name and selected/painted state.
   - [ ] Press `Space` or `Enter` to toggle selection and confirm focus stays on the cell without losing context.
3. **Guided Table (`F04`) & Pot Odds Workbench (`M05`):**
   - [ ] Tab through action buttons and inputs; confirm every control has a clear accessible name and visible focus ring.
4. **Deep Hand Review (`A03` — `HandReplayerWidget`):**
   - [ ] Step forward/backward through replay frames with keyboard only and verify action log / OHH inspector updates cleanly.

---

## 4. AI Bot Arena (`/?view=table`)

1. **Table Status & Hand Announcements (No Live-Region Spam):**
   - [ ] Deal/play through a full hand (Preflop → Flop → Turn → River → Showdown).
   - [ ] Verify **actor turn** (`Your Turn (POS)` / `<Bot> acting...`), **board deal**, and **pot updates** are readable and do **not** flood the screen reader with rapid overlapping announcements during bot turns.
2. **Legal Action Controls & Limits:**
   - [ ] On Hero's turn, tab across `Fold`, `Check` / `Call`, `Raise`, sizing presets, and the bet slider.
   - [ ] Verify the slider announces current value, min, and max bet bounds.
   - [ ] When checking is free (`owed === 0`), activating `Fold` opens the confirmation dialog (`FreeFoldConfirmModal`), traps focus inside it, and returns focus cleanly on `Escape` or action.
3. **Decoupled Sheets (`Match Setup` & `Preferences`):**
   - [ ] Open `Match Setup` (`<dialog>`); verify focus moves into the modal, `Tab` cycles inside the dialog, and `Escape` closes it and restores focus to the trigger.
   - [ ] Switch between `Format & Table`, `Opponents & AI`, and `Challenges` tabs via keyboard.
   - [ ] Open `Preferences` (`<dialog>`); toggle a live setting (e.g., 4-Color Deck or Sound) and confirm the current hand is **not** reset.
4. **Theater Mode & HUD Drawer:**
   - [ ] Press `Escape` (outside modals/inputs) or activate the Theater toggle to enter Theater Mode; verify `Exit` and `HUD` controls remain reachable.
   - [ ] On mobile viewport (`≤390px`), open the Theater HUD drawer and confirm focus trap + `Escape` dismissal work cleanly.

---

## 5. Sign-Off Log

| Date | Build / Commit | Assistive Tech & Browser | Result | Notes |
|---|---|---|---|---|
| YYYY-MM-DD | `<sha>` | NVDA + Chrome (Windows) | Pending / Pass | — |
| YYYY-MM-DD | `<sha>` | VoiceOver + Safari (macOS/iOS) | Pending / Pass | — |
