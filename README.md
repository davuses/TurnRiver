# TurnRiver — Free Browser Texas Hold'em Club

[Play TurnRiver Live](https://davuses.github.io/TurnRiver/)

**TurnRiver** is a free, zero-signup, play-first Texas Hold'em club that runs 100% in your browser. Sit down in one click against lively bot regulars, spin up a private peer-to-peer room with friends, learn poker through 5 real guided hands, or play 30-second poker puzzles — in both **English** and **Simplified Chinese (`zh-CN`)**.

---

## Highlights

- **Instant Solo Tables (`Play`)**
  - **3 Club Venues:** *Brooklyn Loft* (`10 / 20`), *Tokyo Neon Lounge* (`25 / 50`), and *Monte Carlo Velvet* (`50 / 100`), each with custom backdrops, felt palettes, and local regulars.
  - **5 Game Modes:** *Classic 6-Seat Table*, *Heads-Up Duel*, *City Sprint Cup* (3-player knockout), *Club Championship Cup* (6-player knockout), and *All-In or Fold*.
  - **8 Bot Personalities:** Click any opponent at the table to inspect their style and bio (*Sunny Sam, Tex Torres, Mei Lin, Rico Blaze, Nora Vance, Viktor K., Chloe Park, Ace Sterling*).
  - **2D-First + Optional 3D & Theater Mode:** Fast, crisp 2D felt by default with a one-tap switch to an interactive **Three.js 3D table** (whose felt, lighting, sconces, and LED accents sync automatically to your venue) plus full-viewport **Theater Mode** (`T` / `Esc`) and optional browser **Fullscreen**.
  - **Table & Bot Settings (Persisted Locally):** Customize bot skill (*Relaxed / Balanced / Sharp*), pace (*Natural / Fast / Instant*), **Fast-Fold**, table size (`2 / 3 / 4 / 6-Max`), starting stack (`50 / 100 / 200 BB`), seat rotation lock (*Rotate / Dealer / Big Blind / Cutoff*), **Table Ante** (`0 / 0.1 / 0.25 BB`), **Live Straddle** (`2 BB`), **Run It Twice** dual-board split pots, **Rabbit Hunt** board peek, and custom opponent lineups.
  - **Anti-Anxiety Controls:** Clear chip amounts on every button, optional 1-sentence plain-language Coach Hints, post-hand recaps, 4-color deck toggle, and Web Audio card/chip SFX.
- **Play with Friends (`Friends`)**
  - Serverless peer-to-peer private tables powered by WebRTC (`trystero`) — no accounts or backend server required.
  - Share a `TR-XXXX` room code or direct invite link (`?room=TR-XXXX`), configure venue, seat count, blinds, and optional bot fill, and play with host-authoritative dealing (private hole cards are never leaked before showdown) plus built-in table chat.
- **30-Second Poker Puzzles (`Puzzles`)**
  - 12 untimed, pressure-free poker spots across *Who Wins?*, *Read the Board*, and *What's Your Move?*, plus a rotating **Daily Three** set with instant 1-sentence takeaways and medal tracking.
- **Play-to-Learn Onboarding (`Learn`)**
  - **5 Guided Hands** directly at a live table with bite-sized tips and tap-to-explain popups.
  - Interactive **Hand Rankings Ladder** with 5-card visual examples and a **14-term Quick Poker Words** glossary accessible from anywhere in the app.
- **Bilingual & Offline-Ready**
  - Instant toggle between **English (`en`)** and **Simplified Chinese (`zh-CN`)** (`?lang=en` / `?lang=zh-CN`).
  - Installable Progressive Web App (PWA) with `localStorage` persistence for bankroll, custom table settings, puzzles, and preferences.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons (100% client-side, zero API keys)
- **3D Table:** Three.js (procedural canvas textures, PBR lighting, instanced clay chips, venue-synced room themes)
- **Peer-to-Peer Multiplayer:** `trystero` (WebRTC data channels)
- **Testing & Quality:** Node built-in test runner (`tsx --test`), Playwright E2E, and `@axe-core/playwright` (WCAG 2.2 AA checks)

---

## Local Development

### Prerequisites
- Node.js 22.12+ (Node 24 recommended; matches CI)

### Commands

```bash
# Install dependencies
npm install

# Start development server (http://localhost:3000)
npm run dev

# Type-check with TypeScript (strict mode)
npm run lint

# Run unit & product eval-gate tests
npm test

# Build static production bundle into dist/
npm run build

# Run Playwright E2E + WCAG 2.2 AA accessibility suite
npm run test:e2e

# Preview production build locally
npm run preview

# Remove build output directory
npm run clean
```

---

## Deployment

TurnRiver builds into a pure static Single-Page Application (`dist/`) with relative asset paths (`base: './'`), ready for GitHub Pages or any static host.

### GitHub Pages (Automated via GitHub Actions)
This repository includes `.github/workflows/deploy-pages.yml`.

1. Push to `main`.
2. In your GitHub repo, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The **Deploy TurnRiver to GitHub Pages** workflow runs lint, tests, build, and publishes `dist/` automatically.

---

## Keyboard Shortcuts (Play Table)

| Key | Action |
| :--- | :--- |
| `T` | Toggle full-viewport **Theater Mode** (2D & 3D) |
| `Esc` | Exit Theater Mode |
| `1` – `5` | Switch 3D camera presets (*Hero POV, Broadcast, Top-Down, Pot Close-Up, Rail Shot*) |
| `H` | Show / hide the 3D controls dock |
| `P` | Toggle ambient lounge props (3D) |
| `M` | Mute / unmute table audio SFX (3D) |
