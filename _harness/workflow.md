---
target: _harness/workflow.md
role: agent-instruction
scope: workflows
description: Execution flows and procedures
---

# Execution Procedures & Workflows

Follow these established workflows when executing tasks in ProjectPort.

---

## 🔁 1. Standard Development & Micro-Commit Cycle

Every code modification should follow this atomic 5-step loop:

```text
┌─────────────────────────┐
│ 1. Route & Plan         │  Identify task in routing.md and check constraints in rules.md
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│ 2. Implement Step       │  Make focused, minimal code edits
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│ 3. Quality Verification │  Run `npm run typecheck` & relevant tests
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│ 4. Micro-Commit         │  Create atomic commit (`git commit -m "..."`)
└───────────┬─────────────┘
            │
            ▼
┌─────────────────────────┐
│ 5. Memory Update        │  Persist durable lessons in memory/project.md if applicable
└─────────────────────────┘
```

---

## 🔍 2. Technical Spike Workflow (Base44 Discovery)

When conducting discovery spikes on Base44 runtime or extraction targets:
1. **Identify the Spike Goal:** Refer to `PRD.md` Section 20 (e.g. SPIKE-001 Tree Discovery, SPIKE-002 Content Source, SPIKE-003 Editor Tech).
2. **Explore Safely:** Inspect DOM structure, React internal properties, Monaco/CodeMirror models, or network message streams in browser context without altering production contracts.
3. **Validate Fidelity:** Compare raw bytes vs displayed editor text to check for stubbing or synthetic wrappers.
4. **Document Findings:** Record reproducible selectors, data structures, and edge cases into `_harness/memory/project.md`.
5. **Implement Adapter Draft:** Encapsulate findings strictly within `src/adapters/base44/`.

---

## ⚙️ 3. Export Engine & Safety Workflow

When modifying ZIP packaging, path validation, or setup generators:
1. **Enforce Path Normalization:** Run path tests to verify rejection of `../`, `..\`, absolute root, and drive prefixes.
2. **Duplicate Collision Handling:** Ensure duplicate paths throw deterministic errors or register as collisions rather than silently overwriting.
3. **Manifest Compilation:** Validate that all discovered files transition through explicit states (`success`, `failed`, `skipped`) and produce valid JSON with SHA-256 hashes.
4. **Verify Locally:** Test ZIP extraction using standard OS archive tools.

---

## 🎨 4. Extension UI & State Management Workflow

When updating Popup or Options UI:
1. **Maintain State Clarity:** Adhere to the 5 primary UI states (`unsupported`, `ready`, `scanning`, `exporting`, `completed`, `failed`).
2. **Reactive Progress:** Ensure file count and current file label update responsively without locking the UI thread.
3. **Error Presentation:** Provide human-readable summaries for partial or failed exports.

---

## 🚦 5. Quality Gates & Release Verification

Before completing any major milestone:
1. **Typecheck:** `npm run typecheck` must pass with 0 errors.
2. **Build:** `npm run build` must compile cleanly into `dist/`.
3. **Clean Git Tree:** All changes committed via micro-commits; no leftover untracked temporary files.
4. **Sanitization Check:** No test tokens, private URLs, or sensitive data committed.
