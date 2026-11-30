# BiddyBooSims (3D Dollhouse Edition)

A stylized 3D *Sims*-inspired living dollhouse built with **Vite + TypeScript + Three.js**, featuring a 2-floor cutaway house, moveable furniture on a `0.5m` grid, multi-floor A\* pathfinding with smooth steering, smoothly animated 3D **Kandy & Queen Rani**, and a **Bio-Driven Conversation Generator + Conversation Lab**.

See [Docs/PROJECT_BIBLE.md](Docs/PROJECT_BIBLE.md) for the full cast, house blueprint, and phased roadmap.

## Quick Start

```bash
npm install
npm run dev
```

- **3D Dollhouse**: `http://localhost:5173/`
- **Conversation Lab**: `http://localhost:5173/lab.html`

## Scripts

- `npm run dev` — Start local Vite development server
- `npm test` — Run Vitest unit tests (multi-floor A\*, Build/Move validation, Bio-Driven Dialogue & Canon Validator)
- `npm run build` — Type-check and build static production bundle into `dist/`

## Controls

- **Orbit / Pan / Zoom**: Drag left-mouse / right-mouse / scroll wheel
- **Walk / Interact**: Click any walkable floor tile or furniture piece
- **Floors**: `1` Downstairs • `2` Upstairs • `3` Full Cutaway
- **Build / Move Mode**: `B` toggle • Click furniture to pick up • `R` (or right-click) to rotate `90°` • `Esc` to cancel

## Deployment (GitHub Pages)

Pushing to `main` automatically runs tests, builds `dist/` with relative asset paths (`base: './'`), and publishes via `.github/workflows/deploy-pages.yml`. Enable **Settings → Pages → Source: GitHub Actions** in the GitHub repository.
