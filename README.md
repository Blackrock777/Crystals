# Il Clic Giusto

**Prima di comprare un farmaco online, fai il clic giusto.** A right-click in Chrome (or a paste on the phone) checks a pharmacy site, a link or an ad against the Ministry of Health register of authorised online sellers and the AIFA medicines database, on the device. Nothing is sent anywhere.

Crystals starts from an existing Secondo Clic rehearsal. The code and assets in the initial import predate this repository.

## How the answer is decided

The colour comes only from official facts. Warning phrases ("solo oggi", "spedizione discreta", crypto payments, domain age) are listed as *segnali da notare* and never change it.

| Result | When |
| --- | --- |
| **Non acquistare** (red) | A medicine that AIFA lists as prescription-only (no non-prescription pack exists for that active ingredient) or an unauthorised substance is offered for sale · the EU logo opens another seller's Ministry entry · the address imitates a listed seller (one letter off, an added "-shop", another TLD, look-alike letters from another alphabet) · the address is not in the dated register |
| **Controlli ufficiali superati** (green) | The exact address is in the register **and** its EU logo opens that address's own entry, and no prescription-only medicine is offered |
| **Fermati e verifica** (amber) | Everything else: listed but logo not checked, the link opened a different site, data unavailable, a question rather than an offer |

Findings name the active ingredient, never a trade name. Every result shows the data dates, a message to send to the family, a note for the pharmacist and, when red, a pre-filled report to AIFA. Emergencies: 112.

## Screenshots of ads (AI reads, the law decides)

On the web app, **Carica lo screenshot di un annuncio** takes a screenshot from Instagram, TikTok or WhatsApp.
1. A vision model (Claude, `server/extract.mjs`) transcribes what is visible: text, website addresses, medicine names, pressure phrases. It is told never to judge, and private names and phone numbers are masked.
2. Without an AI key, the server's own text recognition reads it (`server/ocr.mjs`); without a server, text recognition runs on the device.
3. What was read goes into the form, where the person can see and correct it, and then through the same official checks as a pasted message. The model never decides the colour.

**Free and local (recommended):** run a vision model on the same computer with [Ollama](https://ollama.com). No key, no cost, works offline, and the screenshot never leaves the machine.

```bash
brew install ollama && ollama serve          # leave running in its own terminal
ollama pull qwen2.5vl:7b                     # about 6 GB, good at reading text in images
VISION_LOCAL_MODEL=qwen2.5vl:7b npm start    # then open http://localhost:8080
```

Smaller and faster: `qwen2.5vl:3b` or `gemma3:4b`. Any OpenAI-compatible local server works with `VISION_LOCAL_URL` (default `http://localhost:11434/v1`).

**Free in the cloud:** `OPENROUTER_API_KEY=... OPENROUTER_MODEL=<a vision model id ending in :free> npm start`. Free models are rate-limited and may log what they receive, so use made-up screenshots.

**Claude:** the image is sent to the server only to read it and is not stored. Start the server with a key:

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start      # then open http://localhost:8080
```

On Render, set `ANTHROPIC_API_KEY` in the service's environment. Results never show trade names, only active ingredients: a test runs 300 real trade names through the check and fails if any appears.

## Set up on a new laptop

```bash
git clone https://github.com/Blackrock777/Crystals.git && cd Crystals
npm --prefix server ci                 # Node 20+; once
npm run build:extension                # writes build/extension
npm start                              # web app on http://localhost:8080
```

In Chrome: `chrome://extensions` → Developer mode → **Load unpacked** → choose **`build/extension`**. Not the `extension/` folder: that is the source, it has no `manifest.json` and Chrome refuses it on purpose.

**Screenshots on another laptop** need a vision model wherever the server runs. Either open the web app served by the Mac that runs Ollama (`http://<that Mac's IP>:8080`, same Wi-Fi; on macOS allow incoming connections if asked), or install Ollama there too, or use a free OpenRouter key. Without any of these, screenshots are read by text recognition.

For presentations, made-up examples are at `seller-check.html?demo`.

## Chrome extension

```bash
npm run build:extension        # writes build/extension (about 1.6 MB)
```

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `build/extension`. On first install a consent page explains what is read. Then right-click a page, a link, an image or selected text and choose **Verifica con il clic giusto**.

| What you right-click | What it checks |
| --- | --- |
| A page (or the toolbar button) | The address, the visible text and the link behind the EU logo (a link to a Ministry entry is preferred over any image named "logo") |
| A link | Its address, without opening it. A link that hides its real address after an `@` is flagged |
| Selected text | The medicines and warning phrases in it |
| An image | The link around it, or the page address |

Permissions: `activeTab`, `contextMenus`, `scripting`, `storage`. No host permissions: a page is read only after a right-click. The package ships only the check: the slimmed register (no VAT numbers or legal names) and AIFA data (no company names). Source: `extension/` plus the shared files listed in `tools/build-extension.mjs`.

## Phone and web

Serve `dist/` (`python3 -m http.server -d dist 8080`) and open http://localhost:8080/. The same engine runs in the page: paste a link or a message, or share to it from another app (Android share target, `?text=` / `?url=`). **Prova con un esempio inventato** runs four fictional cases with a simulated register. An **A+** button enlarges the text.

## Tests

```bash
npm run test:unit    # engine, seller check, extension capture and package (no browser)
npm test             # everything, including browser tests with the installed Chrome
```

CI runs all of them on every push (`.github/workflows/test.yml`) and uploads the built extension.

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
