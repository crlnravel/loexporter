---
target: _harness/catalog.md
role: agent-instruction
scope: structure-lookup
description: Project structure and module lookup
---

# Project Structure & Module Catalog

This catalog outlines the codebase structure and module responsibilities for LoExporter.

---

## 📂 Directory Layout

```text
.
├── .gitignore                    # Git ignore configuration
├── LICENSE.md                    # MIT Open Source License
├── README.md                     # Project overview and developer setup guide
├── AGENTS.md                     # Entrypoint instructions for AI agents
├── PRD.md                        # Authoritative product requirements & architecture
├── package.json                  # Dependencies, build & typecheck scripts
├── tsconfig.json                 # TypeScript compiler configuration
├── vite.config.ts                # Vite & CRXJS plugin configuration
├── _harness/                     # AI Agent Harness
│   ├── readme.md                 # Harness context and principles
│   ├── routing.md                # Task-to-file routing guide
│   ├── catalog.md                # This file (structure and module catalog)
│   ├── rules.md                  # Strict guardrails, micro-commit rules & permissions
│   ├── workflow.md               # Standard execution procedures and validation flows
│   ├── memory/
│   │   ├── project.md            # Durable long-term project memory
│   │   └── agents/               # Local ephemeral scratchpads (*.local.md)
│   ├── gc/                       # Memory pruning & garbage collection policies
│   └── skills/                   # Agent skills and audits
└── src/                          # Chrome Extension Source
    ├── manifest.ts               # Manifest V3 configuration (activeTab, scripting, downloads)
    ├── background.ts             # Service worker: download triggering, job coordination
    ├── popup/                    # Extension action popup
    │   ├── index.html            # Popup markup
    │   └── main.ts               # Popup UI logic & state transitions
    ├── options/                  # Extension options page
    │   ├── index.html            # Options markup
    │   └── main.ts               # Options UI logic
    ├── shared/                   # Shared types, styles, and utilities
    │   ├── settings.ts           # Settings storage helpers
    │   └── styles.css            # Extension styling
    ├── adapters/                 # Platform adapters (decoupled extraction layer)
    │   ├── types.ts              # PlatformAdapter, NormalizedProject, ProjectFile interfaces
    │   └── base44/               # Base44 extraction adapter (DOM / Runtime / Editor)
    └── engine/                   # Generic export pipeline
        ├── path-safety.ts        # Path normalization, traversal rejection, duplicate check
        ├── zip.ts                # In-browser ZIP archive compilation
        ├── manifest-generator.ts # .loexporter/export-manifest.json builder
        └── setup-generator.ts    # .loexporter/setup.sh, setup.ps1, README builder
```

---

## 🧩 Module Responsibilities

### 1. Platform Adapters (`src/adapters/`)
- **`types.ts`**: Pure TypeScript interface definitions. No platform-specific logic allowed here.
- **`base44/`**: Implements `PlatformAdapter` for Base44. Detects Base44 projects, discovers project tree, reads accessible file contents, and validates extraction. All Base44 selectors and runtime hooks are quarantined here.

### 2. Export Engine (`src/engine/`)
- **`path-safety.ts`**: Validates file paths against directory traversal (`../`, absolute paths) and rejects duplicate target paths.
- **`zip.ts`**: Streams/packs file maps into standard ZIP archives in browser memory without sending data over network.
- **`manifest-generator.ts`**: Produces `.loexporter/export-manifest.json` documenting full metadata, extraction method, file statuses, and SHA-256 hashes.
- **`setup-generator.ts`**: Generates `.loexporter/setup.sh`, `.loexporter/setup.ps1`, and `.loexporter/README.md` based on exported `package.json` scripts.

### 3. Extension UI & Background (`src/popup/`, `src/background.ts`)
- **`src/popup/`**: Renders 6 clear states: `unsupported`, `ready`, `scanning`, `exporting`, `completed`, `completed-with-warnings`, and `failed`.
- **`src/background.ts`**: Coordinates between content scripts, popup, and browser download API.
