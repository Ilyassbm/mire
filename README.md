# Mire

> A flat, monochrome workspace redesign for the [Hermes](https://hermes-agent.nousresearch.com/docs) desktop app — featuring direct surface shortcuts, a multi-profile workflow, a redesigned Bot & Group Panel with custom avatars, live [Bloub](https://github.com/jeremy-prt/bloub) animations, Focus Stepper clarifying questions, interactive Draft & Approval Cards, Generative UI, and a compact hover/toggle Usage Limits popover.

Mire ships as desktop plugins and a colour skin that Hermes already knows how to load. Nothing in Hermes itself is edited; remove the installed files and Hermes returns to its default look.

**Design rules:** opaque surfaces separated by hairlines, no blur, no shadows, grayscale chrome, concentric radii, crisp `ease-out` motion (and 0 ms instant `⌘K` palette). Colour appears only on bot avatars, model/service logos, bot-tinted chat accents, and semantic quota/status indicators.

![Mire Home — Bloub bots, pinned group chat, Usage Limits popover](docs/preview-home.jpg)

![Mire Chat — Generative UI board, top scroll fade, and Bot Panel](docs/preview-genui.jpg)

---

## Key features

### 1. Direct global surface shortcuts & hoverable menu (`src/plugin.js`, `src/css/14-surfaces.css`)
Hovering the **Open a surface** button reveals the panel automatically (clicking pins/toggles it), and every entry is reachable directly from anywhere in the app without opening the menu first (bare letters still work while the menu is open). **Home** (`⌃⇧H`) always opens in a fresh tab without replacing your active conversation:

| Surface | macOS | Windows / Linux |
|---|---|---|
| Home | `⌃⇧H` | `Alt+Shift+H` |
| Agent | `⌃⇧P` | `Alt+Shift+P` |
| Bot panel | `⌃⇧I` | `Alt+Shift+I` |
| Browser / Terminal / Files / Diff | `⌃⇧B` `⌃⇧T` `⌃⇧F` `⌃⇧D` | `Alt+Shift+B/T/F/D` |
| Agents / Artifacts / Scheduled jobs / Messaging / Capabilities / Settings | `⌃⇧A` `⌃⇧R` `⌃⇧J` `⌃⇧M` `⌃⇧C` `⌃⇧S` | `Alt+Shift+A/R/J/M/C/S` |

### 2. Multi-profile workflow (`src/modules/28-profiles.js`, `src/modules/30-home.js`, `extras/desktop-plugins/bloub-bots/plugin.js`)
- **Click profile → new conversation tab:** clicking the lead bot (`#bb-hero`) or any bot row in the sidebar opens a fresh empty conversation tab for that profile instead of replacing/reopening its single canonical thread (`Alt+click` keeps Hermes' default open behavior).
- **Home profile picker:** when multiple profiles exist, Home shows a row of profile pills (with real Bloub avatars or custom photos) directly beneath the composer. Switching preserves your draft text, and you can cycle profiles from the keyboard with `⌃⇧←` / `⌃⇧→` (`Alt+Shift+←/→`).
- **Always-visible top chat profile pill (`#bb-pill`):** shown at the top of every conversation tab (including `default` and in both Sessions and Bots modes).
  - **Left-click** toggles the right-hand **Bot Panel**.
  - **Trailing caret, right-click, or `⌃⇧U` (`Alt+Shift+U`)** opens a keyboard-navigable (`↑`/`↓`, `Home`/`End`, `Enter`, `Esc`) profile switcher to launch a new chat tab with another profile in one step.

### 3. Redesigned Bot Panel (`extras/desktop-plugins/bot-panel/plugin.js`)
- Inspired by a clean inspector layout: round top action buttons, centered 76 px real Bloub avatar (or uploaded 256×256 WebP custom photo, synced live across Bot Panel, top pill, sidebar hero, sidebar rows, and Home pills), inline click-to-rename title, live model & skills subtitle, and segmented `Activity | Settings` tabs.
- **Activity tab:**
  - **Work:** quick **Main chat** entry (canonical session), `+ New` button to start a fresh chat with this bot, recent sessions with live running indicators and an `Open` badge on the active session.
  - **Scheduled:** human-readable cron schedules (e.g. `0 9 * * 1-5` → `Weekdays 09:00 · in 3h 20m`) with green pill toggles and inline job creation/removal.
  - **Files:** extracts recently read/edited file paths from the active session transcript (`Hide`/`Show` toggle, click to copy path).
  - **Capabilities overview:** one-click jumps to Model, Skills, Toolsets, MCP servers, and Soul.
- **Settings tab:** Model/Provider, Behaviour (Effort & Fast mode), `SOUL.md` & description, and collapsible Skills / Toolsets / MCP toggle lists.

### 4. Live Bloub animations & pointer gaze (`extras/desktop-plugins/bloub-bots/plugin.js`)
Powered by [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) (MIT):
- **State-driven animations** on live avatars (sidebar hero, bot rows, top chat pill, Bot Panel):
  - `idle` — soft breathing, blinking, gentle eye drift, occasional `wink` / `wide`.
  - `think` — pulsing `thinking` dots → `orbit` → `swirl`.
  - `work` — `play` → `comet` → `orbit` → `burst` → `swirl` → `thinking`.
  - `done` — brief celebratory `swirl` + `wink` when a bot finishes a turn.
  - `notify` — notification badge + attentive look on unread rows.
  - `sleep` / `alert` — sleeping when the gateway is disconnected, alert state on error.
- **Pointer gaze:** large 76 px avatars (`#bb-hero` and Bot Panel) smoothly track your cursor on hover.
- **Low-overhead rendering:** adaptive 24 fps (active/gaze) / 12 fps (idle), `IntersectionObserver` visibility gating (0% CPU offscreen or in background tabs, no per-frame `getBoundingClientRect`), static `still` mode for tiny thumbnails, and full respect for `prefers-reduced-motion` and Monograph's **Motion = Off** setting.

### 5. Compact Usage Limits with hover popover & toggle (`src/modules/35-usage-limits.js`, `src/css/20-sidebar.css`)
- Sits as a **single compact row** directly above the sidebar footer (`Usage` + tightest remaining quota & colour-coded ring, plus reset countdown when critical), so it never crowds your bot/session list even with many connected subscriptions.
- **Hover** reveals a floating popover with every metered subscription (`Claude`, `Nous`, `Codex`, etc.), remaining `%`, progress rings, and `Resets in …` countdowns (pure CSS transition, zero layout shift, scrollable when tall).
- **Click** pins/unpins the popover open (`Esc` or outside click closes it); clicking a provider name or right-clicking opens Settings.
- Automatically deduplicates shared OAuth accounts (e.g. `anthropic` + `claude-subscription-directsdk-experimental`) and discovers quota-bearing accounts across profiles once on startup.

### 6. Group Chats: floating pill, Group Panel, pinning & 2×2 Bloub clusters (`extras/desktop-plugins/bloub-bots/plugin.js`, `extras/desktop-plugins/bot-panel/plugin.js`, `src/css/addons/bots.css`)
- **Minimal floating top pill (`#bb-group-pill`):** replaces the bulky native group header and multi-row member chips with a single centered pill matching `#bb-pill` (group photo / 2×2 Bloub cluster, group title, member count or live working/error status indicator).
- **Right-hand Group Panel (`⌃⇧I` or click `#bb-group-pill`):** shares the exact inspector design of **Bot Panel** — centered 76 px group avatar with built-in customizer (**Bloubs 2×2 cluster**, **colour Badge**, or **uploaded 256×256 WebP photo**), inline click-to-rename title, **Members** cardlist with live status (click any member to insert `@member ` into the room composer), and **Settings** cardlist (**Pin to top** toggle, **Edit group & members**, **Stop round**, **Delete group**).
- **Pin group chats to top:** pinned group chats appear right beside your lead bot in the top pinned strip (`#bb-pinned-bar`) with their 2×2 Bloub cluster or custom photo, keeping the rest of the bot roster intact below.
- **1:1-grade group composer:** two-row Monograph composer with paperclip attach, a group-wide **Approval mode** chip (`Manual` / `Smart` / `Off`, applied across every member bot in one click), quick **`@` mention** picker (`@everyone` or individual bots), group-wide **Reasoning effort** selector, inline **Stop** button during active rounds, right-aligned user bubbles, and framed error/notice cards.

### 7. Chat readability, bubble mode, reading width & Generative UI (`src/css/30-chat.css`, `src/css/addons/bots.css`, `src/modules/10-appearance.js`)
- **Generative UI:** installed and enabled automatically with `./install.sh --full` and `npm run install-full` — lets your bots answer with interactive charts, KPI cards, sortable tables, calculators, forms, checklists, and live dashboards rendered natively inside the chat in full column width and colour fidelity.
- **Top scroll fade mask:** scrolling messages softly fade behind `#bb-pill` and `#bb-group-pill` instead of clipping abruptly.
- **Bubbles vs Editorial (`Settings → Plugins → Monograph → Chat style`):** frame 1:1 assistant replies and group member replies in soft rounded bubbles (`Bubbles`, default), or switch back to prose directly on the canvas (`Editorial`) at any time (also available in the command palette via **Toggle chat style**).
- **Reading width (`Settings → Plugins → Monograph → Reading width`):** choose `Narrow` (`42rem`), `Normal` (`46rem`), or `Wide` (`58rem`) for threads, composer, and Generative UI boards.
- **Bot colour accent (`Settings → Plugins → Monograph → Bot colour accent`):** tints your user message bubbles (with WCAG-computed readable ink, keeping neutral bots like white/gray on a clean dark bubble), active working indicator, and group chat speaker names in each bot's own Bloub colour (also toggleable via **Toggle bot colour accent**).
- **Session history & navigation polish:** every session row in the sidebar and in custom folders displays the owning profile's **Bloub avatar + profile name** instead of the model logo; **`⌥1` … `⌥9`** (`Alt+1`..`Alt+9`) jumps directly to bot 1..9 in roster order; and the **Install connectors** view adds a floating `← Back to chat [Esc]` pill, `Esc` shortcut, and active toggle state on the footer button.
- **Refined reading measure & rhythm:** softer `#e6e6e6` body ink with crisp `#f3f3f3` headings/bold, generous paragraph/list/turn spacing, bottom-aligned Bloub avatars in group chats, and centered muted system notices.

### 8. Clarify Stepper, Draft Cards & Workspace UI Redesigns (`src/modules/36-clarify-stepper.js`, `src/modules/37-redesign-thread.js`, `src/modules/38-draft-cards.js`, `src/modules/39-thread-ux.js`, `src/modules/40-redesign-chrome.js`, `extras/plugins/draft-cards/`)
- **Clarify Focus Stepper (`src/modules/36-clarify-stepper.js`, `src/css/38-clarify.css`):** transforms Hermes' **Ask Clarifying Questions** batches into a single-step-at-a-time Monograph stepper card with a numbered pill bar (live `✓` completion badges in the bot's accent colour), keyboard badge highlighting, automatic advance on single-select answers, `←` / `Next →` / `Confirm ⏎` navigation, full compatibility with Hermes' native keyboard shortcuts, and a compact answered recap rail.
- **Hermes v1.0.0 Portal adaptation (`11-portal-mire.css`, `42-portal-nav.js`):** neutralizes Portal's electric blue tokens, artwork noise veils, and duplicate global nav rail into a flat edge-to-edge single-column Mire workspace — integrating a `Chats · Library · Routines` mini-dock in the Bloub sidebar, `Notifications` & `Settings` in the sidebar footer, a floating top nav bar on full pages (`Esc` returns to Chats), and full Mire monochrome styling for **Library**, **Routines**, **Notifications**, and **Settings**.
- **Mire Thread & Chrome Redesigns (`39-redesign-thread.css`, `52-redesign-chrome.css`, `37-redesign-thread.js`, `40-redesign-chrome.js`):**
  - **Tool Approval Cards:** Focus Card layout with collapsible command details, one-click copy, and a direct **Toujours** (*Always allow*) pill alongside Reject / Session / Run.
  - **Linear Precision Tab Bar:** crisp 24 px inset tabs (`6px` radius) showing each conversation's owning bot micro-Bloub, live working pulse, and amber waiting badge.
  - **Code Blocks, Diffs & Markdown Tables:** Hairline Studio header with language pill, line count, **Wrap**, **Fold/Unfold**, **Copy**, and one-click **CSV / MD** export on tables.
  - **Artifacts, Composer Attachments, Thinking & Delegate:** dock attachment pills with extension badges, compact artifact cards, and collapsible 1-line Thinking/Delegate capsules expanding into 2-column sub-agent cards.
  - **Instant `⌘K` Command Palette, Model Picker & Floating Overlays:** 0 ms instant Command Palette with unified 12 px shell (no input focus ring), provider logos aligned on the left of every model row, pinnable **★ Favorites** quick chips, and opaque Mire floating pills for `⌘F` Find Bar and notifications.
- **Draft & Approval Cards:** when a bot drafts outgoing X/Twitter posts, LinkedIn posts, emails, invoices, actions, Slack messages, or DMs inside a fenced ```` ```drafts ```` JSON block, Monograph renders them as a **horizontal snap-scroll carousel of review cards** directly in the thread — with platform icon, author & `@handle`, live character count (`280` for X), inline **Edit**, one-click **Copy**, and **Discard** / **Post (or Send / Approve)** pill buttons tinted with the active bot's Bloub colour.
- **Session profile filter bar:** one-click Bloub pills at the top of the Sessions sidebar to filter conversations by profile (`All`, `Branco`, `Preto`, `Dex`, etc.).
- **Live `@mention` autocomplete in group chats:** typing `@` in a group composer opens a keyboard-navigable (`↑`/`↓`, `Enter`/`Tab`, `Esc`) Bloub member picker right above the input.
- **Floating `↓ Latest` jump pill, global `Working / Waiting` status pill, `Queued` prompt badge, Markdown export & "What's new":** quick return to the bottom of long threads, a top-bar pill (hidden at rest) showing active bots or pending approvals with one-click jump, clear `Queued` badge on pending turns, and Command Palette actions for **Export conversation as Markdown** (copies + downloads `.md`), **Cycle theme (Dark / Light / System)**, and **What's new in Monograph**.

### 9. Performance & developer tooling
- Eliminated idle DOM churn and forced synchronous layouts across `bloub-bots`, `bot-panel`, and `35-usage-limits.js` (memoized render signatures, cached SVG sizes and scroll containers, single `<style id="bp-styles">` injection outside React render, background query polling disabled).
- Added `npm run install-full` (`scripts/install-full.mjs`) to build the full add-on bundle (`bots` + `owner-rows`), syntax-check all three plugins, and hot-reload install them in-place into `~/.hermes/desktop-plugins/`.
- Added unit tests in `test/profiles.test.mjs` and `test/usage-limits.test.mjs`.

---

## Install

### Before you start

1. **Install Hermes Agent and the Hermes desktop app:** follow the official guide at <https://hermes-agent.nousresearch.com/docs>.
2. **Open the desktop app once** so `~/.hermes` is created.
3. **Install Node.js 18 or later** (`node -v`).

### Install (complete look)

```sh
git clone https://github.com/Ilyassbm/mire.git
cd mire
./install.sh --full
```

`--full` installs Mire with its add-ons (`bots`, `owner-rows`), the companion plugins in `extras/` (`bloub-bots`, `bot-panel`, model icons, live status, context ring, etc.), enables the `mire` skin, and hides tool calls. Restart Hermes once afterwards so the Python plugins load.

For subsequent updates while working on the repo, you can rebuild and hot-install `mire`, `bloub-bots`, and `bot-panel` in one command:

```sh
npm run install-full
```

Plain `./install.sh` installs Mire alone without changing Hermes settings; enable the skin with:

```sh
hermes config set display.skin mire
```

### Update & Uninstall

```sh
# Update
git pull
./install.sh --full

# Uninstall
./install.sh --uninstall
```

`install.sh` keeps backups of replaced files in `$HERMES_HOME/mire-install/previous/` (and initial originals in `original/`). Uninstall restores originals cleanly.

---

## Core workspace foundations

- **Shell & top-left corner** (`src/css/10-shell.css`, `src/css/12-corner.css`): flat opaque fields, hairlines, repositioned search/filter/new-session controls, Electron drag-region fixes.
- **Sidebar** (`src/css/20-sidebar.css`, `src/modules/25-session-marks.js`): profile Bloub + name badges per session row, shimmer + spinner for running sessions, unread dot.
- **Home & Agent surfaces** (`src/modules/30-home.js`, `src/modules/20-agent-panel.js`): greeting with custom name/avatar, quick actions, synced pinned/recent sessions, and right-hand Agent trace/todo/sub-agent panel.
- **Turns & queued prompts** (`src/css/33-turns.css`, `src/plugin.js`, `src/machines/`): collapsible turn work summary (`Worked for … · N tool calls`), thinking rail, compaction note, scroll-stable folding, stale live-copy hiding, and queued prompt bubbles.
- **Prompt box** (`src/css/40-composer.css`, `src/css/41-effort.css`): hairline composer, vendor logos, effort slider with model brand colour, approval mode chip, paperclip attach button.
- **Appearance settings** (`src/modules/10-appearance.js`): Name, Picture, Greeting, Tool calls (`shown`/`hidden`), Thinking (`live`/`hidden`), Theme (`dark`/`light`/`system`), Density (`comfortable`/`compact`), Chat style (`bubbles`/`editorial`), Reading width (`narrow`/`normal`/`wide`), Bot colour accent (`on`/`off`), and Motion (`on`/`off`), stored per machine without editing Hermes' config.

---

## Source layout

| Path | What |
|---|---|
| `src/plugin.js` | Plugin core: stylesheet injection, settings, surfaces menu & global shortcuts, corner, turn fold |
| `src/modules/NN-name.js` | Feature modules joined in name order (`00-services`, `05-state`, `10-appearance`, `20-agent-panel`, `25-session-marks`, `28-profiles`, `30-home`, `35-usage-limits`, `50-motion`) |
| `src/machines/` | Pure state machines (`approval-mode`, `disclosure`, `queued`, `scroll`, `session-busy`, `turn`) |
| `src/css/NN-name.css` | Modular stylesheet joined in name order (`00-tokens.css` holds design tokens) |
| `src/css/addons/` | Optional add-on stylesheets (`bots.css`, `owner-rows.css`) enabled by `--full` or `config.local.json` |
| `extras/desktop-plugins/` | Companion desktop plugins including `bloub-bots` and `bot-panel` |
| `skin/mire.yaml` | Monochrome colour skin and first-paint veil |
| `build.mjs` | Zero-dependency bundler producing `dist/plugin.js` |
| `install.sh` | Release installer / uninstaller |
| `scripts/` | `install-full.mjs`, `doctor.mjs`, `release-check.sh`, and dev probes |
| `test/` | Unit tests (`npm test`) |
| `rig/` | End-to-end Playwright test rig against a sandboxed Hermes |

---

## Development & checks

```sh
node build.mjs                 # build dist/plugin.js (with config.local.json if present)
node build.mjs --release       # clean release build
npm test                       # run unit tests (state machines, profiles, usage limits)
npm run install-full           # build full add-ons + syntax-check + hot-install 3 plugins
node scripts/doctor.mjs        # verify DOM/CSS hooks against Hermes desktop source
sh scripts/release-check.sh    # verify no personal paths/names/IDs leak into builds
```

---

## Credits & Licence

- **Origin:** This project started as a fork of [machina-exm/monograph](https://github.com/machina-exm/monograph) (MIT) and continues independently with extended multi-profile, group chat, Bloub animation, Draft Card, and Generative UI capabilities.
- **Bloub avatar engine:** [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) by Jérémy Perret (MIT).
- **Model logos (`src/logos/*.svg`):** `@lobehub/icons-static-svg` (MIT).
- **Service logos (`src/logos/services/`):** Simple Icons (CC0-1.0) and respective vendor marks (`services/index.json`).
- **Composer paperclip icon:** Lucide (ISC).

Monograph's own code and styles are licensed under the MIT Licence — see [LICENSE](LICENSE).
