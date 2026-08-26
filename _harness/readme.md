---
target: _harness/readme.md
role: agent-instruction
scope: project-context
description: Project context and harness overview
---

# Harness Overview: ProjectPort (`lo-exporter`)

Welcome to the AI agent harness for **ProjectPort** (`lo-exporter`).

ProjectPort is an open-source (MIT Licensed) Manifest V3 Google Chrome extension built with TypeScript, Vite, and CRXJS. Its primary mission is to provide faithful, 100% local, one-click export of browser-based application builders (starting with **Base44**) into cleanly structured, runnable local projects packaged as ZIP archives.

---

## 🎯 Core Operating Principles

1. **Harness-First & Guardrail-Oriented:** Agents must consult this harness for policies, task-to-file routing, workflows, and strict guardrails before executing work.
2. **Faithful Extraction over Code Transformation:** Never rewrite, format, transpile, or reorganize user code. Export raw source with exact relative paths.
3. **100% Local & Privacy-Preserving:** Never transmit user source code or telemetry to remote servers. All ZIP generation and file processing are local to the browser session.
4. **Strict Micro-Commits:** Every agent action must produce atomic, well-documented micro-commits after passing quality gates (typechecks/builds).
5. **Decoupled Platform Adapter Architecture:** All Base44-specific DOM selectors, page hooks, or runtime state extraction logic must remain strictly inside the platform adapter (`src/adapters/base44/`). The core export engine (`src/engine/`) must remain platform-agnostic.

---

## 🧭 Harness Document Navigation

- **Task-to-File Routing:** Consult `_harness/routing.md` to identify which files to read and modify for any specific task.
- **Directory & Module Catalog:** Consult `_harness/catalog.md` to understand code organization and module responsibilities.
- **Hard Rules & Boundaries:** Consult `_harness/rules.md` for non-negotiables, permission guardrails, micro-commit rules, and confirmation boundaries.
- **Step-by-Step Workflows:** Consult `_harness/workflow.md` for standard procedures across discovery spikes, adapter development, UI building, and testing.
- **Durable Project Memory:** Consult `_harness/memory/project.md` for persistent architectural decisions, spike learnings, and schema contracts.
