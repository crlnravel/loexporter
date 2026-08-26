---
target: _harness/rules.md
role: agent-instruction
scope: constraints
description: Constraints, boundaries, and evolution rules
---

# Hard Rules, Guardrails & Constraints

All AI agents working on ProjectPort MUST strictly follow these rules without exception.

---

## 🔒 1. Strict Micro-Commits Policy (MANDATORY)

To maintain an audit-friendly open-source repository and transparent evolution:
- **Atomic Commits:** Agents MUST make frequent, granular micro-commits after every discrete logical step, new component, bug fix, or passing test suite.
- **Pre-Commit Verification:** Run `npm run typecheck` (and test commands if applicable) to ensure zero compilation or lint errors before committing.
- **Conventional Commit Messages:** Use standard prefix conventions:
  - `feat(scope): ...` for new features
  - `fix(scope): ...` for bug fixes
  - `test(scope): ...` for adding or updating tests
  - `refactor(scope): ...` for internal restructuring without behavior changes
  - `docs(scope): ...` for documentation changes
  - `chore(scope): ...` for tooling and config updates
- **No Mega-Commits:** Never accumulate large sets of unrelated file changes. Commit incrementally.

---

## 🛡️ 2. Privacy, Security & Open-Source Hygiene

- **100% Local Execution (SEC-001/002):** Zero source-code bytes or telemetry may ever be transmitted to external servers. All ZIP bundling occurs locally in browser memory.
- **No Secret Storage (SEC-003/004):** Never collect or persist user session cookies, auth tokens, or platform passwords.
- **No Auth Bypass:** Never attempt to circumvent server-side subscription gates, spoof paid tiers, or scrape inaccessible backend files.
- **Open-Source Sanitization:** Ensure no private absolute machine paths, private keys, or proprietary test tokens are committed.

---

## 🛑 3. Chrome Extension Manifest & Permission Constraints

- **Minimal Permissions:** The extension MUST only request `activeTab`, `scripting`, and `downloads`.
- **Prohibited Permissions:** Broad host permissions such as `<all_urls>` or `http://*/*` are strictly forbidden unless a future feature demonstrably requires them AND the user explicitly approves.
- **Permission Boundary:** Any change to `src/manifest.ts` permissions requires **explicit user confirmation**.

---

## 📐 4. Architectural Non-Negotiables

- **Decoupled Platform Adapters:** Base44 selectors, DOM traversal logic, and page hooks MUST remain quarantined inside `src/adapters/base44/`. Generic export engine modules (`src/engine/`) must never import or reference platform-specific code.
- **Faithful Source Preservation (FR-006):** Never prettify, format, transpile, rewrite imports, or normalize exported source code.
- **Path Traversal Protection (FR-005, Section 16):** Reject any path containing `../`, absolute root slashes, or Windows drive prefixes. Surface duplicate canonical paths as integrity errors.
- **Fail-Closed Reporting (FR-004, Section 17):** If files fail to export, generate a partial ZIP and explicitly document failures in `.projectport/export-manifest.json`. Never label an incomplete export as "Complete".

---

## ⚠️ 5. Confirmation Boundaries

### The Agent MAY proceed without confirmation for:
- Reading, searching, and inspecting codebase files.
- Writing code within `src/`, `tests/`, and `fixtures/` complying with existing contracts.
- Running `npm run typecheck`, `npm run build`, and test runners.
- Executing atomic git micro-commits for verified changes.
- Updating scratchpad memory in `_harness/memory/agents/*.local.md`.

### The Agent MUST request explicit confirmation before:
- Modifying permissions or host permissions in `src/manifest.ts`.
- Introducing any new runtime dependencies or external network calls.
- Modifying core interface contracts (`PlatformAdapter`, `ExportManifest`, `NormalizedProject`).
- Modifying harness core policies (`_harness/rules.md`, `_harness/workflow.md`).
- Deleting files or running destructive git commands (e.g. `git reset --hard`).
