# ProjectPort 🚀

> **Open-source Chrome Extension for exporting browser-based application builders into clean, structured local projects.**

ProjectPort enables developers and builders using web-based IDEs and AI app builders (starting with **Base44**) to export their complete accessible project source into an organized ZIP archive with a single click—preserving exact directory structures and raw file fidelity.

---

## 🌟 Key Features

- **🔒 100% Local & Private:** All discovery, reading, and ZIP compilation happen directly in your browser. Zero source code or telemetry is ever uploaded to external servers.
- **📁 Directory Structure Preservation:** Reconstructs full nested hierarchies (`src/`, `base44/entities/`, `functions/`, config files) without flattening or modifying paths.
- **✨ Raw Source Fidelity:** Preserves exact original code, formatting, and configuration files without unwanted conversions, transpilation, or stripping.
- **📜 Transparent Export Manifest:** Generates a complete `.projectport/export-manifest.json` reporting successful, skipped, or failed files.
- **🛠️ Instant Local Setup Helpers:** Generates optional setup scripts (`setup.sh`, `setup.ps1`) and documentation to quickly run `npm install` and `npm run dev` locally.
- **🔌 Modular Adapter Architecture:** Cleanly decoupled platform adapters (`Base44Adapter`) feeding into a platform-agnostic export engine, ready for future platforms (Lovable, Replit, Bolt).

---

## 🧱 Architecture Overview

```text
┌─────────────────────────────────┐
│        Chrome Extension         │
│  Popup UI  /  Service Worker    │
└───────────────┬─────────────────┘
                │
                ▼
┌─────────────────────────────────┐
│     Platform Adapter Layer      │
│  Base44Adapter (DOM / Runtime)  │
└───────────────┬─────────────────┘
                │
                ▼
┌─────────────────────────────────┐
│       Normalized Project        │
│   Metadata, Paths, File Map     │
└───────────────┬─────────────────┘
                │
                ▼
┌─────────────────────────────────┐
│      Generic Export Engine      │
│  Path Safety • ZIP • Manifest   │
└───────────────┬─────────────────┘
                │
                ▼
         <project>.zip
```

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- [npm](https://www.npmjs.com/)

### Installation & Development

```bash
# Clone the repository
git clone https://github.com/your-org/lo-exporter.git
cd lo-exporter

# Install dependencies
npm install

# Start Vite dev server with CRXJS hot-reloading
npm run dev
```

### Loading in Google Chrome

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** toggle in the top right corner.
3. Click **Load unpacked**.
4. Select the `dist/` directory inside this project.

### Building for Production

```bash
# Run TypeScript checks and compile the production extension
npm run build
```

---

## 🛡️ Security & Privacy Guardrails

1. **Session-Bound Access:** Operates strictly within the user's active, authenticated browser tab session.
2. **Minimal Permissions:** Requests only `activeTab`, `scripting`, and `downloads`. No broad host access (`<all_urls>`).
3. **No Auth Bypass:** Never attempts to bypass server-side subscription gates or retrieve inaccessible backend secrets.
4. **Local ZIP Assembly:** Archives are built in browser memory and triggered directly via Chrome downloads API.

---

## 🤝 Contributing

Contributions are welcome! Please check out [PRD.md](PRD.md) for full technical requirements and roadmap specifications.

### Commit Guidelines
We practice **micro-commits**: keep commits atomic, descriptive, and verified against tests/typechecks.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE.md).
