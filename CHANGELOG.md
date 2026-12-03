# Changelog

All notable changes to Duelbench are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-02

### Security
- Fixed GHSA-g3hv-75wg-m249 (minimatch, build tooling only): the precache glob used by vite-plugin-pwa / workbox-build now resolves to glob 14.0.7 with minimatch 11.0.10 via npm `overrides` (glob 11 does not work with minimatch 11, so glob itself is lifted).
- The glob upgrade also clears GHSA-3g3m-2fjr-6pw4 (glob) and GHSA-ghv9-86vm-4v8m (cross-spawn, no longer installed); `npm audit` reports 0 vulnerabilities.
- Build tooling floors raised to vite ^7.3.8 and vite-plugin-pwa ^1.3.0. No runtime dependency changes; nothing in the shipped app changes apart from the version number.

## [1.0.0] - 2026-11-27

### Added

- **Model arena** (bring your own key): one prompt plus an optional system prompt sent to 2–4 models side by side with streaming, a Stop button per panel and Stop all.
- Providers: Anthropic (direct browser access), OpenAI, Google Gemini, OpenRouter, and a custom OpenAI-compatible endpoint (base URL + optional key). Provider code reused from Promptvault, extended to read token usage from each provider's stream.
- Per-panel time to first token, total time, input/output tokens (provider-reported, or estimated and marked `~`) and estimated cost from `/data/pricing.json`; OpenRouter's reported cost when present.
- "Check what will be sent" preview for every request (host, model, masked key, raw request).
- Blind mode with shuffled Model A–D columns, voting (including ties), reveal, and a local win/loss leaderboard.
- History in IndexedDB with search and JSON / Markdown export; full JSON backup import/export; Reset all data.
- Import prompts from Promptvault's JSON export format; `{{variables}}` become fill-in fields; save your own prompts.
- **AI API cost calculator** at `/cost-calculator/` (no key): input/output tokens, requests per day or pasted text; cost per request, day and month; provider filter; shareable URL; FAQ with FAQPage JSON-LD; its own OG image; table pre-rendered at build time.
- `/data/pricing.json`: single price source with `lastUpdated` and an official pricing URL per provider; verified Anthropic and OpenAI prices (Gemini and OpenRouter intentionally left unpriced).
- Two builds: the standard build with a strict Content Security Policy and an "open" build at `/open/` that also allows any https origin for remote custom endpoints.
- In-app feedback (pre-filled GitHub issue forms), issue templates, CONTRIBUTING.md.
- Anonymous Abacus visit counter on the arena and the cost calculator (Do Not Track / Global Privacy Control respected).
- "Install app" button, installable offline-capable PWA, light/dark mode, Duelbench logo and icons.
- Silverlight DevTech studio credit and PolyForm Noncommercial 1.0.0 license.
