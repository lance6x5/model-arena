<p align="center"><img src="public/logo.svg" alt="Duelbench logo" width="460"></p>

# Duelbench

**Same prompt. Every model. You judge.**

![Visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/model-arena/shield)
![Cost calculator visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/model-arena-cost-calculator/shield)

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Duelbench (repo: `model-arena`) has two parts:

1. **Model arena** (bring your own key): send one prompt, with an optional system prompt, to 2–4 AI models side by side and watch the answers stream in. Each panel shows time to first token, total time, input/output tokens and an estimated cost. Vote blind to build your own leaderboard.
2. **AI API cost calculator** (no key): a separate, crawlable page that compares the cost per request, per day and per month of popular models.

It runs entirely in your browser (React + Vite) and is hosted on GitHub Pages. There is no backend and no account.

- **Live app:** https://lance6x5.github.io/model-arena/
- **Cost calculator:** https://lance6x5.github.io/model-arena/cost-calculator/

## Features

- **2–4 contestants** from Anthropic, OpenAI, Google Gemini, OpenRouter, or a **custom OpenAI-compatible endpoint** (base URL + optional key). Verified suggested models, **Refresh models** to load the models your key can use, or type any model id.
- **Streaming side by side**, a **Stop** button per panel and **Stop all**. Each answer has a **chess clock** (time to first token and total time) that ticks live; the fastest finisher is marked.
- **Key check before you send:** every contestant card shows whether its provider key (or custom endpoint) is ready, with a link to add it.
- **Keyboard shortcut:** Ctrl + Enter (Cmd + Enter on a Mac) checks and sends the round.
- **Per-panel stats:** time to first token, total time, input/output tokens (from each provider's usage report; when a provider doesn't report them they are estimated at about 4 characters per token and marked `~`), and estimated cost from [`/data/pricing.json`](public/data/pricing.json). OpenRouter's own reported cost is used when present and labelled "reported".
- **See exactly what will be sent** before anything leaves your browser: destination host, model, masked key and the full raw request for every contestant.
- **Blind mode:** columns are shuffled and named Model A–D, with provider, model, tokens and cost hidden. Record the result (a win or a draw), then the names are revealed. Results are written in chess notation (1–0, 0–1, ½–½). A local **leaderboard** (standings plus a head-to-head **crosstable**) is built from your blind results.
- **History** of every round in IndexedDB, laid out as a numbered scoresheet, with search, **Rematch** (same prompt, same models), per-comparison or all-at-once **export to JSON or Markdown**.
- **Import prompts from Promptvault** (its JSON export format) and use `{{variables}}`: each variable becomes a fill-in field. Save your own prompts too.
- **Your data:** JSON backup export / import (merge by id) of history and prompts, and "Reset all data" with a typed confirmation (also forgets keys).
- **Cost calculator:** input tokens, output tokens, requests per day, or paste text to estimate tokens; table sorted cheapest first; provider filter; shareable URL (`?in=1000&out=500&rpd=100`); "last updated" date and official pricing links; FAQ; works without JavaScript (the default table is pre-rendered at build time).
- **Install app** button (when your browser supports installing), installable offline-capable PWA, light and dark mode (a walnut-and-ivory chess-tournament look with self-hosted Libre Caslon fonts), mobile-first layout that works at 375px, labelled and keyboard-navigable controls with visible focus and 44 px touch targets.

## Providers and browser (CORS) access

Every request goes straight from your browser to the provider, so each provider must allow cross-origin browser requests. The provider code (request builders, SSE parsers, error mapping, model listing) is reused from [Promptvault](https://lance6x5.github.io/prompt-library/), where it is already verified:

| Provider | Browser access | Notes |
| --- | --- | --- |
| Anthropic | Yes, with the `anthropic-dangerous-direct-browser-access: true` header | Usage from `message_start` / `message_delta`. |
| OpenAI | Yes | Sends `stream_options.include_usage` so the last chunk carries token counts. |
| Google Gemini | Yes | Key in the `x-goog-api-key` header, never in the URL. Usage from `usageMetadata` (thinking tokens counted as output). |
| OpenRouter | Yes | One key, many models. Usage and cost come in the final chunk. |
| Custom (OpenAI-compatible) | Depends on the server | The server must send CORS headers allowing `https://lance6x5.github.io`, and the page's security policy must allow its address (see Security). |

Ollama's native API from Promptvault is not included; point the custom endpoint at Ollama's OpenAI-compatible API instead (`http://localhost:11434/v1`, started with `OLLAMA_ORIGINS=https://lance6x5.github.io`).

## Security

- **Keys are yours and stay in your browser.** By default a key is kept in memory only and cleared when the tab closes. "Remember on this device" is opt-in per provider and stores the key in `localStorage`, with a warning that anyone with access to the browser (including extensions) could read it. **Forget key** and **Forget all keys** remove them. Keys are shown masked (last 4 characters only).
- **Each key is only ever sent to its own provider's API host** (the custom endpoint's key only to the custom base URL's origin). A unit test checks that every provider only contacts its documented host and never carries another provider's key.
- The Anthropic call uses the `anthropic-dangerous-direct-browser-access: true` header, which Anthropic requires for browser (CORS) requests. The risk is that a key used in browser code is visible to that browser; that is acceptable here only because the key is the user's own and is never shipped in the app.
- **Create a dedicated API key with a spending limit** for use in Duelbench. A 4-model round costs up to four requests.
- **Never commit keys or secrets.** There are none in this repo (tests use obviously fake strings like `test-anthropic-not-real-aaaa`). `.gitignore` covers `.env` and `.env.*`.
- Backups and exports never contain API keys.

### Content Security Policy and the custom endpoint (the trade-off)

A strict `connect-src` limits where the page can send data, even if a bug or a compromised dependency tried to. But a user-entered custom base URL can be any host, which a fixed allow-list can't cover. Duelbench solves this with **two builds of the same app**, chosen by URL, instead of loosening the main app:

| Build | URL | `connect-src` |
| --- | --- | --- |
| **Standard (strict)** – the default, linked everywhere | `/model-arena/` and `/model-arena/cost-calculator/` | `'self'`, `https://api.anthropic.com`, `https://api.openai.com`, `https://generativelanguage.googleapis.com`, `https://openrouter.ai`, `http://localhost:*`, `http://127.0.0.1:*`, `https://abacus.jasoncameron.dev` |
| **Open** – only for remote custom endpoints | `/model-arena/open/` (`noindex`) | the strict list **plus `https:`** (any https origin) |

- On the standard build a custom endpoint works only for servers **on your own computer** (localhost / 127.0.0.1, any port: Ollama, LM Studio, llama.cpp…). Allowing local ports doesn't let data leave your machine.
- For a **remote** custom endpoint, Keys & settings explains the block and links to the open build, which shows a warning banner on every page. The open build is the same code; only its policy is looser, so use it only when you need it.
- Both builds share the same origin, so keys, history and settings are shared. The custom base URL is validated: `https://` only (plain `http://` only for localhost), no credentials, query string or fragment.
- Why not one permissive build? It would weaken the protection for everyone, including people who never use a custom endpoint. Why not a fixed list of popular OpenAI-compatible hosts? It would still be wrong for most users and each host would need verifying. The two-build design keeps the default tight and makes the trade-off an explicit, visible choice.
- Scripts load only from the site itself (`script-src 'self'`) on both builds.

## Prices: `/data/pricing.json`

All prices live in **one file**, [`public/data/pricing.json`](public/data/pricing.json) (served at `/model-arena/data/pricing.json`). The arena and the cost calculator both read it; the calculator's default table and "last updated" date are also pre-rendered from it at build time. Nothing else in the code contains a price.

What's in it (last updated **2026-11-27**):

- **Anthropic** – Claude Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5 (including Haiku 5.5's higher price for prompts over 100,000 tokens), from the [official pricing page](https://platform.claude.com/docs/en/about-claude/pricing).
- **OpenAI** – GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Sol, GPT-6.1 Terra, GPT-6 Luna, GPT-5.6 Luna, GPT-4.1 mini and GPT-4o mini (standard tier, prompts up to 272K tokens), from the [official pricing page](https://developers.openai.com/api/docs/pricing).
- **Google Gemini – no prices yet.** The official Gemini API pricing page could not be reached from the build machine on 2026-11-27, so no Gemini prices were verified, and unverified prices are left out rather than guessed. Gemini responses show cost as "n/a" until the file is updated.
- **OpenRouter – no prices listed.** Prices vary by model and route; the arena shows the cost OpenRouter reports for each request instead.

Prices are standard list prices for text input and output. Caching, batch, fast/priority modes, regional pricing and long-context surcharges (other than Haiku 5.5's documented tier) are not included. The page always says to verify with the provider.

### How to update prices

1. Open each provider's `officialPricingUrl` from the file. Only copy prices you can see on the **official** page (not aggregators).
2. Edit `public/data/pricing.json`:
   - prices are **USD per 1 million tokens**: `"input"` and `"output"`;
   - `"id"` must be the exact API model id (that is how the arena matches a response to a price);
   - optional `"tiers": [{ "aboveInputTokens": 100000, "input": 0.5, "output": 2.5 }]` for prices that apply to the whole request when the prompt is longer than the threshold, plus a human-readable `"tierNote"`;
   - set that provider's `"verifiedOn"` and the top-level `"lastUpdated"` to today (`YYYY-MM-DD`);
   - if you can't verify a model, remove it and explain in the provider's `"notes"`.
3. Run `npm test`: `tests/pricing.test.js` validates the file (dates, https links, positive prices, no duplicates, known provider ids).
4. Add a line to `CHANGELOG.md` (a price update is a PATCH release), commit and push. The site redeploys and the service worker picks up the new file.

## Privacy & analytics

Your prompts, responses, history, votes and prompts library are stored only in your browser (IndexedDB and localStorage). A prompt leaves your device **only when you press Send**, and then only to the providers you picked, exactly as shown in the preview. The cost calculator never sends the text you paste anywhere.

The only other outside request is an anonymous visit counter, shown in the footer of the arena and of the cost calculator:

- One anonymous page-load count per browser session, via the open-source [Abacus](https://github.com/JasonLovesDoggo/abacus) counter. Later loads in the same session only read the total. The arena and the calculator have separate counts (`lance6x5.github.io/model-arena` and `lance6x5.github.io/model-arena-cost-calculator`).
- The request is always the same fixed URL. It **never** includes prompts, responses or keys. It is sent without cookies or credentials and with `referrerPolicy: no-referrer`.
- No cookies and no personal data are stored. [Do Not Track](https://developer.mozilla.org/docs/Web/HTTP/Headers/DNT) and [Global Privacy Control](https://globalprivacycontrol.org/) are respected (nothing is counted), and local development is never counted.
- Like any web request, the call reveals your IP address to the counter service.
- The count is approximate (it includes bots and is not unique visitors) and public (see the badges above).

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the app footer, or go to the [Issues page](https://github.com/lance6x5/model-arena/issues):

- [Report a bug](https://github.com/lance6x5/model-arena/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/model-arena/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form. They include only the app version and your browser, never your prompts, responses or keys. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Duelbench follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. saved comparisons, backups or `pricing.json` need migration).
- **MINOR**: new features.
- **PATCH**: bug fixes and price updates.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

```bash
npm install
npm run dev      # dev server at http://localhost:5173/model-arena/ (no CSP in dev)
npm test         # run the Vitest unit tests once
npm run build    # production build into dist/ (arena, open build, cost calculator)
npm run preview  # serve the production build locally
```

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main`, and you can also start it by hand (workflow_dispatch). It installs dependencies with `npm ci`, runs the tests, builds the app and deploys it using `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork the repo under a different name, change `base` in `vite.config.js` (and `start_url`/`scope`/`id` in the PWA manifest, plus the absolute `/model-arena/` links in the three HTML files) to `/<your-repo-name>/`.

## Project structure

```
index.html            arena (strict CSP)
open/index.html       same arena, open CSP for remote custom endpoints (noindex)
cost-calculator/      the AI API cost calculator page (strict CSP, FAQ JSON-LD, own OG image)
public/data/pricing.json   the single price source
public/fonts/         self-hosted Libre Caslon fonts (see THIRD-PARTY-NOTICES.md)
src/
  lib/          pure logic: arena (stats, blind order, leaderboard), pricing (validation + cost
                maths), calcRender, history (comparisons, Promptvault import, backup, Markdown),
                template ({{variables}}), settings, keyStore, preview (what will be sent), csp,
                db (IndexedDB/localStorage), providers/ (Anthropic, OpenAI, Gemini, OpenRouter,
                custom OpenAI-compatible), feedback, visits
  components/   React views: ArenaPage, ContestantPicker, ResponsePanel, SendPreviewDialog,
                HistoryPage, LeaderboardPage, PromptsPage, SettingsPage, KeySlot, DataPage,
                AboutPage, Header, Footer, FeedbackMenu, VisitCounter, StudioCredit, Icons
  calculator/   cost calculator script + styles
  hooks.js      hash routing, pricing loader, parallel streaming runner
  install.js    "Install app" button
tests/          Vitest unit tests (providers + usage parsing + key isolation + CSP, pricing.json
                validation + cost maths, arena stats, leaderboard, crosstable, chess notation, Promptvault import,
                backups/Markdown, settings, send preview, feedback URLs, visit counter)
```

## License

Duelbench is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/model-arena/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party dependencies (React, Vite, vite-plugin-pwa, Vitest) keep their own licenses. The bundled fonts are under the SIL Open Font License 1.1; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Model and provider names are trademarks of their owners; prices are facts copied from the providers' public pricing pages.

## Trademarks

Duelbench and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
