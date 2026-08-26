---
role: agent-memory
scope: project
---

# Project Memory

Durable long-term project knowledge, architectural decisions, and platform discoveries for **ProjectPort**.

---

## 🏛️ Foundational Architectural Decisions

- **Product Identity:** ProjectPort (`lo-exporter`) is an open-source (MIT Licensed) Manifest V3 Chrome extension.
- **Mission:** One-click, 100% local, high-fidelity export of browser-based application builders (V1: Base44) into structured, runnable local ZIP archives.
- **Tech Stack:** TypeScript 7.x, Vite 8.x, `@crxjs/vite-plugin`.
- **Decoupled Adapter Architecture:**
  - `PlatformAdapter` contract separates platform-specific DOM/runtime scraping from generic export logic.
  - `Base44Adapter` handles all Base44 discovery, file tree extraction, and source retrieval.
  - Generic export engine (`src/engine/`) handles path safety, ZIP archiving, and setup scripts.

---

## 🔒 Security & Privacy Guarantees

- **Zero Cloud Storage / Remote Uploads:** Source code is processed entirely in the browser memory and downloaded directly via `chrome.downloads`.
- **Strict Permission Boundary:** Only `activeTab`, `scripting`, and `downloads` permissions are permitted. `<all_urls>` is prohibited.
- **Legitimate Session Bound:** Operates strictly on files accessible within the user's active browser session. Never circumvents auth or subscription tiers.

---

## 📝 Operating Conventions

- **Micro-Commits Policy:** All agent contributions must be committed atomically using Conventional Commits after passing `npm run typecheck` and build checks.
- **Source Code Preservation:** Never format, transpile, or rewrite exported user code. Preserve raw file fidelity and relative directory structures.
- **Fail-Closed Reporting:** Incomplete exports are clearly marked as partial with an itemized failure log in `.projectport/export-manifest.json`.

---

## 🔬 Platform Spike Discoveries (Base44)

### SPIKE-001 Findings (Confirmed)

#### Editor Technology
- **Base44 uses Monaco Editor** (confirmed via community tools and SDK analysis).
- Monaco models hold full unabridged file content, including lines outside viewport.
- `window.monaco.editor.getModels()` returns all instantiated file models.
- Model URI path gives the file path; `model.getValue()` gives raw content.

#### Extraction Strategy (Multi-Tier, Priority Order)
1. **Tier 1 — Authenticated API / Manifest Interception** (fastest, ~2s): Execute `MAIN` world script to query active project session endpoints using existing browser cookies. Intercept `fetch` calls to `/api/apps/`, `/files`, `/source` endpoints.
2. **Tier 2 — In-Memory React / TanStack Query State** (~1s): Inspect React fiber root, Zustand/Redux stores, or TanStack Query cache for pre-loaded file tree and content data.
3. **Tier 3 — Monaco Editor Models** (instant for loaded files): Enumerate `window.monaco.editor.getModels()` for all opened/buffered files with 100% fidelity.
4. **Tier 4 — DOM Traversal + Click-through** (fallback, 15-45s): Programmatically expand tree items in sidebar to hydrate Monaco models and capture contents.

#### Base44 Project Structure (Canonical)
```text
base44/config.jsonc, base44/entities/*.jsonc, base44/functions/*/entry.ts
base44/.types/types.d.ts, base44/agents/, base44/agent-skills/, base44/connectors/
src/api/base44Client.js, src/components/, src/pages/, src/lib/
package.json, vite.config.js, components.json, index.html, .env.local
```

#### SDK Communication Architecture
- Client communicates over HTTPS REST + WebSockets with `https://base44.app`.
- Auth maintained via HTTP-only session cookies and JWT bearer tokens in localStorage.
- `@base44/vite-plugin` injects visual edit agent, navigation notifier, and HMR notifier when running inside Base44's preview sandbox.

#### Existing Community Exporters (Validated Approaches)
- **`The-habib/Push44`**: Client-side tool using platform APIs to push to GitHub.
- **`uuhyy666/base44-code-downloader`**: MV3 Chrome extension with Monaco Editor fallback and Editor-DOM Recovery Mode — validates our multi-tier approach.

#### Export Availability by Plan
- **Paid (Builder/Pro/Elite):** Official ZIP export button + GitHub sync.
- **Free:** Code editor is accessible in-browser with visible file tree and contents, but official export buttons are locked.

#### Chrome Extension Integration Patterns
- `chrome.scripting.executeScript({ world: 'MAIN' })` for accessing page-owned state.
- Return values must be structured-cloneable (JSON-serializable).
- Dual content script pattern: `MAIN` world for page access + `ISOLATED` world bridge for extension messaging.
- React fiber keys: `__reactFiber$`, `__reactContainer$`, `__reactInternalInstance$`.

---

## 📦 Milestone Implementation Progress

### Milestone 1: Platform Adapter & Extractors (Completed)
- Implemented `PlatformAdapter` interface in `src/adapters/types.ts`.
- Implemented Base44 detector in `src/adapters/base44/detector.ts`.
- Created self-contained MAIN-world extractors in `src/adapters/base44/extractors/`:
  - `get-project-metadata.ts`: Extracts app ID, project name, slug, source URL.
  - `get-file-tree.ts`: Multi-tier tree discovery (Base44 globals -> React fiber / TanStack query cache -> Monaco models -> DOM tree).
  - `get-file-content.ts`: Single file content extraction via Monaco models / state cache.
  - `get-all-monaco-files.ts`: Bulk Monaco model extraction.
- Implemented `Base44Adapter` in `src/adapters/base44/index.ts` connecting background script via `chrome.scripting.executeScript({ world: 'MAIN' })`.

### Milestone 2: Generic Export Engine (Completed)
- Installed `fflate` for browser-native client-side ZIP packaging.
- Implemented `src/engine/path-safety.ts`: Normalization, directory traversal rejection (`../`), absolute path blocking, duplicate canonical path collision detection.
- Implemented `src/engine/hash.ts`: SHA-256 computation using Web Crypto API (`crypto.subtle.digest`).
- Implemented `src/engine/manifest-generator.ts`: Schema v1 `.projectport/export-manifest.json` builder with status/byte counters.
- Implemented `src/engine/setup-generator.ts`: Generates `.projectport/README.md`, `setup.sh`, and `setup.ps1` with environment variable detection (`VITE_*`).
- Implemented `src/engine/zip.ts`: ZIP binary blob compilation using `fflate`.
- Implemented `src/engine/exporter.ts`: Pipeline orchestrator running validation -> hashing -> manifest -> setup helpers -> ZIP packaging -> progress reporting.

### Milestone 3: Popup UI & Download Wiring (Completed)
- Implemented full reactive 6-state UI state machine in `src/popup/main.ts` (`unsupported`, `ready`, `scanning`, `exporting`, `completed`, `completed-with-warnings`, `failed`).
- Added real-time progress bars, phase indicators, file count counters, and active filename monitors via `EXPORT_PROGRESS` broadcasts.
- Implemented cancellation handling with `CANCEL_EXPORT`.
- Wired `chrome.downloads.download` using base64 data URLs for client-side ZIP delivery.
- Added comprehensive styles in `src/shared/styles.css` for stat cards, status badges, progress bars, and alert callouts.

### Milestone 4: Live Testing & Quality Assurance (Next)
- Target: Manual browser testing on live Base44 projects, verifying `.projectport/export-manifest.json` completeness and ZIP file integrity.

