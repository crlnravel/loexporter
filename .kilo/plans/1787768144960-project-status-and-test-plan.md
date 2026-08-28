# LoExporter Project Status and Test Plan

Milestone 4 — Live Testing and Quality Assurance.

This document is the handoff for Milestone 4. It is organized as:
baseline → defect register → open decisions → test infrastructure → test suites
→ traceability → execution phases → release gate.

Every test item has an ID. Every suite has exit criteria. Every defect has a
severity. Nothing in this plan is "verify and see."

---

## 1. Baseline

- Branch: `main`. Last recorded baseline commit: `f7ec24b` (`test: add fixture and release validation coverage`).
- Commit history: three implementation milestones, then documentation/branding work.
- `_harness/memory/project.md` records Milestones 1-3 complete and Milestone 4 in progress.
- `package.json:7-25` now provides `build`, `dev`, `preview`, `typecheck`, `test`, `test:watch`, and `verify:archive`, with a Node `>=24` engine requirement.
- Vitest and happy-dom are installed as devDependencies; the current suite contains engine, adapter, popup utility, manifest, download, fixture, performance, and security tests.
- `npm run typecheck`, `npm test`, and `npm run build` pass on the current worktree (verified). The current suite passes 70 tests across 18 files.
- Toolchain present: Node v24.14.0, TypeScript 7.x, Vite 8.x, `@crxjs/vite-plugin`, `fflate`, Vitest 4.x, and happy-dom. CI now exists at `.github/workflows/ci.yml`.
- Fixture directory skeleton and a sanitized capture procedure exist under `fixtures/`.
- Worktree is dirty with post-`f7ec24b` verifier/security/progress-document updates; these changes are pending the next implementation commit.
- Exported-project smoke test: `npm run dev` does serve the app on Vite's default local port, but the inherited `logLevel: 'error'` hides the `Local:` banner and missing `VITE_BASE44_APP_BASE_URL` leaves SDK requests without a backend. The current exporter now generates a root `.env.example` with the non-secret app ID and any safe public Base44 origin it can discover, and setup instructions print `http://localhost:5173/` plus the `-- --logLevel info` override.
- This exported-app backend configuration is intentionally deferred while core exporter validation and release-gate work are completed; it is not part of the current active implementation scope.
- The archive verifier reports the latest downloaded Base44 ZIP as structurally valid with `109` successful and `11` failed records. Its source-directory comparison exposed the expected stale-export prefix/content mismatches, so that archive must not be used as evidence against the current adapter.
- Real authored-project fidelity is now verified in Space Base44: the source-aware archive contains 93 discovered/93 successful files, and a live Monaco hash capture matched all 93 paths by SHA-256 and byte size with no missing files or mismatches. The project currently has no entity, backend-function, or binary-asset files, so those coverage gates remain open.

---

## 2. Implemented

- Manifest V3 structure with popup and service worker, using only `activeTab`/`scripting`/`downloads` permissions (`src/manifest.ts:1-17`). Dead content-script and options entry points have been removed.
- Platform adapter contract plus Base44 adapter: metadata extraction, file-tree discovery, Monaco model discovery, file reads, project validation (`src/adapters/types.ts`, `src/adapters/base44/index.ts`).
- Generic export engine: path validation, SHA-256 hashing, manifest generation, setup helper generation, ZIP creation, progress callbacks (`src/engine/exporter.ts`).
- Popup state machine, progress handling, cancellation request, download trigger (`src/popup/main.ts`, `src/background.ts`).
- Local-only ZIP assembly; no upload path exists anywhere in the codebase (`src/engine/zip.ts`).

## 3. Implemented Since Audit

These are already fixed. Phase 3 adds tests that **lock them in as regressions**; it does not re-fix them.

| Fix | Location | Guarding test |
| --- | --- | --- |
| Path normalization preserves leading-slash evidence so absolute/UNC paths are rejected rather than silently relativized | `src/engine/path-safety.ts` | ENG-01 |
| Canonical duplicate collisions fail every colliding record; ZIP rejects duplicate output keys | `src/engine/exporter.ts`, `src/engine/zip.ts` | ENG-04, ENG-05 |
| Cancellation scoped to the active job and checked through the pipeline; download failure returns an explicit failed response | `src/background.ts`, `src/engine/exporter.ts` | INT-05, INT-08 |
| Manifest source URLs stripped of credentials, query, fragment; helper directory collision-avoidance; setup docs follow the chosen directory | `src/engine/manifest-generator.ts`, `src/engine/exporter.ts`, `src/engine/setup-generator.ts` | ENG-08, ENG-11 |
| Base44 discovery recurses nested global tree nodes, best-effort expands/scrolls DOM trees, preserves frame context, records strategy, rejects ambiguous same-name Monaco matches | `src/adapters/base44/extractors/*`, `src/adapters/base44/index.ts` | ADP-02, ADP-03 |
| Binary reads accept structured raw bytes and same-origin asset responses instead of UTF-8 encoding arbitrary binary | `src/adapters/base44/extractors/get-file-content.ts` | ADP-07 |

---

## 4. Defect Register

Severity: **S1** = launch blocker (silent data loss or false success). **S2** = runtime/scale correctness. **S3** = permissions/privacy. **S4** = incomplete or dead scaffold.

### S1 — Silent data loss and false success

| ID | Defect | Evidence | Fix + test |
| --- | --- | --- | --- |
| D-01 | Skipped files render as a clean success. `hasFailures` is computed from `summary.failed` only, so a project with skipped records shows "✓ Export Complete!" | `src/popup/main.ts:346` | `completed` requires `failed === 0 && skipped === 0`; otherwise `completed-with-warnings`. INT-01 |
| D-02 | Validation warnings are computed, plumbed into popup state, and never rendered by any case branch. PRD 16 requires duplicate collisions be surfaced to the user. | built `src/background.ts:380-383`, stored `src/popup/main.ts:353`, never read | Render all warnings in both completed states. INT-02 |
| D-03 | Exact-duplicate discovery destroys the file. Discovery-time map overwrite loses one copy; the pipeline then fails *both* records, so the file is dropped from the ZIP entirely. | `src/background.ts:356`, `src/engine/exporter.ts:166-170` | Decided semantics: identical path + identical content bytes dedupes to one entry; differing content is an integrity error that fails both. ENG-04 |
| D-04 | Nothing fails closed on partial discovery. `success = succeeded > 0`, and `validateProject` emits warnings only (its sole error is zero files). A Base44 UI change that breaks discovery packages 3 of 200 files as "completed-with-warnings" — with those warnings invisible per D-02. This is PRD OQ-009. | `src/engine/exporter.ts:304`, `src/adapters/base44/index.ts:380-425` | Minimum-viability gate: fail the export when neither `package.json` nor `base44/config.jsonc` is present, or when the success ratio falls below threshold. ENG-12, ADP-08 |
| D-05 | Case-insensitive path collisions are undetected. `src/Button.tsx` and `src/button.tsx` are distinct ZIP entries that **overwrite each other on macOS and Windows extraction**. Most likely real-world data-loss bug in the codebase. | `src/engine/path-safety.ts:114-135` compares byte-exact canonical paths | Case-folded collision detection. ENG-02 |
| D-06 | Unicode NFC/NFD collisions are undetected (`café.ts` in two normalizations collides on macOS). | same | Normalize to NFC before collision comparison. ENG-02 |
| D-07 | Windows-illegal entry names are not rejected or remapped: `: * ? " < > \|`, reserved devices (`CON`, `NUL`, `AUX`, `PRN`, `COM1`, `LPT1`), trailing dots/spaces, paths over `MAX_PATH` 260. Whole entries fail to extract on Windows. | `src/engine/path-safety.ts:36-70` | Reject or explicitly remap with a manifest record. ENG-03 |
| D-08 | Manifest summary has no reconciliation invariant. `discovered = files.length` while status counters are tallied separately, so a `pending` record makes them disagree silently. | `src/engine/manifest-generator.ts` | Assert `discovered === succeeded + failed + skipped`; fail closed on mismatch. ENG-09 |
| D-09 | `a/./b` is rejected as unsafe rather than normalized, because `normalizePath` strips only a *leading* `./`. A legitimate path becomes a failed record. | `src/engine/path-safety.ts:20-22` vs `:59` | Collapse interior `.` segments during normalization. ENG-01 |

### S2 — MV3 runtime and scale

| ID | Defect | Evidence | Fix + test |
| --- | --- | --- | --- |
| D-10 | Service-worker lifetime is unaccounted for. The entire export runs inside one `onMessage` handler awaiting `sendResponse`, with no persisted state, while the Tier-4 click-through path is budgeted at 15-45s. | `src/background.ts:257-470` | Persist export state (`chrome.storage.session`); survive or explicitly recover from SW termination. INT-06 |
| D-11 | Closing the popup mid-export loses the result. The `START_EXPORT` promise is the sole holder of the outcome; on reopen the popup resets to `ready`, and the progress listener is gated on `state === 'exporting'` so a running export is invisible. Clicking Export again swaps `activeExport` and **silently cancels the first job**. | `src/popup/main.ts:341,395,403`, `src/background.ts:278-280` | Rehydrate popup state from persisted export state on open; reject a concurrent start instead of silently superseding. INT-03, INT-04 |
| D-12 | Cancellation is indistinguishable from failure. Background throws a plain `Error` (string-matched, not the `ExportCancelledError` that exists), and the popup renders it under "✕ Export Failed". `cancelExport()` never updates the UI, so the spinner keeps spinning after the click. | `src/background.ts:293,340`, `src/engine/exporter.ts:22`, `src/popup/main.ts:359,381-389` | Add a `cancelled` UI state and a typed cancellation response. **Requires a PRD 24 amendment** — the PRD state union has no `cancelled` member either. INT-05 |
| D-13 | Cancellation during ZIP assembly is physically impossible: `zipSync` blocks the service worker, so progress freezes and `CANCEL_EXPORT` cannot be dispatched. | `src/engine/zip.ts:42` | Switch to fflate's async `zip()`, or declare ZIP assembly non-cancellable and make the UI say so. Decision required, not discovery. INT-05, PERF-03 |
| D-14 | The `data:` URL download path has an untested ceiling: base64 inflates ~33% and holds three concurrent copies in SW memory (bytes, binary string, base64 URL), against Chrome URL-length limits. | `src/background.ts:418-419` | Establish the ceiling empirically; pre-decide the fallback (offscreen document + `URL.createObjectURL`). PERF-02 |
| D-15 | Download completion is never observed. There is no `chrome.downloads.onChanged` listener, so an `interrupted` download *after* a `downloadId` is returned — or a user-cancelled `saveAs` dialog — still reports success. | `src/background.ts:421-441` | Listen for terminal download state before reporting success. INT-08 |

### S3 — Permissions and privacy

| ID | Defect | Evidence | Fix + test |
| --- | --- | --- | --- |
| D-16 | A declared content script contradicts the activeTab-only guarantee. `*://app.base44.com/*` injects on **every** Base44 page load with no user invocation; `*://` also permits plaintext `http://`. Reviewers read a match pattern as standing host access. | `src/manifest.ts:16-21` vs `_harness/memory/project.md` permission boundary | See D-17 — removing the script removes this. SEC-04 |
| D-17 | The content script is a stub that fabricates success: it answers `EXTRACT_METADATA`, `EXTRACT_FILE_TREE`, `EXTRACT_FILE_CONTENT`, and `EXTRACT_ALL_MONACO` with `{ success: true, data: { acknowledged: true } }` and no payload. Nothing calls it — the adapter uses `chrome.scripting.executeScript`. | `src/content/index.ts:50-91` | **Delete the content script and its manifest match.** Resolves D-16, the dead code, and the false-success surface in one commit. SEC-04 |
| D-18 | HTML injection impact is broader than script execution. MV3 CSP blocks inline handlers, but injected `<img src="https://attacker/">` produces an **outbound request from a product whose footer reads "100% Local Browser Export"**, plus phishing links and layout takeover. `title="${fileLabel}"` is an *attribute* context needing different escaping from text nodes. | `src/popup/main.ts:110-111,155,183,228,256` | Escape by context, or build DOM nodes instead of `innerHTML`. SEC-03 |
| D-19 | Error strings are an unbounded, unsanitized passthrough from Base44 into both the manifest and popup `innerHTML`. `manifest-generator.ts` correctly allowlists metadata field-by-field but does not apply that discipline to file records. | `src/popup/main.ts:228`, `src/engine/manifest-generator.ts` | Truncate and redact error text; extend the allowlist pattern to `ExportedFileRecord`. SEC-02, SEC-03 |
| D-20 | No `.env.local` / secrets-in-ZIP policy. The canonical Base44 structure includes `.env.local`; PRD B44-004 forbids retrieving secret *values* while permitting variable names. Current behavior on a real `.env.local` is undefined. | PRD B44-004, `_harness/memory/project.md` canonical structure | Decide: export with an explicit warning, or omit with a manifest `skipped` record. SEC-05 |

### S4 — Incomplete or scaffold-only

| ID | Defect | Evidence | Resolution |
| --- | --- | --- | --- |
| D-21 | Options page is dead and broken. It calls `chrome.storage.sync` with no `storage` permission (throws at runtime), and `exportFormat: "json" \| "csv"` is meaningless for a ZIP exporter. `enabled` is unused by the export flow. | `src/shared/settings.ts:1,14` vs `src/manifest.ts:15` | **Delete the options page and settings module.** Policy already decides this: the permitted permission set is `activeTab`/`scripting`/`downloads`, so adding `storage` is out of bounds and a broken user-visible surface cannot ship. SEC-04 |
| D-22 | Detection is URL-only in production. `detectBase44` runs in the service worker where `typeof document === 'undefined'`, so DOM markers never execute; any `*.base44.com` URL reaches the export flow, and detection failure is indistinguishable from "unsupported". | `src/adapters/base44/detector.ts:43-61` | Add project-identifier/file-tree confirmation and a distinct detection-failure state. ADP-01, INT-09 |
| D-23 | Setup helpers do not inspect existing package scripts or package manager, and do not report `@base44/sdk` / `@base44/vite-plugin` detection. | `src/engine/setup-generator.ts:117-153,198-224` | Implement and test. ENG-10 |
| D-24 | Probes (`tree-probe`, `editor-probe`, `network-probe`) are diagnostic-only. | `tools/base44-probes/` | Confirm no production path invokes them and no persistent source logging occurs. SEC-06 |
| D-25 | Helper-directory name chosen at runtime is never shown to the user, so a collision-renamed directory is misreported. | `src/popup/main.ts:182-185` renders a hardcoded `.loexporter/` string | Render `helperDirectory` from the response. INT-02 |

---

## 4.1 Current Implementation Checkpoint

- D-01 through D-09 have code changes and regression coverage in the current worktree: popup completion classification, warning rendering utilities, content-aware duplicate handling, minimum-viability validation, case/NFC/Windows collision protection, status reconciliation, and interior-dot normalization.
- D-10 through D-15 have implementation work in place: IndexedDB-backed export-state recovery, concurrent-start rejection, a distinct `cancelled` UI state with the PRD amendment, asynchronous ZIP compression, a 50 MB data-URL limit, and terminal download-state observation. Full MV3 browser integration coverage remains pending.
- D-16, D-17, and D-21 were resolved by removing the persistent content script, its manifest match, the options page, and the unused settings module without adding permissions.
- D-18, D-19, D-22, D-23, D-24, and D-25 have partial implementation coverage: escaped popup utility rendering, bounded manifest errors, multi-signal project detection, package-manager/Base44 dependency reporting, diagnostic probes moved outside `src/`, and helper-directory response plumbing. Browser-level assertions remain pending.
- D-20 is resolved conservatively in code: secret-bearing `.env` files are skipped and safe example files remain eligible. The behavior is recorded in PRD B44-004 and OD-7.
- Test infrastructure is implemented with Vitest 4, happy-dom, fixture directories, a capture procedure, and CI. The current suite passes 70 tests across 18 files.
- The six fixture categories now contain sanitized synthetic known-truth snapshots and golden exporter tests. Real authored-project captures remain a separate pending gate.
- Static security coverage now verifies message sender/context validation, permission boundaries, secret-file policy, popup escaping, and no route mutation. Performance smoke tests cover the PRD's 50-file and 200-file targets; real browser/network evidence remains pending.
- `scripts/verify-export.mjs` and `npm run verify:archive` now provide reusable post-export manifest/hash/source-directory verification. Native extractor compatibility and an independent authored-source comparison remain pending.
- The source-aware follow-up archive is independently verified: `npm run verify:archive` reports `93` discovered, `93` successful, `0` failed, and `0` skipped; a live Monaco capture independently matched all `93` path/hash/size pairs. This is a live round-trip consistency result, not an independent authored-source oracle.
- The follow-up exposed and fixed a second Base44 URI shape, `user-app/<project-id>/...` without an editor segment. The final archive after that fix reports `93` discovered, `93` successful, `0` failed, and `0` skipped; native `unzip -t` reports no compressed-data errors.
- Diagnostic tree/editor/network probes now live under `tools/base44-probes/` and are typechecked but excluded from the production `src/` bundle. The production tree has no network interceptor patch.
- Space Base44 text/config fidelity is now verified: the current archive contains `93` discovered/`93` successful files, and an independent live Monaco hash capture matched all `93` paths by SHA-256 and byte size. The project has no entity, backend-function, or binary-asset files, so those gates remain open.

## 4.2 Space 3 Live Structure Findings

- The authenticated Space 3 project was reachable at `/apps/<project-id>/editor/preview`; the supplied preview URL redirects to `/editor/workspace/code` after the visible file-editor action.
- The exact current menu controls are `data-testid="app-editor-toolbar-actions-menu"`, the visible item `This page's files`, and the submenu footer `See all files`.
- The code workspace renders a `tree` named `Code files` with `treeitem` nodes. Directory nodes expose `aria-expanded` and files expose `aria-level`; file nodes do not expose `data-path`/`data-filepath` attributes.
- Before opening all files, Monaco exposed six loaded models. Their URIs used `/user-app/<project-id>/editors/<editor-id>/` prefixes, which are now stripped before export.
- After expanding the visible tree, the project exposed approximately 110 paths, including `base44/entities/*.jsonc`, `base44/functions/*/entry.ts`, `base44/config.jsonc`, `src/**`, `package.json`, and root configuration files.
- The live package metadata contains `@base44/sdk` and `@base44/vite-plugin`, with `dev`, `build`, `lint`, `typecheck`, and `preview` scripts. No package-manager field was present, so npm remains the fallback unless a lockfile is discovered.
- Individual file clicks hydrate Monaco models, including `package.json` and `base44/config.jsonc`; content lengths were verified without recording source text.
- These findings validate the editor-opening/tree-shape behavior and tree/read path. The page's own DOM handlers perform the route transition after the exact child-button clicks; LoExporter no longer changes the route. The current source-aware bundle was invoked from the real toolbar popup and produced a zero-failure archive; no authentication token or response body was recorded, and the observed Base44 request endpoints remain outside the production adapter path.
- Exported local-app follow-up: Vite was confirmed listening on `http://127.0.0.1:5173/`; the missing backend warning is caused by absent `VITE_BASE44_APP_BASE_URL`, not by a failed frontend server. A safe root `.env.example` is now generated with the non-secret app ID and any public Base44 origin discoverable from metadata, while the setup report documents the required backend value and visible-log override.

## 5. Open Decisions — resolve before further test investment

These are cheap to answer and expensive to defer. Each blocks work that would otherwise be wasted.

**OD-1 — Base44 terms of service (highest risk in the project).**
`_harness/memory/project.md` guarantees LoExporter "never circumvents auth or subscription tiers" while also recording that free-tier official export buttons are **locked**. The product's primary value is producing an export for users who cannot buy one. These two statements are in tension, and the answer can invalidate every other item in this plan.
The public Base44 Terms of Service page, last updated June 22, 2026 and checked during this pass, includes restrictions against automated access/crawling/scraping outside the provided interface and against extracting source code from object code. This finding is recorded for review only and is not legal clearance.
*Product decision:* display a prominent DYOR/use-at-your-own-risk notice, limit exports to projects the user owns or is authorized to access, and retain the no-auth-bypass/no-upload/no-remote-code boundary. This disclaimer is not legal advice, permission, or a determination that Base44 permits the workflow. Legal review remains an external release gate.

**OD-2 — Chrome Web Store policy review.** PRD 31 lists this separately from Base44's terms. Cover single-purpose policy, remote-code-execution policy, and required privacy disclosures. Deliverable: written notes plus any manifest/description changes.

Technical preparation is complete: the official Program Policies, Privacy
Policies, Use of Permissions, and Data Handling pages were reviewed; the
manifest description is single-purpose and limited to `activeTab`, `scripting`,
and `downloads`; the popup now discloses active-tab/local-only processing; and
`PRIVACY.md` contains a publisher-ready draft. Legal/store approval and a
publisher contact remain pending.

**OD-3 — Test runner: Vitest.** Decided and implemented, with reasoning, because the alternative fails on contact:
- `node --test` with Node 24 native type-stripping cannot resolve this codebase. Relative imports are extensionless (`from './path-safety'`, `src/engine/exporter.ts:8`), which Node ESM will not resolve, and `src/popup/main.ts:1` imports `../shared/styles.css`, which Node cannot load at all.
- Vitest reuses the existing `vite.config.ts` resolution, handles CSS imports, and supports a per-suite DOM environment — required because `get-file-tree.ts`, `hydrate-dom-file-tree.ts`, `get-project-metadata.ts`, and the popup are all DOM-dependent.
- Added `vitest` and `happy-dom` as **devDependencies** (Vitest major matching Vite 8). No runtime dependency was added and no extension permission changes were made.
- Source contains no enums or parameter properties, so type-stripping constraints stay satisfied either way.

**OD-4 — Duplicate semantics (D-03).** Decided and implemented: identical canonical path with identical content bytes dedupes to a single entry with one manifest record; identical path with differing bytes is an integrity error that fails both records and is surfaced to the user. The rule is now recorded in PRD 16.

**OD-5 — ZIP cancellability (D-13).** Decided and implemented: use fflate's asynchronous `zip()` path. Cancellation is checked before and after compression; the request is not advertised as a byte-level abort of work already executing.

**OD-6 — Large-archive strategy (D-14).** Decided and implemented for this boundary: use an explicit 50 MB compressed-archive cap for the current data-URL delivery path, with a visible error above the cap. A blob/offscreen path remains future work if the cap is insufficient.

**OD-7 — Secrets policy (D-20).** Decided and implemented conservatively: skip `.env`, `.env.local`, and other secret-bearing `.env.*` files, retain safe example/sample/template files, and record the skip reason in the manifest. Variable names continue to be detected from exported source.

**OD-8 — Fidelity validation without a paid account.** Decided: do not gate fidelity on a purchase. The primary method is a **known-truth project** whose files the tester authored; official-ZIP diff is confirmation, not prerequisite. The project and captured fixtures remain pending.

---

## 6. Test Infrastructure

Established once, in Phase 2, and enforced from then on.

- `vitest` + `happy-dom` as devDependencies; `test` and `test:watch` scripts in `package.json`.
- Two environments: `node` for `src/engine/**` (Web Crypto is global in Node 24, so `crypto.subtle` needs no shim), `happy-dom` for `src/adapters/**` and `src/popup/**`.
- `chrome.*` API surface stubbed per-suite (`runtime`, `tabs`, `scripting`, `downloads`, `storage`), with call assertions — several defects above are *absence-of-call* bugs and need a spy, not a mock.
- Add `"engines": { "node": ">=24" }` to `package.json`.
- Fixture layout follows PRD 26 exactly, so the PRD stays the source of truth:
  ```
  fixtures/
  ├── minimal/
  ├── nested/
  ├── backend-functions/
  ├── many-files/
  ├── assets/
  └── malformed/
  ```
- **Fixture capture tooling** (FIX-01): a documented snapshot procedure that serializes a live Base44 page's tree/state/Monaco inventory into a checked-in fixture. Without it, "retain regression fixtures" degrades into manual clicking with no regression value, and the 20-project corpus produces nothing reusable.
- **CI** (`.github/workflows/ci.yml`): `typecheck` → `test` → `build` on every PR and on `main`. Added in Phase 2, not Phase 7 — an unenforced suite rots.

---

## 7. Test Suites

### 7.1 Baseline quality — BQ

- **BQ-01** Run `npm run build` (covers typecheck) and inspect generated `dist/manifest.json` against `src/manifest.ts`, confirming permissions and any content-script removal from D-17.
- **BQ-02** Capture `git status --short --branch` before and after validation so generated or unrelated worktree changes are never confused with implementation status.
- **BQ-03** Confirm CI runs green on a scratch PR.

*Exit criteria:* build green, `dist/manifest.json` permissions equal `["activeTab","scripting","downloads"]` with no unexpected `content_scripts` entry, CI green, worktree clean.

### 7.2 Engine unit tests — ENG

- **ENG-01** Path rejection and normalization: `/absolute/path`, `\\absolute\\path`, UNC, drive prefixes, `../secret`, `..\\secret`, null bytes, empty, traversal hidden by repeated separators, backslash conversion, repeated separators, leading `./`, and interior `./` (D-09).
- **ENG-02** Collision detection beyond byte-exact: case-insensitive pairs (D-05) and NFC/NFD pairs (D-06). Assert neither reaches the ZIP as two entries.
- **ENG-03** Hostile entry names: `: * ? " < > |`, reserved devices, trailing dots/spaces, over-length paths (D-07). Assert explicit rejection or recorded remap — never a silent pass.
- **ENG-04** Duplicate semantics per OD-4: identical path + identical bytes dedupes; identical path + differing bytes fails both records; no ZIP entry is ever overwritten (D-03).
- **ENG-05** ZIP duplicate output-key rejection, including a source path colliding with a generated helper path.
- **ENG-06** SHA-256 against known UTF-8 strings, empty files, byte arrays, and byte arrays with nonzero offsets.
- **ENG-07** Manifest counts and records for success, failed, skipped, pending, and post-hash failure states.
- **ENG-08** Manifest metadata sanitization, including URLs with credentials, query, and fragment. Confirm `projectId` survives sanitization — it derives from the pathname (`get-project-metadata.ts:26-29`), not the query, so query stripping must not break identification.
- **ENG-09** Summary invariant `discovered === succeeded + failed + skipped` (D-08).
- **ENG-10** Setup output: `VITE_*` detection, package scripts, package-manager detection, `@base44/sdk` and `@base44/vite-plugin` reporting, missing `package.json`, failed files, skipped files, helper-directory collisions (D-23).
- **ENG-11** Generated helper text follows the runtime-selected helper directory in every reference.
- **ENG-12** Minimum-viability gate: absent `package.json` *and* `base44/config.jsonc`, or sub-threshold success ratio, produces a failed export rather than warnings (D-04).
- **ENG-13** Filename generation from valid slugs, unsafe characters, names without slugs, empty names, over-length slugs, and timestamp fallback.
- **ENG-14** Error aggregation (PRD 26 explicitly names this): multiple failure causes across records aggregate into an accurate, human-readable summary.
- **ENG-15** Generated-file byte details: `setup.sh` uses LF endings, the `chmod +x` instruction is present (fflate writes no Unix mode bits, so the instruction is the only thing making the script runnable), and `setup.ps1` is valid for PowerShell.
- **ENG-16** ZIP content round-trip: UTF-8 text, empty files, exact binary bytes, nested paths, generated helpers.

*Exit criteria:* every ENG test green; D-03, D-05 through D-09, D-08 closed with a regression test each; no engine behavior is asserted only by prose.

### 7.3 Adapter fixture tests — ADP

- **ADP-01** Detection: project URL vs account/non-project page vs unrelated host; DOM-marker path exercised in a DOM environment (production detection is URL-only per D-22, so the test must prove the intended replacement).
- **ADP-02** File trees: nested directory objects, collapsed directories, virtualized rows, hidden folders, root-level special files, **empty directories where applicable** (PRD 26), uncommon binary extensions, and **duplicate filenames in different directories** (PRD 26).
- **ADP-03** Monaco models: exact URI paths, absolute URI paths, duplicate basenames, internal TypeScript models, empty files, large files. Assert no fuzzy suffix match can select a file from a different directory, and ambiguous same-name matches are rejected.
- **ADP-04** State traversal: React/TanStack walking terminates (no infinite recursion, cycle-safe) and never treats arbitrary strings as files.
- **ADP-05** Inaccessible files become explicit failed records and never disappear from the manifest.
- **ADP-06** Metadata extraction from project URLs, globals, Next data, meta tags, document titles, and missing optional values.
- **ADP-07** Binary representations: separate fixtures for PNG, JPG, SVG, fonts, and other assets. Binary support is not "complete" until raw bytes round-trip byte-for-byte; unsupported binary must remain an explicit failed record, never a false success (PRD OQ-007).
- **ADP-08** Injected-content detection (PRD OQ-006): exported entry files contain no `@base44/vite-plugin` artifacts — visual-edit agent, navigation notifier, HMR notifier. This is a direct test of the product's core fidelity promise and had no coverage before.
- **ADP-09** Fail-closed on UI drift (PRD OQ-009): a `malformed/` fixture representing a Base44 structural change produces a failed export, not a 3-of-200 partial success.

*Exit criteria:* all six PRD 26 fixture directories populated and exercised; ADP-07 demonstrates a byte-exact binary round-trip or an explicit documented failure; ADP-08 and ADP-09 green.

### 7.4 Popup and background integration — INT

Runs against stubbed `chrome.*` in `happy-dom`; no live Base44 required. This suite closes the S1/S2 defects and therefore precedes live browser testing.

- **INT-01** `summary.skipped > 0` with `failed === 0` renders `completed-with-warnings`, never "Export Complete" (D-01).
- **INT-02** Every validation warning string, the failed count, the skipped count, and the runtime `helperDirectory` appear in the rendered DOM (D-02, D-25).
- **INT-03** Popup closed mid-export then reopened shows the in-flight export and its live progress, not `ready` (D-11).
- **INT-04** A second `START_EXPORT` while one is active is rejected with a clear message and does **not** silently supersede or cancel the first job (D-11).
- **INT-05** Cancellation at each phase — discovery, reading, validation, hashing, ZIP assembly, download — produces a distinct `cancelled` state, immediately updates the UI on click, and can be mistaken for neither completion nor failure (D-12, D-13). Expected result for ZIP assembly follows OD-5.
- **INT-06** Export state survives, or explicitly and legibly recovers from, service-worker termination and extension reload mid-export (D-10).
- **INT-07** All-files-failed, mixed success/failure, skipped-file, retry, and repeated-click scenarios; plus simultaneous invocation from two tabs and two windows.
- **INT-08** Download failure paths: `chrome.downloads.download` rejects; user cancels the `saveAs` dialog; download reaches `interrupted` *after* a `downloadId` is returned; filename conflict (D-15). Every case reports failure, never "downloaded".
- **INT-09** Detection failure is visually and semantically distinct from "unsupported platform" (D-22).

*Exit criteria:* D-01, D-02, D-11, D-12, D-15 closed; a `cancelled` state exists in code and in PRD 24; no path exists from a partial or failed export to a success-looking UI.

### 7.5 Live browser tests — LIVE

Requires a real Base44 session. Do not start before Phase 5.

- **LIVE-01** Popup on an unrelated page, on a Base44 account/non-project page, and on a real project: three distinguishable outcomes, with no extraction started in the first two.
- **LIVE-02** A project with at least 50 nested files, collapsed directories, and a virtualized tree.
- **LIVE-03** Files already loaded in Monaco versus files requiring open/hydration.
- **LIVE-04** Verify metadata, discovered count, every file status, path preservation, source fidelity, and the recorded extraction method.
- **LIVE-05** Coverage across entities, backend functions, JSONC, JS/JSX, TS/TSX, CSS, HTML, lockfiles, and static assets.
- **LIVE-06** Iframe/frame-context behavior where Base44 renders the editor or tree inside a frame.
- **LIVE-07** Extracted-archive verification on real extractors — `unzip`, macOS Archive Utility, Windows Explorer, 7-Zip — including CJK and emoji filenames to confirm the ZIP UTF-8 name flag, and a case-collision pair to prove D-05 is actually fixed on a case-insensitive filesystem.

*Exit criteria:* LIVE-02 exports complete and correct; every archive extracts cleanly on all four extractors; any UI variation discovered is captured as a fixture via FIX-01.

### 7.6 Security and privacy — SEC

- **SEC-01** Inspect network traffic across a complete export: no LoExporter-operated upload, telemetry, or third-party request of any kind.
- **SEC-02** No cookies, authorization headers, session tokens, or secret values enter the manifest, setup helpers, console logs, or generated report — including values embedded in passthrough error strings (D-19).
- **SEC-03** Hostile project names, URLs, paths, error strings, and filenames rendered through the popup produce: no HTML injection, **no outbound network request from rendered markup**, and correct escaping in attribute contexts as well as text nodes (D-18).
- **SEC-04** Permission surface: `dist/manifest.json` contains only `activeTab`, `scripting`, `downloads`; no declared content script remains after D-17; no options page or `chrome.storage` usage remains after D-21; only the invoked active tab is ever inspected.
- **SEC-05** `.env.local` and secret-bearing files behave per OD-7, with the outcome visible to the user (D-20).
- **SEC-06** Probes are diagnostic-only: no production export path invokes them, and they leave no persistent source logging side effect (D-24).
- **SEC-07** Background message handling does not act on unvalidated senders; confirm no `externally_connectable` surface exists.

*Exit criteria:* SEC-01 through SEC-04 green; the "100% Local Browser Export" claim in `src/popup/main.ts:256` and in `README.md` is substantiated by SEC-01 evidence.

### 7.7 Performance and fidelity — PERF

- **PERF-01** Benchmark against **PRD 23 hard targets**, as pass/fail assertions rather than recorded observations:
  - ≤ 50 files → **< 15 s**
  - ≤ 200 files → **< 60 s**
  - typical project → stretch **< 30 s**
- **PERF-02** Archive-size ceiling: 10 / 25 / 50 / 100 MB. Identify the exact point at which the base64 `data:` URL path fails, and implement the OD-6 decision (D-14).
- **PERF-03** Main-thread/worker blocking during ZIP assembly: confirm progress reporting and cancel responsiveness match the OD-5 decision (D-13).
- **PERF-04** Fidelity via the OD-8 known-truth project: byte-for-byte comparison of authored content against exported content, per file, by SHA-256.
- **PERF-05** If a legitimate paid account exists, confirm against an official Base44 ZIP by file list, path, size, SHA-256, configuration, entities, functions, and assets. This **confirms** PERF-04; it does not gate it.
- **PERF-06** Run the final flow against at least 20 representative Base44 projects. "Representative" is defined as covering: free and paid tiers, fewer than 20 / 20-100 / more than 100 files, at least one virtualized tree, at least one project with backend functions, at least one with entities, at least one with binary assets, and at least one created by a different account. Every UI or content-source variation is captured as a fixture via FIX-01.

*Exit criteria:* PRD 23 targets met without sacrificing integrity (PRD 23 states correctness outranks speed); size ceiling documented and handled; PERF-04 shows byte-exact fidelity; 20-project matrix complete with fixtures retained.

---

## 8. Traceability

| PRD requirement | Covered by |
| --- | --- |
| 15 Chrome Permissions | SEC-04, BQ-01 |
| 16 Path Safety Rules | ENG-01, ENG-02, ENG-03, ENG-04 |
| 17 Failure Handling (partial over silent) | INT-01, INT-02, INT-07, ENG-12 |
| 18 Export Integrity | ENG-04, ENG-06, ENG-09, PERF-04 |
| 19 Privacy and Security | SEC-01, SEC-02, SEC-05, SEC-06 |
| 21 Acceptance Criteria | LIVE-01 to LIVE-07, PERF-06 |
| 23 Performance Requirements | PERF-01 |
| 24 UX Requirements (state union) | INT-01, INT-05, INT-09 — **and a PRD amendment adding `cancelled`** |
| 26 Unit Tests | ENG-01 to ENG-16 (incl. error aggregation, ENG-14) |
| 26 Adapter Tests | ADP-02, ADP-03, ADP-07 (incl. empty directories, duplicate filenames across directories) |
| 26 Regression Fixtures | FIX-01, six PRD fixture directories |
| 26 Golden Export Tests | PERF-04 (primary), PERF-05 (confirmation) |
| 31 Launch Criteria | Section 11 |
| B44-004 Environment Detection | ENG-10, SEC-05 |

### Open Technical Questions (PRD 32)

PRD 32 states these block final implementation decisions. Each must be answered in writing in `_harness/memory/project.md` during Phase 5.

| OQ | Question | Answered by |
| --- | --- | --- |
| OQ-001 | Where does complete file-tree metadata live? | ADP-02, LIVE-02 |
| OQ-002 | Individual vs preloaded file contents? | LIVE-03 |
| OQ-003 | Contents obtainable from authenticated requests? | SEC-06 (probe findings), LIVE-04 |
| OQ-004 | Source available in editor/runtime model? | ADP-03, LIVE-03 |
| OQ-005 | Is visible source byte-equivalent to official export? | PERF-04, PERF-05 |
| OQ-006 | Why does retrieved content appear stubbed or injected? | **ADP-08** |
| OQ-007 | How are static/binary assets represented? | ADP-07 |
| OQ-008 | What project identifier is reliably obtainable? | ADP-01, ADP-06, ENG-08 |
| OQ-009 | What UI changes should cause fail-closed? | **ADP-09**, ENG-12 |
| OQ-010 | Can export avoid opening every file? | LIVE-03, PERF-01 |

---

## 9. Execution Phases

### Phase 1 — Unblock decisions (hours, not days)

1. Resolve **OD-1** (Base44 terms) and **OD-2** (Chrome Web Store policy) in writing. Do this first: the outcome can change every downstream priority, and it is the cheapest item in the plan.
2. Record decisions **OD-3** through **OD-8**.
3. Delete the content script and its manifest match (D-16, D-17). Delete the options page and settings module (D-21).
4. Commit the pending hardening pass atomically per the micro-commit policy; decide whether `.kilo/` is tracked or ignored. Establish the clean baseline (BQ-02).

*Gate:* worktree clean, decisions written to `_harness/memory/project.md`, dead surfaces removed.

### Phase 2 — Test harness and CI

Vitest + happy-dom, `test` scripts, `engines` field, `chrome.*` stubs, PRD 26 fixture skeleton, FIX-01 capture procedure, CI workflow. BQ-01 and BQ-03.

*Gate:* `npm test` runs and CI is green on a scratch PR.

### Phase 3 — Silent-data-loss sweep (S1)

All ENG tests plus the D-03 through D-09 and D-08 fixes. Every item here is a launch blocker with a cheap unit test, and none of it requires a browser — so it precedes live work.

*Gate:* every S1 defect closed with a regression test; ENG suite green in CI.

### Phase 4 — MV3 runtime hardening (S2) and popup integrity

Persisted export state, `cancelled` state plus PRD 24 amendment, concurrent-start rejection, async ZIP or documented non-cancellability, download-completion listener, contextual escaping. Full INT suite.

*Gate:* every S2 defect closed; no path from partial/failed/cancelled export to a success-looking UI.

### Phase 5 — Live Base44 spike and fixture capture

LIVE suite, ADP-08 injected-content verification, ADP-09 fail-closed, and written answers to OQ-001 through OQ-010. Build the OD-8 known-truth project. Capture every discovered variation as a fixture.

*Gate:* all ten OQs answered in `_harness/memory/project.md`; nested and virtualized discovery proven; fixtures checked in.

### Phase 6 — Binary fidelity

ADP-07 raw-byte round-trips against real Base44 asset representations. Unsupported binary must remain an explicit failed record.

*Gate:* byte-exact binary round-trip demonstrated, or unsupported cases explicitly failed and reported.

### Phase 7 — Performance, corpus, and gate sign-off

PERF-01 through PERF-06, full SEC suite, and the Section 11 checklist.

*Gate:* Section 11 fully checked.

---

## 10. Working Rules

- **No new runtime dependencies.** Test tooling is devDependencies only.
- **No permission expansion.** The permitted set is `activeTab`, `scripting`, `downloads`. Any proposed change requires explicit approval and a PRD 15 amendment.
- **Severity discipline.** An S1 defect is never deferred as "hardening" or "polish." D-01 shipped as a cosmetic item in the previous revision of this plan; that misclassification is the exact failure mode to avoid.
- **Fail closed by default.** When behavior is ambiguous, prefer an explicit failed record over a plausible-looking success. PRD 33: don't rewrite what can simply be exported correctly.
- **Tests before re-fixes.** Section 3 items are already fixed; Phase 3 locks them in rather than rewriting them.
- **Commit atomically** after each defect closure, with `typecheck` and `test` green.

---

## 11. Release Gate

PRD 31 verbatim — V1 MUST NOT launch publicly until:

- [ ] Base44 project detection is reliable. *(ADP-01, INT-09, D-22)*
- [ ] File discovery works on nested projects. *(LIVE-02)*
- [ ] File discovery works with virtualized project trees. *(LIVE-02)*
- [ ] Text-file fidelity has been validated. *(PERF-04)*
- [ ] Configuration-file fidelity has been validated. *(LIVE-05, PERF-04)*
- [ ] Base44 entity export has been validated. *(LIVE-05)*
- [ ] Base44 function export has been validated. *(LIVE-05)*
- [ ] Binary/static asset behavior is understood. *(ADP-07, Phase 6)*
- [ ] Partial exports are clearly reported. *(INT-01, INT-02)*
- [ ] Path traversal protection is implemented. *(ENG-01)*
- [ ] Duplicate file protection is implemented. *(ENG-02, ENG-04)*
- [ ] Project source remains local. *(SEC-01)*
- [ ] Minimum Chrome permissions have been confirmed. *(SEC-04)*
- [ ] Chrome Web Store requirements have been reviewed. *(OD-2)*
- [ ] Base44 applicable terms have been reviewed. *(OD-1)*
- [ ] At least 20 representative Base44 projects have been tested. *(PERF-06)*
- [ ] No known silent-data-loss bugs remain. *(all S1 defects closed)*

Additional gates introduced by this plan:

- [ ] Every S1 and S2 defect in Section 4 is closed with a regression test.
- [ ] Cancellation is a distinct, user-legible outcome, and PRD 24 records it.
- [ ] Archive-size ceiling is documented and handled rather than discovered by a user.
- [ ] Exported source is free of `@base44/vite-plugin` injected artifacts. *(ADP-08)*
- [ ] The adapter fails closed on Base44 UI drift. *(ADP-09, ENG-12)*
- [ ] CI enforces `typecheck` + `test` + `build` on every change.
