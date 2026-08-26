---
target: _harness/routing.md
role: agent-instruction
scope: task-routing
description: Task-to-file mapping
---

# Task Routing Guide

Use this routing table to locate the relevant files for your task. Read only the minimum necessary documents before taking action.

---

## 🗺️ Routing Table

| Task Type | Primary Context / References | Primary Implementation Targets |
|---|---|---|
| **Product Spec & Requirements** | `PRD.md` | `PRD.md` (read-only reference unless explicitly requested) |
| **Base44 Extraction Spike** | `PRD.md` (Sections 12, 20)<br>`_harness/memory/project.md` | `src/adapters/base44/`<br>`src/content/` |
| **Platform Adapter Implementation** | `_harness/catalog.md`<br>`PRD.md` (Section 13) | `src/adapters/types.ts`<br>`src/adapters/base44/` |
| **Path Traversal & Safety** | `PRD.md` (Section 16) | `src/engine/path-safety.ts`<br>`tests/unit/path-safety.test.ts` |
| **ZIP Archive Generation** | `PRD.md` (Section 10, FR-007)<br>`_harness/memory/project.md` | `src/engine/zip.ts` |
| **Export Manifest & Helpers** | `PRD.md` (FR-009, FR-010, FR-011) | `src/engine/manifest-generator.ts`<br>`src/engine/setup-generator.ts` |
| **Extension Popup UI & UX** | `PRD.md` (Section 8, 24) | `src/popup/index.html`<br>`src/popup/main.ts`<br>`src/shared/styles.css` |
| **Background Service Worker** | `PRD.md` (Section 14) | `src/background.ts`<br>`src/manifest.ts` |
| **Chrome Manifest & Permissions** | `_harness/rules.md`<br>`PRD.md` (Section 15) | `src/manifest.ts` *(Requires user confirmation to expand)* |
| **Testing & Fixtures** | `PRD.md` (Section 26) | `fixtures/`<br>`tests/` |
| **Open Source Documentation** | `README.md`<br>`LICENSE.md` | `README.md`<br>`LICENSE.md` |
| **Memory & GC Operations** | `_harness/gc/POLICY.md` | `_harness/memory/project.md`<br>`_harness/memory/agents/*.local.md` |

---

## ⚡ Loading Principles

1. **Route First:** Identify your exact task category from the table above.
2. **Minimal Reads:** Do not load the entire codebase into context. Read only the specific target module and its immediate interface contracts.
3. **Persist Discoveries:** After completing technical spikes or finding novel platform quirks, record them in `_harness/memory/project.md`.
