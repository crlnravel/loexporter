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

*(Record findings from Base44 extraction spikes here as they are discovered)*
- Target file structures include: `base44/entities/`, `functions/`, `src/`, `package.json`, `vite.config.js`, `components.json`.
- Standard local run command for exported Base44 projects: `npm install && npm run dev`.
