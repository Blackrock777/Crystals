# Crystals

Crystals starts from an existing Secondo Clic rehearsal. The code and assets in the initial import predate this repository.

Secondo Clic checks a forwarded medicine offer. Paste a link or the offer text. The checker compares the seller’s exact address with the dated Ministry snapshot and checks the named medicine against the bundled AIFA data. If a page has already opened, add its address from the browser bar. Adding the link behind the EU logo shows which seller’s record it covers.

## Phone and Chrome

Serve the app from this folder with `python3 -m http.server -d dist 8080`. Open [the checker](http://localhost:8080/) and choose **Prova un esempio con un sito inventato** for the four fictional cases. The examples can also run from the local `dist/seller-check.html` file. Real checks use the bundled data when served over HTTP or opened inside the extension. The card gives the source date, separates warning phrases from findings, and lets you share a concise reply.

To load the extension, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select this project’s `dist` folder. Choose **Verifica con Secondo Clic** in the right-click menu.

| What you select | What it checks |
| --- | --- |
| A page or the toolbar button | The open address, visible text, and a possible badge link |
| A link | Its address, without opening the seller |
| Selected text | The medicine and warning phrases in the selection |
| An image | Its linked address or the page address |

The extension hands the result tab a temporary capture stored in Chrome session memory and removes it when opened. The captured text is editable. [Chrome’s temporary tab access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) · [Chrome session storage](https://developer.chrome.com/docs/extensions/reference/api/storage#property-session)

A matching badge confirms which address the entry covers. A confirmed prescription offer or a badge tied to a different address asks the user to stop. A missing entry in the dated copy or a lookalike leaves the seller unverified. For a confirmed prescription offer, the card can open a draft at AIFA’s published reporting address for online sales. [AIFA reporting instructions](https://www.aifa.gov.it/it/contrasto-al-crimine-farmaceutico)

## Beautiful Hack rehearsal · 1 December 2026

Open `dist/rules-practice/index.html` directly in a browser. The exercise works offline, including its Italian read-aloud results. The site homepage links to the exercise. The [one-minute rehearsal guide](docs/beautiful-hack-rehearsal.md) covers the four cases and links to the organizer’s rules.

For the short demo, choose **Sito simile**, open the seller’s claim, then open the simulated register and compare the two addresses. The result explains which address the entry covers and offers a reply to the person who forwarded it. For a real seller, use the [Ministry’s official directory](https://www.salute.gov.it/new/it/banche-dati/elenco-delle-farmacie-e-degli-esercizi-commerciali-autorizzati-al-commercio-line-di/).

This repository contains pre-event preparation. The [Beautiful Hack FAQ](https://go.codemotion.com/beautiful-hack-2026/) requires submitted code and prototypes to be developed during the event. Follow the organizer’s briefing for the event-day submission.

## Research checker

With the site served over HTTP, open [`/checker.html`](http://localhost:8080/checker.html) for the broader prototype. The checker accepts links, text, screenshots, and AIC codes. It cites its sources and can prepare an editable pharmacist note. The bilingual [method page](http://localhost:8080/metodo.html) lists the evidence rules. Legacy shared-check URLs still open the checker.

| Question | Evidence and result |
| --- | --- |
| Is the seller’s address listed? | One exact seller address in the dated Ministry snapshot can produce a green result. The importer normalizes a leading `www.`. A subdomain needs its own entry. An absent entry, multiple addresses, or a redirect to another host asks the reader to verify against the current official list. |
| Is the offer for a prescription-only medicine? | Red requires explicit sale wording and a medicine that the AIFA snapshot identifies as prescription only. This describes the offer. Research wording, a copied logo, VAT discrepancies, lookalike domains, young domains, and payment tactics produce advisory warnings. |
| Does the AIC code identify a pack? | The checker can find an entry or a suspension in its dated AIFA snapshot. An exact code identifies a database record. Ambiguous or conflicting codes, foreign label markers, and dates that have passed require a pharmacist’s review. |
| What can I do next? | Open the official list or prepare a note for a pharmacist or doctor. Emergency guidance directs the reader to 112. |

There is no public observations feed. The observatory URL now opens a retirement notice, and its old API endpoints return 404. Recent checks in the web checker are stored locally on the device and can be cleared there.

## Run locally

The rehearsal needs only the local files. For text and on-device OCR in the wider checker, serve the static files.

```bash
python3 -m http.server -d dist 8080
```

For live page and domain checks and server OCR, use Node 22, matching the Render configuration. Node 20 or later is supported by the server manifest.

```bash
npm run setup
npm start
```

| Variable | Effect |
| --- | --- |
| `PORT` | HTTP port, defaults to 8080 |
| `ANTHROPIC_API_KEY` | Enables the Claude screenshot reader |
| `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` | Enables the OpenRouter reader when Claude is unavailable |
| `TELEGRAM_BOT_TOKEN` | Enables Telegram for private chats |
| `PUBLIC_URL` | Public base URL for the Telegram webhook outside Render |
| `TELEGRAM_MODE` | Explicitly selects `webhook` or `polling` |
| `TRUST_PROXY=1` | Trusts the rightmost forwarded client address if the ingress appends a trusted address |

The full server uses its bundled OCR without a provider key. The web checker can fall back to on-device OCR. Use fictional screenshots when rehearsing. The research checker may transmit a screenshot to its configured reader and fetch the seller’s public website. The standalone rehearsal uses local files and simulated evidence.

[Render configuration](render.yaml) specifies the build, start command, and health check at `/api/status`. The status response includes the deployed commit when Render provides it. Telegram uses the webhook on Render and can poll during local development.

## Verify

```bash
npm test
node tools/eval/run-eval.mjs
node tools/eval/register-eval.mjs
npm run metrics
```

The evaluations use **team-authored text fixtures and generated domains**. They exercise expected rule behavior. Field accuracy and learner improvement require separate evaluation. The [generated measurements](dist/data/metrics.json) report red and amber results separately, include generic-domain controls, and record the data snapshot dates. Browser tests cover the offline rehearsal, accessibility, OCR, and the checker. Server tests cover the Telegram bot, OCR, URL inspection, and rate limiting.

## Data and terms

The [Ministry snapshot](dist/data/register.json) contains 1,467 seller addresses across all 21 Italian regions and autonomous provinces. It records the import date and entry codes. Verify a real address against the current official entry. The [source importer](tools/data/import-register.mjs) merges regional exports with `node tools/data/import-register.mjs --region <name> <export.csv>`. AIFA and Ministry open data build scripts are under [`tools/data/`](tools/data/).

Project-authored software is available under [PolyForm Noncommercial 1.0.0](LICENSE). See the [repository notice](NOTICE.md) for bundled libraries, data, fonts, and rehearsal material.
