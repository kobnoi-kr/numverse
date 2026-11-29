# NUMVERSE Dashboard (React)

Player dashboard at `/app`, built with Vite + React. Game play at `/play` stays vanilla.

## Commands

```bash
# from repo root
npm run build:web    # → public/app-dist/
npm run dev:web      # Vite on :5173 (proxies /api /ws to :3000)
```

## Cutover / rollback

- `/app` serves `public/app-dist/index.html` when that build exists
- Rollback: set `REACT_DASHBOARD=0` or open `/app-legacy` (vanilla copy)
