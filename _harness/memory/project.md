---
role: agent-memory
scope: project
---

# Project Memory

Durable long-term project knowledge, architectural decisions, and platform discoveries for **LoExporter**.

---

## 🏛️ Foundational Architectural Decisions

- **Product Identity:** LoExporter (`lo-exporter`) is an open-source (MIT Licensed) Manifest V3 Chrome extension.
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
  - Resolved in the current worktree: the persistent content script and its host match were removed; page access now occurs only through user-invoked `chrome.scripting.executeScript` calls.
  - Resolved in the current worktree: the options page and `chrome.storage.sync` settings scaffold were removed rather than expanding permissions.
- **Legitimate Session Bound:** Operates strictly on files accessible within the user's active browser session. Never circumvents auth or subscription tiers.
  - ⚠️ **Unresolved tension (highest project risk):** free-tier official export buttons are locked (see Export Availability by Plan below), while the product's primary value is producing an export for users who cannot buy one. The public Base44 Terms of Service page (last updated June 22, 2026, checked during Milestone 4) includes restrictions against automated access/crawling/scraping outside the provided interface and against extracting source code from object code. This is not legal clearance; OD-1 remains blocked on an explicit terms review and product decision before public distribution or live extraction testing.

---

## 📝 Operating Conventions

- **Micro-Commits Policy:** All agent contributions must be committed atomically using Conventional Commits after passing `npm run typecheck` and build checks.
- **Source Code Preservation:** Never format, transpile, or rewrite exported user code. Preserve raw file fidelity and relative directory structures.
- **Fail-Closed Reporting:** Incomplete exports are clearly marked as partial with an itemized failure log in `.loexporter/export-manifest.json`.

---

## 🔬 Platform Spike Discoveries (Base44)

### SPIKE-001 Findings (Confirmed)

#### Editor Technology
- **Base44 uses Monaco Editor** (confirmed via community tools and SDK analysis).
- Monaco models hold full unabridged file content, including lines outside viewport.
- `window.monaco.editor.getModels()` returns all instantiated file models.
- Model URI path gives the file path; `model.getValue()` gives raw content.

#### Extraction Strategy (Multi-Tier, Priority Order)
1. **Tier 1 — Authenticated API / Manifest Interception** (planned, not enabled): Any future request-level strategy must be explicitly validated against policy and remain limited to requests the active page is already authorized to make.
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
- Current injection pattern: production code uses user-invoked `MAIN`-world `executeScript`; no persistent content-script bridge is shipped.
- React fiber keys: `__reactFiber$`, `__reactContainer$`, `__reactInternalInstance$`.

---

## 📦 Milestone Implementation Progress

### Milestone 1: Platform Adapter & Extractors (Completed)
- Implemented `PlatformAdapter` interface in `src/adapters/types.ts`.
- Implemented Base44 detector in `src/adapters/base44/detector.ts`.
- Created self-contained MAIN-world extractors in `src/adapters/base44/extractors/`:
  - `get-project-metadata.ts`: Extracts app ID, project name, slug, source URL.
  - `get-file-tree.ts`: Multi-tier tree discovery (Base44 globals -> React fiber / TanStack query cache -> Monaco models -> DOM tree), including recursive nested-node traversal and broader asset extensions.
  - `get-file-content.ts`: Single file content extraction via Monaco models / state cache, ambiguity protection, DOM click-through hydration, and structured binary data handling.
  - `get-all-monaco-files.ts`: Bulk Monaco model extraction.
  - `hydrate-dom-file-tree.ts`: Best-effort expansion and scrolling for visible collapsed or virtualized DOM trees.
  - Implemented `Base44Adapter` in `src/adapters/base44/index.ts` connecting background script via `chrome.scripting.executeScript({ world: 'MAIN' })`.
  - Adapter now preserves frame context, records the selected extraction method, and rejects ambiguous same-name model matches. Live Base44 completeness is still unverified.

### Milestone 2: Generic Export Engine (Completed)
- Installed `fflate` for browser-native client-side ZIP packaging.
- Implemented `src/engine/path-safety.ts`: Normalization, directory traversal rejection (`../`), absolute path blocking, and duplicate canonical path collision detection. Leading absolute-path evidence is preserved until validation.
- Implemented `src/engine/hash.ts`: SHA-256 computation using Web Crypto API (`crypto.subtle.digest`).
- Implemented `src/engine/manifest-generator.ts`: Schema v1 `.loexporter/export-manifest.json` builder with status/byte counters.
- Implemented `src/engine/setup-generator.ts`: Generates `.loexporter/README.md`, `setup.sh`, and `setup.ps1` with environment variable detection (`VITE_*`).
- Implemented `src/engine/zip.ts`: ZIP binary blob compilation using `fflate`, with duplicate output-key rejection and raw byte support.
- Implemented `src/engine/exporter.ts`: Pipeline orchestrator running validation -> hashing -> manifest -> setup helpers -> ZIP packaging -> progress reporting.
- Added cancellation checks, collision-safe helper directory selection, and credential/query/fragment redaction for manifest source URLs.

### Milestone 3: Popup UI & Download Wiring (Completed)
- Implemented reactive UI state machine in `src/popup/main.ts` with the eight states declared in PRD Section 24 (`unsupported`, `ready`, `scanning`, `exporting`, `cancelled`, `completed`, `completed-with-warnings`, `failed`).
- ⚠️ No `cancelled` state exists in the code **or** in PRD Section 24, so a cancelled export currently renders as "✕ Export Failed". Adding it requires a PRD amendment (defect D-12).
- Added real-time progress bars, phase indicators, file count counters, and active filename monitors via `EXPORT_PROGRESS` broadcasts.
- Implemented cancellation handling with `CANCEL_EXPORT`, scoped active export state, pipeline cancellation checks, and explicit download failure responses.
- Wired `chrome.downloads.download` using base64 data URLs for client-side ZIP delivery. ⚠️ Untested size ceiling — base64 inflates ~33% and holds three concurrent copies in service-worker memory (defect D-14).
- Added comprehensive styles in `src/shared/styles.css` for stat cards, status badges, progress bars, and alert callouts.

### Milestone 4: Live Testing & Quality Assurance (In Progress)
- Code hardening, the initial regression suite, fixture skeleton, and CI workflow are now present. Live Base44 validation and release sign-off remain open.
- A code audit against the PRD produced a severity-ranked defect register (D-01 … D-25) in the test plan. The historical audit identified five silent-data-loss / false-success paths (S1); the current worktree has regression coverage and fixes for those paths, but release evidence remains subject to live gates:
  - D-01 skipped files render as a clean "Export Complete".
  - D-02 validation warnings are computed and plumbed but never rendered.
  - D-03 exact-duplicate discovery drops the file entirely instead of deduping.
  - D-04 nothing fails closed on partial discovery (3-of-200 files exports as "completed-with-warnings").
  - D-05/D-06 case-insensitive and NFC/NFD path collisions overwrite each other on macOS and Windows extraction.
- Decided and implemented test infrastructure: **Vitest + happy-dom** as devDependencies, with `npm test` and `npm run test:watch`. `node --test` was rejected — the codebase uses extensionless relative imports and a CSS import (`src/popup/main.ts:1`) that Node ESM cannot resolve, and the adapter/popup suites need a DOM.
- Fidelity validation no longer depends on a paid account: primary method is a **known-truth project** whose files the tester authored, with official-ZIP diff as confirmation only.
- Completed in the current worktree: dead content/options surfaces removed without permission expansion; S1 engine rules and S2 download/state handling implemented; PRD cancellation and duplicate semantics updated; Vitest/happy-dom/CI, sanitized synthetic fixture corpus, golden tests, performance smoke tests, security coverage, and the reusable `verify:archive` tool added; typecheck, build, and 70-test suite pass. Space 3 live validation confirmed the earlier route-fallback bundle could open the code workspace, discover 110 paths, and read all 110 with zero file failures. The current implementation uses exact DOM child-button interactions only; the page's own handlers perform the route transition. A verifier run against the older downloaded archive found 109 successful and 11 failed records, while the final source-aware archive reports 93/93 successful with native ZIP integrity passing. Remaining execution is phased: (1) resolve terms-of-service and store-policy decisions, (2) real authored-project and binary fidelity, (3) production privacy evidence, (4) performance + 20-project corpus + gate sign-off.
- The detailed defect register, test matrix, traceability tables, and phase gates are in `.kilo/plans/1787768144960-project-status-and-test-plan.md`.
- Exported-project smoke test: `npm run dev` does serve the app on Vite's default port, but Base44's inherited `logLevel: 'error'` hides the URL and missing `VITE_BASE44_APP_BASE_URL` leaves SDK requests without a backend. The exporter now emits a safe root `.env.example` with the app ID/public app origin when discoverable and documents the visible-log override plus default URL.
- The exported-app backend configuration is intentionally deferred until core exporter validation and release-gate work is complete; it is not an active implementation blocker.
- Space Base44 source-aware round-trip consistency is complete: the current archive has 93/93 successful files, and an independent live Monaco hash capture matched all 93 paths by SHA-256 and byte size. This is not an independent authored-source oracle because the project was template-derived. It currently has no entity, backend-function, or binary-asset files, so richer coverage remains pending.

### Policy and Permission Boundary (Not Legal Clearance)
- The implementation boundary remains: inspect only data available to the invoked active tab, never bypass authentication or subscription controls, never call undocumented export-bypass endpoints, never upload project source, and never execute remote code.
- The manifest permission set remains limited to `activeTab`, `scripting`, and `downloads`.
- OD-1 product decision: show a prominent DYOR/use-at-your-own-risk notice, export only projects the user owns or is authorized to access, and retain the no-auth-bypass/no-upload/no-remote-code boundary. This is not legal clearance; Base44 terms review remains a release gate.
- Base44 terms-of-service legal review (OD-1) and Chrome Web Store policy review (OD-2) still require explicit legal/policy sign-off before public distribution.
- Technical policy preparation is complete: official Chrome Program Policies, Privacy Policies, Use of Permissions, and Data Handling pages were reviewed; the manifest is single-purpose with the minimum permissions; the popup discloses active-tab/local-only processing; and `PRIVACY.md` is a draft pending publisher contact and legal/store approval.

### Space 3 Live Structure Findings
- The authenticated project preview route `/apps/<project-id>/editor/preview` redirects to `/editor/workspace/code` after the visible file-editor flow.
- The stable current controls are `data-testid="app-editor-toolbar-actions-menu"`, the submenu item `This page's files`, and the footer action `See all files`.
- The code workspace renders a `Code files` tree with `role="treeitem"`; directories expose `aria-expanded`, and file hierarchy is represented by `aria-level`, not `data-path` attributes.
- Six Monaco models are initially loaded and use `/user-app/<project-id>/editors/<editor-id>/` URI prefixes. The adapter strips that internal prefix.
- Expanding collapsed directories exposed approximately 110 paths, including `base44/entities`, `base44/functions`, `base44/config.jsonc`, `src/**`, and root configuration files.
- The live package metadata contains `@base44/sdk`, `@base44/vite-plugin`, and normal `dev`, `build`, `lint`, `typecheck`, and `preview` scripts. No package-manager field was present.
- Clicking individual tree files hydrates Monaco models. The source-aware extension export has now completed with 93 discovered/93 successful files, and the live Monaco hash comparison matched all 93 paths; no token or source payload was recorded.
