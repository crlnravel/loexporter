# LoExporter 🚀

> **Open-source Chrome Extension for exporting browser-based application builders into clean, structured local projects.**

LoExporter enables developers and builders using web-based IDEs and AI app builders (starting with **Base44**) to export accessible project source into an organized ZIP archive with a single click. Base44 extraction is still undergoing live-project validation.

---

## 🌟 Key Features

- **🔒 Local Browser Processing:** The current source contains no upload or telemetry path; privacy and policy review remains a release gate.
- **📁 Directory Structure Preservation:** Reconstructs nested hierarchies (`src/`, `base44/entities/`, `functions/`, config files) when the active Base44 page exposes them.
- **✨ Source Fidelity:** Preserves text and configuration bytes without conversions; live fidelity and static-asset coverage remain under validation.
- **📜 Transparent Export Manifest:** Generates a complete `.loexporter/export-manifest.json` reporting successful, skipped, or failed files.
- **🛠️ Local Setup Helpers:** Generates setup scripts (`setup.sh`, `setup.ps1`) and documentation using the detected package manager and `dev` script when available.
- **🔌 Modular Adapter Architecture:** Cleanly decoupled platform adapters (`Base44Adapter`) feeding into a platform-agnostic export engine, ready for future platforms (Lovable, Replit, Bolt).

> **Base44 terms reminder:** DYOR / use at your own risk. You are responsible for complying with Base44's Terms of Service and applicable law. Export only projects you own or are authorized to access. This notice is not legal advice or permission from Base44.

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

- [Node.js](https://nodejs.org/) (v24+ for development and tests)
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

# Run the automated regression suite
npm test
```

---

## 🛡️ Security & Privacy Guardrails

1. **Session-Bound Access:** Operates strictly within the user's active, authenticated browser tab session.
2. **Minimal Permissions:** Requests only `activeTab`, `scripting`, and `downloads`. No broad host access (`<all_urls>`).
3. **No Auth Bypass:** Never attempts to bypass server-side subscription gates or retrieve inaccessible backend secrets.
4. **Local ZIP Assembly:** Archives are built in browser memory and triggered directly via Chrome downloads API.

The extension does not bypass authentication or subscription controls, execute remote code, or declare broad host permissions. Base44 terms and Chrome Web Store policy must be reviewed before public distribution.

---

## 🤝 Contributing

Contributions are welcome! Please check out [PRD.md](PRD.md) for full technical requirements and roadmap specifications.

### Commit Guidelines
We practice **micro-commits**: keep commits atomic, descriptive, and verified against tests/typechecks.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE.md).
