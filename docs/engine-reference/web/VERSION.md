# Web Platform — Version Reference

| Field | Value |
|-------|-------|
| **Runtime** | Modern evergreen browsers (ES2022 baseline) + Node.js 22 LTS for tooling |
| **Language** | TypeScript 5.x (strict) |
| **Build** | Vite (latest 6.x/7.x at scaffold time — pin exact versions in package.json) |
| **Tests** | Vitest (matching Vite major) |
| **Project Pinned** | 2026-07-02 (versions finalized when the monorepo is scaffolded) |
| **LLM Knowledge Cutoff** | January 2026 |

## Knowledge Gap Warning

Low risk compared to game engines: TypeScript, Vite, and Vitest are stable,
well-documented tools within the LLM's training data. When scaffolding, check
current major versions (`npm view vite version`, etc.) rather than assuming;
record the pinned versions here after `package.json` exists.

## Platform Constraints

- Client must build to purely static files (GitHub Pages hosting — no server-side rendering)
- Engine/bot packages target ES2022 with zero runtime dependencies so they can run in browser, Node (CI tests), and a future server unchanged
- Multiplayer transport decision deferred: WebSocket server vs WebRTC P2P (see technical-preferences.md)

## Verified Sources

- TypeScript: https://www.typescriptlang.org/docs/
- Vite: https://vite.dev/guide/
- Vitest: https://vitest.dev/guide/
- GitHub Pages: https://docs.github.com/en/pages
