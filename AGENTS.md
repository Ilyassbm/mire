# AGENTS.md — Mire

Mire is a flat, monochrome workspace redesign plugin and companion suite for **Hermes Desktop** (built on Hermes's Classic shell).

## Repository Layout

- `src/css/` — Modular stylesheet layers (`00-tokens.css` … `64-appearance.css`, plus `addons/bots.css`, `addons/owner-rows.css`).
- `src/modules/` — JS runtime modules bundled into `dist/plugin.js` (`00-services.js`, `02-classic-shell.js`, `05-state.js`, `10-appearance.js`, `20-agent-panel.js`, `30-home.js`, `35-usage-limits.js`, `36-clarify-stepper.js`, `37-redesign-thread.js`, `38-draft-cards.js`, `39-thread-ux.js`, `40-redesign-chrome.js`, `43-mire-views.js`, `50-motion.js`).
- `src/machines/` — Pure state machines (`approval-mode`, `disclosure`, `queued`, `scroll`, `session-busy`, `turn`) with zero DOM coupling.
- `extras/desktop-plugins/` — Companion Desktop plugins installed alongside Mire: `bloub-bots`, `bot-panel`, `session-model-icons`, `live-status`, `image-cards`.
- `extras/plugins/` — Companion Python agent plugins (`draft-cards`, `session-model-icons` backend).
- `skin/mire.yaml` — Hermes CLI/TUI monochrome skin.
- `scripts/` — `install-full.mjs` (isolated build + syntax check + live deploy), `doctor.mjs` (DOM hook audit against Hermes source), `release-check.sh` (personal data leak check).
- `test/` — Node built-in unit tests (`*.test.mjs`).

## Essential Commands

```bash
npm run build            # Build dist/plugin.js (local mode)
npm test                 # Run all Node unit tests (must be 100% passing)
sh scripts/release-check.sh  # Verify zero personal info leaks
npm run doctor           # Audit DOM hooks against Hermes Desktop source
npm run install-full     # Build with bots+owner-rows addons, syntax-check all 6 desktop plugins, install live
```

## Architecture & Hard Invariants

1. **Classic Shell Only**: Mire targets Hermes's built-in Classic shell (`hermes.desktop.agentShell.v1 = "false"`), enforced by `src/modules/02-classic-shell.js` and `scripts/install-full.mjs`. Never attempt to restyle or hack Hermes's Portal shell (`data-shell="portal"`). Add new Hermes v1.0+ capabilities via native SDK APIs (`host.openWorkspace`, `host.request`, `host.navigate`, `PALETTE_AREA`).
2. **Hermes Source Is Read-Only**: `~/.hermes/hermes-agent/` may be read for DOM/SDK inspection, never edited.
3. **Hook Naming Discipline**: Prefix all Mire-owned DOM IDs, classes, and attributes with `mg-` / `data-mg-` so `npm run doctor` reports **0 new missing hooks** (only the two pre-existing addon hooks `[data-bloub]` and `[data-model-icon]` are expected).
4. **Navigation Return Safety**: Never navigate blindly to `'/'` (`NEW_CHAT_ROUTE`) when leaving full-page routes (`/artifacts`, `/settings`, `/capabilities`, `/command-center`, `/agents`, etc.) — always return to the tracked active session route (`mvResolveReturnRoute` in `43-mire-views.js`) so active tabs are never replaced with blank chats.
5. **Performance Budget**:
   - Every `MutationObserver` on `document.body` must short-circuit O(1) on streaming prose, `svg[data-bloub]`, `#mf-live`, and leaf nodes (`childElementCount === 0`) before calling `querySelector`.
   - Never attach per-keystroke `requestAnimationFrame` work on typing in the composer.
   - Gate all `setInterval` and `requestAnimationFrame` loops on `!document.hidden` and respect `data-mg-motion="reduced"`.
   - Scope any CSS `:has()` with `:where()` or narrow non-thread containers so streaming tokens never trigger full-document Blink style invalidations. Avoid `contain: layout` on ancestors of `position: sticky` elements.
6. **Privacy & Repo Hygiene**:
   - Never commit personal names, emails, hostnames, tokens, `config.local.json`, `dist/`, or `__pycache__/`.
   - Always run `npm test`, `sh scripts/release-check.sh`, `npm run doctor`, and `npm run install-full` before committing and pushing.
