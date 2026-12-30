<div align="center">

  <img src="public/novalude-mark.png" alt="Novalude Logo" width="180" />

  # Novalude

  *A new opening for every story.* **Novalude** (formerly *Chronicle*) — the name blends *nova* + *prelude*: a new opening.

  **The Premier All-in-One Authoring & Publishing Studio for Novelists**

  *Distraction-free writing, dual-view author comments, evidence-first editorial tools, visual narrative timelines, worldbuilding codex, offline neural audio proofreading, book cover designer, and print-ready PDF / EPUB 3 typesetter.*

  [![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
  [![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Web-purple.svg)](#cross-platform--downloads)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178c6.svg)](https://www.typescriptlang.org/)
  [![Tauri](https://img.shields.io/badge/Tauri-v2-24c8db.svg)](https://tauri.app/)
  [![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
  [![Local-First](https://img.shields.io/badge/Storage-Local--First-emerald.svg)](#local-first-storage--optional-ai)

  <br />

  [**Launch Online Studio**](https://pazvanti.github.io/Chronicle/app/) •
  [**Website & Tour**](https://pazvanti.github.io/Chronicle/) •
  [**Get Desktop App on Gumroad**](https://pazvanti.gumroad.com/l/Chronicle)

</div>

<br />

<div align="center">
  <img src="docs/assets/screenshot-editor.png" alt="Novalude Writing Studio Interface" width="100%" style="border-radius: 12px; box-shadow: 0 12px 36px rgba(0,0,0,0.5);" />
</div>

*Note: This software was developed with the assistant of AI. Certain parts of the code have been generated using LLMs. However, the software does not collect any data from the user. The software is open source and free to use. The software is licensed under the AGPL v3 license.*

---

## 🌟 Why Novalude?

Writing a novel shouldn't require juggling four separate paid subscriptions. **Novalude** unifies the entire creative pipeline into one cohesive, distraction-free powerhouse:

* Replaces **Scrivener** with a fast, modern WYSIWYG chapter binder and dual-view author annotations.
* Replaces **Vellum** with publication-ready PDF typesetting and standard EPUB 3 exports.
* Replaces **World Anvil** with an integrated, private Worldbuilding Codex for character psychology and sensory locations.
* Replaces **Plottr / Aeon Timeline** with visual, multi-strand narrative timelines that prevent plot-hole collisions.
* Replaces paid **TTS proofreaders** with private, on-device Kokoro Text-to-Speech voice audio.

### 🛡️ Local-First Storage & Optional AI
* **Zero Telemetry**: Novalude collects no metrics, no trackers, and has no remote database.
* **Optional AI, Disabled by Default**: The Editorial desk offers deterministic Story Check, Threads review, manuscript search, and codex review without a model download. Semantic search requires a separate explicit download of an on-device multilingual E5 model (q8, approximately 135 MB). The local ghostwriter has its own feature and model opt-ins and uses a pinned SmolLM2 model (q8, approximately 140 MB). Threads uses local lexical signals, not a generative language-model review.
* **Local by Default, Optional Cloud Providers**: **Settings → AI** configures the ghostwriter provider: local ONNX, Google Gemini, OpenRouter, or a custom OpenAI-compatible endpoint. Cloud generation requires separate per-provider consent and an exact destination/body acknowledgment for every request. Semantic search and deterministic analysis remain on-device. API keys stay in browser-local storage and are never included in payload previews, `.chronicle` files, WebDAV sync, or publication exports.
* **Review Before Changes**: Deterministic analysis and suggestions never rewrite manuscript prose automatically. Codex entries and timeline events are added only after explicit acceptance. Thread comments require a separate action and an exact source match. Ghostwriter generation requires an exact request-payload acknowledgment, then an editable preview and explicit insertion; it never overwrites prose automatically.
* **No Cloud Lock-in**: Your work is saved in the open `.chronicle` format (a standard ZIP archive containing plain JSON and raw XHTML).
* **Optional Private Sync**: Sync directly to your own self-hosted WebDAV server (Nextcloud, ownCloud, Fastmail) with end-to-end credential storage.

*NOTE: The Website and web-app use SimpleAnalytics to check the number of visitor that are accessing the website. SimpleAnalytics is a privacy-focuse analytics platform. The desktop app doesn't use any analytics. No data related to the way the app is being used, the content that is being written or the user is being collected or stored anywhere.* 

---

## 🚀 Key Features

### ✍️ Distraction-Free Chapter Authoring
* **Modern WYSIWYG Canvas**: Pure, zero-jitter writing experience with customizable typography, margins, and line spacing.
* **Chapter Binder & Splitter**: Reorder chapters with drag-and-drop or split large scenes at cursor position in one click.
* **Live Word Count & Goals**: Track chapter lengths, overall manuscript progress, and daily word targets.

### 💾 Automatic First Save (Desktop)
* **New Book** first opens a dialog for the manuscript name, an immediate-save opt-out, and a choice between the default folder and a one-time custom folder. Confirmed desktop manuscripts are then saved to `Documents\Chronicle` by default. Imports and existing manuscripts are not changed.
* **Settings → Editor → Automatic first save for new manuscripts** configures an optional absolute folder and a filename pattern with `{title}`, `{date}`, `{time}`, and `{unique}` tokens. The default pattern is `{title}-{date}-{time}-{unique}`; a unique suffix is added automatically when `{unique}` is omitted.
* Novalude checks for collisions and exclusively creates the new file, so an existing manuscript is never overwritten. If the first save fails, the manuscript stays open and unsaved with a manual **Save** option. Browser versions require manual **Save** and do not use this desktop directory feature.

### 💬 Dual-View Author Comments
* **Side-by-Side & Inline Highlighting**: Select any passage to attach notes, plot questions, or revision reminders using a 6-color palette.
* **Zero-Leakage Export Guarantee**: All comments and annotations are automatically stripped upon publishing, guaranteeing clean, professional files.

### 🧭 Optional Editorial Desk
* **Story Check**: Deterministic, evidence-linked review of explicit attribute conflicts, shared aliases, and possible timeline overlaps. Findings are review candidates, not automatic corrections.
* **Threads**: Local candidates for explicit promise/setup language without a later matching payoff and configurable consecutive-chapter character absences. Every finding cites its sources; dismissing is non-destructive and comment creation is explicit and duplicate-safe.
* **Manuscript Search**: Exact lexical search plus optional hybrid semantic ranking using a pinned multilingual E5 ONNX model via WebGPU/WASM. Every result links to its source passage.
* **Ghostwriter Providers**: Use the pinned on-device `onnx-community/SmolLM2-135M-Instruct-ONNX` model, or configure Google Gemini, OpenRouter, or your own OpenAI-compatible endpoint in **Settings → AI**. Review the exact destination and body, edit the plain-text preview, then explicitly insert after the current paragraph or at chapter end. Local generation makes no model/runtime network requests after loading.
* **Codex Review**: Extractive character, location, alias, and timeline-event candidates with per-item accept/reject controls.
* **Local Derived Data**: Embeddings remain in local IndexedDB; ghostwriter settings, provider configuration, API keys, and model/runtime caches remain in local browser storage and are excluded from project files and exports. Reports and pending suggestions are session-only unless you explicitly accept them into the project.

### ⏳ Interactive Narrative Timeline Studio
* **Multi-Strand Plotting**: Track main plots, subplots, and character arcs simultaneously.
* **Flexible Timescales**: Zoom from granular hours and days to months and years.
* **Visual Collision Lanes**: Prevent continuity errors and impossible character overlaps before you finish your draft.

<div align="center">
  <img src="docs/assets/screenshot-timeline.png" alt="Novalude Timeline Studio" width="85%" style="border-radius: 10px; margin: 1rem 0;" />
</div>

### 🎼 Musical Studio Foundation
* **Opt-In Musical Mode**: Enable musical planning per manuscript without changing ordinary novels or existing default views.
* **Acts & Chapter Scenes**: Organize acts and assign existing chapters as scenes; chapter text stays in the normal editor and is never duplicated.
* **Musical Numbers**: Name songs or other numbers and link each one to a scene. Deleting a scene detaches its numbers instead of deleting their work.
* **Open Project Persistence**: Optional musical data round-trips through `writer/musical.json` inside `.chronicle`; older projects without that file remain unchanged.

### 📖 Deep Worldbuilding Codex
* **Character Dossiers**: Document archetypes, character arcs, physical appearances, psychological traits, and backstory secrets.
* **Sensory Location Dossiers**: Capture sight, sound, smell, weather, history, hazards, and connected characters for every setting.

<div align="center">
  <img src="docs/assets/screenshot-codex.png" alt="Novalude Codex Studio" width="85%" style="border-radius: 10px; margin: 1rem 0;" />
</div>

### 🎨 Built-In Book Cover Designer
* Craft typography-rich, custom book covers without leaving the app.
* Configure titles, subtitles, author credits, backgrounds, gradients, borders, and decorative emblems with high-resolution export.

### 🎙️ Offline Kokoro TTS Voices
* Listen to your chapters read aloud by state-of-the-art Kokoro TTS voice models running directly on your computer via WebGPU / WASM.
* Catch clunky phrasing, dialogue hitches, and typos without sending a single byte of your story to external servers.

### 🖨️ Publication-Grade Exporters
* **Print PDF**: Automated book formatting with mirror margins, running headers, drop caps, Roman numeral front matter, and proper chapter page breaks.
* **Standard EPUB 3**: Valid, reflowable EPUB files verified for Amazon Kobo, Kindle, and Apple Books.
* **Shunn Manuscript Format (DOCX)**: Formats your manuscript strictly according to the industry-standard William Shunn format for literary agent and editor submissions.
* **Novalude Project (`.chronicle`)**: Comprehensive project backup preserving all drafts, codex dossiers, timelines, musical acts/scenes/numbers, covers, and author comments in an open ZIP package.

---

## 💻 Cross-Platform & Downloads

Novalude is available as both a native standalone desktop app (Windows & macOS) and an in-browser web app:

| Platform | Format | Description | Download / Launch |
| :--- | :--- | :--- | :--- |
| **In-Browser** | Web Studio | Runs client-side in Chrome, Edge, Safari, Firefox | [**Launch Online**](https://pazvanti.github.io/Chronicle/app/) |
| **Desktop App** | Windows (`.exe`) & macOS (`.dmg`) | Standalone desktop app — **Pay What You Want ($0+)** | [**Get on Gumroad**](https://pazvanti.gumroad.com/l/Chronicle) |

> [!TIP]
> The desktop application does not need an installer or administrative rights. Get it on [Gumroad](https://pazvanti.gumroad.com/l/Chronicle) for free or with an optional donation to support open-source software! Open it, and start writing immediately.

---

## 🛠️ Development & Building

### Prerequisites
* [Node.js](https://nodejs.org/) (v18.0.0 or later)
* [npm](https://www.npmjs.com/) (v9 or later)
* [Rust toolchain](https://rustup.rs/) (required only if building the native Tauri desktop app)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/pazvanti/Chronicle.git
cd Chronicle
npm install
```

### 2. Development Mode
Run the in-browser development server with Hot Module Replacement (HMR):
```bash
npm run dev
```

Run the native desktop application in development mode:
```bash
npm run tauri:dev
```

### 3. Production Builds
Build the production web application into `dist/`:
```bash
npm run build
```

Compile the standalone native desktop application (outputs to `src-tauri/target/release/`):
```bash
npm run tauri:build
```

On Windows, build the production web app and **both MSI and NSIS installers** with:
```cmd
build-installers.cmd
```
The script checks Node.js, project dependencies, and Rust/Cargo. Tauri runs the web build once through `beforeBuildCommand`, then creates the native app and installers. The script verifies the installers in `src-tauri/target/release/bundle/msi/` and `src-tauri/target/release/bundle/nsis/`; the portable executable remains in `src-tauri/target/release/Chronicle.exe`. Unlike `npm run tauri:build`, this command does not use `--no-bundle` on Windows.

Compile universal Linux AppImage & packages (glibc 2.35+ compatibility for Ubuntu/Debian/Mint/Fedora via container):
```bash
npm run tauri:build:container
```

Compile the complete GitHub Pages suite (presentation site + online web app + desktop download binaries):
```bash
npm run build:docs:all
```

### 4. Tests
Run the assistant unit tests and production validation:
```bash
npm test
npm run build
npm run lint
```

With the dev server running, `npm run verify:assistant` exercises the editor workflow in Chrome, including Threads evidence, dismissal, duplicate-safe comment/highlight creation, source navigation, and the explicit semantic-model opt-in. `npm run verify:ghostwriter` checks the separate ghostwriter opt-ins, exact payload acknowledgment, editable preview, safe explicit insertion, and local-only generation. Without `SKIP_MODEL_DOWNLOAD=1`, the ghostwriter check downloads the pinned model after its explicit in-browser opt-in and performs real local generation. `npm run verify:ai-settings` checks every provider option and uses an intercepted custom endpoint to prove that saving makes no request, cloud consent is mandatory, API keys stay out of previews, and the POST body exactly matches the acknowledged payload. No real AI provider is contacted by that check. Set `CHROME_PATH` to use a different Chrome/Edge executable, `CHRONICLE_URL` to target another server, or `SKIP_MODEL_DOWNLOAD=1` for the opt-in/privacy workflow without a model download:
```bash
SKIP_MODEL_DOWNLOAD=1 npm run verify:assistant
SKIP_MODEL_DOWNLOAD=1 npm run verify:ghostwriter
npm run verify:ai-settings
```

---

## 📂 Project Architecture

```
Chronicle/
├── docs/                     # GitHub Pages presentation site & live Web Studio
│   ├── app/                  # Compiled in-browser Novalude Web Studio
│   ├── assets/               # High-res showcase screenshots & brand assets
│   ├── downloads/            # Staged standalone desktop binaries (Chronicle.exe)
│   ├── index.html            # Showcase landing page
│   ├── main.js               # Dynamic OS detector & interactive showcase logic
│   └── style.css             # Landing page modern design system
├── public/                   # Static web assets & icons
├── scripts/                  # Build & publishing automation
│   ├── build-docs.js         # Builds in-browser studio into docs/app/
│   ├── build-docs-all.js     # Full suite compiler (web app + desktop binaries)
│   └── build-tauri.js        # Tauri desktop builder (standalone executable staging)
├── src/                      # React + TypeScript core studio application
│   ├── components/
│   │   ├── Assistant/        # Editorial desk, evidence review, ghostwriter & codex suggestions
│   │   ├── Characters/       # Worldbuilding character dossiers & archetypes
│   │   ├── Comments/         # Dual-view author comments & highlight manager
│   │   ├── Cover/            # Graphic book cover studio
│   │   ├── Editor/           # Distraction-free chapter binder & WYSIWYG editor
│   │   ├── Export/           # PDF, EPUB 3, and Shunn manuscript exporters
│   │   ├── Locations/        # Worldbuilding location dossiers & atmosphere
│   │   ├── Musical/          # Musical acts, chapter scenes & linked numbers
│   │   ├── Reader/           # Reader simulation view
│   │   ├── Timeline/         # Narrative timeline studio & collision plotter
│   │   └── TTS/              # Kokoro AI neural audio proofreader
│   ├── services/
│   │   ├── assistant/        # Source indexing, Story Check, search, ghostwriter & provider contracts
│   │   ├── musical/          # Musical model, validation & chapter-scene reconciliation
│   │   └── ...               # Parsers, exporters, WebDAV and other business logic
│   └── themes/               # Signature ModernX and Luminous Glass themes
├── src-tauri/                # Tauri 2 (Rust) native desktop wrapper
│   ├── src/                  # Native Rust application entrypoints
│   ├── Cargo.toml            # Rust dependency definitions
│   └── tauri.conf.json       # Desktop application window & security configurations
└── package.json              # Project scripts & npm dependencies
```

---

## 📄 Open File Format (`.chronicle`)

Novalude believes your stories belong to you forever. A `.chronicle` file is an unencrypted standard ZIP archive that can be opened by any archive utility (7-Zip, PeaZip, Archive Utility):

```
my-novel.chronicle (ZIP)
├── project.json              # Manuscript title, author, and version metadata
├── metadata.json             # EPUB 3 publishing metadata & Dublin Core fields
├── toc.json                  # Table of contents hierarchy
├── manifest.json             # Asset & media item manifest
├── spine.json                # Linear reading order
├── chapters/                 # Individual chapter files in structured JSON
├── writer/                   # Worldbuilding codex, timelines, characters, comments
│   └── musical.json          # Optional musical acts, chapter scenes & numbers
└── assets/                   # Book cover, character portraits, and inline images
```

Musical data is optional and is written only when present, including while the mode is off so your work remains preserved. Projects without `writer/musical.json` load unchanged.

---

## 📜 License

Novalude is proudly free, open-source software licensed under the **GNU Affero General Public License v3 (AGPLv3)**.

You are free to use, modify, and redistribute this software in accordance with the terms of the GNU AGPLv3. See the [LICENSE](LICENSE) file for the full license text.

**Novalude is a modified version of [Chronicle](https://github.com/pazvanti/Chronicle) © Petre Popescu (pazvanti), rebranded and modified in December 2026.** It remains distributed under the same GNU AGPLv3 license, WITHOUT ANY WARRANTY; see the [LICENSE](LICENSE) file for the full terms.

*Note: You retain 100% intellectual property ownership and commercial rights over every book, manuscript, and story you produce using Novalude.*

---

<div align="center">
  <sub>Crafted with passion for novelists, storytellers, and authors everywhere.</sub>
</div>
