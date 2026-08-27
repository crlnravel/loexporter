# PRD — LoExporter

### Base44 Project Exporter — Working Name

**Version:** 0.1
**Status:** Draft — Ready for Technical Validation
**Distribution / License:** Open Source (MIT License)
**Initial Platform:** Base44
**Product Form:** Chrome Extension
**Primary Export Format:** ZIP
**Future Platforms:** Lovable, Replit, Bolt, and other browser-based app builders

---

# 1. Introduction

LoExporter is a Chrome extension that exports the source files of browser-based application builders into a correctly structured local project.

The initial release supports **Base44 only**.

The core problem is not code conversion. Base44 already generates largely conventional web projects. The provided sample uses Vite commands for development and production builds, React, React Router, Tailwind, Radix UI, TanStack Query, and other normal npm packages.
Base44-specific behavior is concentrated primarily around its SDK, Vite plugin, backend services, and Builder integration. The sample project explicitly depends on `@base44/sdk` and `@base44/vite-plugin`. Its Vite configuration also enables Base44-specific functionality such as navigation notifications, analytics tracking, and the visual edit agent.

Base44's SDK is publicly designed to work both inside Base44-generated projects and from external applications, allowing external frontends to continue using Base44's managed backend.

Therefore, LoExporter V1 will focus on:

> **Faithfully extracting and packaging the project the user can already access, rather than attempting to rewrite or migrate it.**

Base44 currently provides official ZIP/GitHub export functionality on paid plans. LoExporter must not attempt to bypass authentication, impersonate a paid account, or circumvent server-side authorization. It only automates collection and organization of project content that the user's current authenticated browser session is already permitted to access.

As an open-source project, LoExporter prioritizes total transparency, local auditability, zero external data collection, and community-driven platform adapter development.

---

# 2. Problem Statement

Base44 projects contain many files spread across nested directories such as:

```text
base44/
  entities/
  functions/

src/
  api/
  components/
  pages/
  lib/

package.json
vite.config.js
components.json
...
```

Users may be able to inspect individual source files through the Base44 interface, but manually copying each file creates several problems:

- Exporting dozens or hundreds of files takes significant time.
- Users must manually recreate directory structures.
- Files can easily be skipped.
- Filenames or paths can be copied incorrectly.
- Configuration files can be overlooked.
- Users cannot easily verify that the resulting project is complete.
- Setting up the downloaded project locally requires additional manual work.

The core job to be done is:

> **Turn an accessible Base44 project into one organized ZIP without requiring the user to manually copy files one by one.**

---

# 3. Product Goal

A user should be able to open their Base44 project, click LoExporter, and receive a ZIP containing the complete set of project files that LoExporter can legitimately access from that session.

The export should preserve the original project closely enough that, where the original Base44 project supports local execution, the user can proceed toward:

```bash
npm install
npm run dev
```

with minimal manual setup.

The attached Base44 README explicitly describes local development using `npm install`, environment configuration, and `npm run dev`.

---

# 4. Success Definition

LoExporter V1 is successful when:

1. A Base44 project containing dozens or hundreds of accessible source files can be exported without manually opening and saving each file.
2. Exported files retain their correct relative paths.
3. LoExporter does not silently omit files.
4. Source file contents are not intentionally modified.
5. The resulting ZIP clearly reports which files succeeded or failed.
6. Typical Base44 projects can be exported in under 60 seconds, with a stretch target of under 30 seconds.
7. No project source code is transmitted to LoExporter-operated servers.
8. The architecture permits another platform adapter to be added without rewriting the ZIP/export engine.

---

# 5. Non-Goals

The following are explicitly outside V1 scope.

- Migrating Base44 databases to Supabase, Firebase, PostgreSQL, etc.
- Migrating Base44 authentication.
- Migrating Base44 storage.
- Rewriting `@base44/sdk` calls.
- Replacing Base44 backend functions.
- Exporting live database records.
- Exporting Base44 secrets that are not already exposed as project files.
- Deployment.
- Hosting.
- Bidirectional synchronization.
- Importing changes back into Base44.
- Automatic GitHub synchronization.
- Supporting Lovable, Replit, or other builders in V1.
- Circumventing Base44 authentication, authorization, subscription checks, or server-side restrictions.
- Attempting to retrieve files that the current user/session cannot access.

GitHub export is planned as a later feature after ZIP extraction is reliable.

---

# 6. Target Users

## Primary User

A developer or technically capable builder who:

- created an application using Base44;
- can inspect project source through Base44;
- wants a local copy of the project;
- does not want to manually copy dozens of files;
- understands basic local development workflows such as npm.

## Secondary User

A user who intends to:

- inspect their generated application outside Base44;
- continue frontend development locally;
- create their own Git repository;
- back up project source;
- use another AI coding agent on the exported project.

---

# 7. Solution Overview

LoExporter operates as a local extraction pipeline.

```text
┌──────────────────────────┐
│      Base44 Browser      │
│         Project          │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│    Platform Detection    │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│      Base44 Adapter      │
│                          │
│ Discover project         │
│ Discover file tree       │
│ Read accessible files    │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│   Normalized Project     │
│                          │
│ metadata                 │
│ file paths               │
│ file contents            │
│ extraction status        │
└────────────┬─────────────┘
             │
             ▼
┌──────────────────────────┐
│     Export Pipeline      │
│                          │
│ Validate                 │
│ Generate report          │
│ Generate setup helpers   │
│ Build ZIP                │
└────────────┬─────────────┘
             │
             ▼
        project.zip
```

Base44-specific extraction logic MUST remain isolated inside the Base44 adapter.

The export pipeline MUST NOT know how Base44 works internally.

---

# 8. Core User Flow

```text
User opens Base44 project
        ↓
User clicks LoExporter
        ↓
LoExporter detects Base44
        ↓
LoExporter scans project
        ↓
"126 files found"
        ↓
User clicks Export ZIP
        ↓
LoExporter extracts files
        ↓
Progress displayed
        ↓
LoExporter validates export
        ↓
ZIP generated locally
        ↓
Browser downloads project.zip
```

Example extension UI:

```text
LoExporter

Base44 project detected

Project Management App

126 files discovered

Frontend       ✓
Entities       ✓
Functions      ✓
Configuration ✓

[ Export ZIP ]
```

During export:

```text
Exporting Project Management App

██████████████░░░░  78%

98 / 126 files

Current:
src/components/tasks/TaskCard.jsx

[ Cancel ]
```

Completion:

```text
Export complete

126 files exported
0 failed
3 helper files generated

project-management-app.zip

[ Done ]
```

Partial completion:

```text
Export completed with warnings

123 files exported
3 files could not be read

See .loexporter/export-manifest.json
for details.

[ Download ZIP ]
```

---

# 9. User Stories

## US-001 — Detect Base44

As a Base44 user, I want LoExporter to detect when I am viewing a supported Base44 project so that I know whether the project can be exported.

## US-002 — Discover Files

As a Base44 user, I want LoExporter to discover the project's files automatically so that I do not need to enumerate them manually.

## US-003 — Preserve Structure

As a Base44 user, I want exported files to preserve their original directories so that my project remains organized correctly.

## US-004 — Export All Accessible Files

As a Base44 user, I want LoExporter to export all project files accessible to my current session so that I receive the most complete project possible.

## US-005 — Export ZIP

As a Base44 user, I want to download my project as one ZIP file so that I can easily store, extract, or move it.

## US-006 — See Progress

As a Base44 user, I want to see export progress so that I know the extension is still working.

## US-007 — See Failures

As a Base44 user, I want LoExporter to explicitly report files it cannot retrieve so that I never mistake a partial export for a complete one.

## US-008 — Local Setup Help

As a Base44 user, I want setup instructions included with the project so that I can start running it locally with minimal additional work.

## US-009 — Preserve Original Source

As a Base44 user, I want LoExporter to avoid modifying my source code so that the export remains faithful to Base44's version.

## US-010 — Local Processing

As a privacy-conscious user, I want my project's source files processed entirely on my computer so that LoExporter does not receive my source code.

## US-011 — Cancel Export

As a user, I want to cancel an export in progress so that I am not forced to wait for an unwanted operation.

## US-012 — Support Future Builders

As a LoExporter developer, I want platform-specific extraction implemented through adapters so that Lovable, Replit, Bolt, and future platforms can be added without rewriting the export engine.

---

# 10. Functional Requirements

## FR-001 — Platform Detection

LoExporter MUST determine whether the active page represents a supported Base44 project.

Detection SHOULD use multiple signals where possible:

```text
URL
+
DOM markers
+
application-specific markers
```

Detection MUST NOT depend exclusively on one CSS class or unstable visual selector if a stronger signal is available.

---

## FR-002 — Project Metadata

LoExporter SHOULD obtain:

```ts
interface ProjectMetadata {
  platform: "base44";
  projectId?: string;
  projectName: string;
  projectSlug?: string;
  sourceUrl: string;
  exportedAt: string;
}
```

Unknown optional values MUST remain undefined rather than being guessed.

---

## FR-003 — File Discovery

LoExporter MUST discover every project file that its extraction method can access.

Directories MUST be represented recursively.

Example:

```text
src
 ├── api
 │    └── base44Client.js
 ├── components
 │    └── ui
 │         └── breadcrumb.jsx
 └── pages
```

LoExporter MUST NOT rely on manually scrolling the file tree unless no better extraction strategy exists.

Virtualized trees MUST be handled if Base44 renders only visible rows at once.

---

## FR-004 — File Retrieval

Every discovered file MUST transition through one of the following states:

```ts
type FileStatus = "pending" | "reading" | "success" | "failed" | "skipped";
```

A file MUST NOT disappear from the export report without an explicit state.

---

## FR-005 — Path Preservation

The following Base44 path:

```text
src/components/ui/breadcrumb.jsx
```

MUST become exactly:

```text
src/components/ui/breadcrumb.jsx
```

inside the ZIP.

LoExporter MUST NOT:

- flatten directories;
- rename source files;
- change file extensions;
- reorganize folders;
- rewrite imports.

---

## FR-006 — Content Preservation

LoExporter MUST preserve retrieved source content without intentional transformation.

LoExporter MUST NOT:

- prettify code;
- run formatters;
- rewrite imports;
- convert JavaScript to TypeScript;
- remove comments;
- normalize project architecture;
- regenerate configuration files that already exist.

If raw bytes are available, LoExporter SHOULD preserve them directly.

If only editor text is available, LoExporter MUST export the exact text returned by that extraction mechanism encoded as UTF-8.

---

## FR-007 — ZIP Generation

LoExporter MUST create one ZIP archive.

Filename:

```text
<project-slug>.zip
```

Fallback:

```text
base44-project-<timestamp>.zip
```

The ZIP MUST be generated locally.

---

## FR-008 — LoExporter Metadata

Generated LoExporter files MUST be isolated from original source files.

Default namespace:

```text
.loexporter/
```

Example:

```text
.loexporter/
├── export-manifest.json
├── README.md
├── setup.sh
└── setup.ps1
```

If `.loexporter/` already exists in the original project, LoExporter MUST choose a non-conflicting generated directory and MUST NOT overwrite the existing directory.

---

## FR-009 — Export Manifest

Every export MUST contain an export manifest.

Example data model:

```ts
interface ExportManifest {
  schemaVersion: 1;
  exporterVersion: string;

  platform: "base44";

  project: ProjectMetadata;

  extraction: {
    method: ExtractionMethod;
    startedAt: string;
    completedAt: string;
  };

  summary: {
    discovered: number;
    succeeded: number;
    failed: number;
    skipped: number;
    totalBytes: number;
  };

  files: ExportedFileRecord[];
}

interface ExportedFileRecord {
  path: string;
  type: "text" | "binary" | "unknown";
  status: FileStatus;
  size?: number;
  sha256?: string;
  error?: string;
}
```

The manifest MUST NOT contain Base44 authentication cookies, access tokens, session credentials, or other browser credentials.

---

## FR-010 — Export Report

`.loexporter/README.md` MUST explain:

- source platform;
- export timestamp;
- discovered file count;
- successful file count;
- failed file count;
- whether Base44 dependencies were detected;
- basic local setup instructions;
- environment variables detected from source/configuration;
- limitations of the export.

The report MUST clearly distinguish between:

```text
Successfully exported
Failed to export
Generated by LoExporter
```

---

## FR-011 — Local Setup Script

If `package.json` exists, LoExporter MUST generate optional setup helpers.

Unix/macOS:

```text
.loexporter/setup.sh
```

Windows:

```text
.loexporter/setup.ps1
```

V1 behavior:

1. Verify that Node.js is available.
2. Verify that npm is available.
3. Navigate to the project root.
4. Run the package manager installation command.
5. Print detected environment-variable requirements.
6. Print the appropriate project development command.

For the supplied Base44 example, the project already declares:

```json
"dev": "vite",
"build": "vite build"
```

so LoExporter should use the existing scripts rather than inventing new ones.

The setup script MUST NOT overwrite:

```text
.env
.env.local
package.json
vite.config.*
```

---

# 11. Base44-Specific Requirements

## B44-001 — Standard Project Files

The Base44 adapter MUST treat ordinary project files as opaque source artifacts.

Examples include:

```text
package.json
vite.config.js
postcss.config.js
components.json
eslint.config.js
jsconfig.json
index.html
src/**
```

LoExporter MUST export these files rather than attempting to recreate them.

The supplied `components.json`, for example, already declares normal shadcn aliases and Tailwind settings.

---

## B44-002 — Base44 Resource Files

The adapter SHOULD export accessible Base44-specific resources such as:

```text
base44/entities/**
functions/**
config.jsonc
```

without interpreting or converting them.

---

## B44-003 — Base44 SDK

LoExporter MUST preserve existing dependencies such as:

```text
@base44/sdk
@base44/vite-plugin
```

LoExporter MUST NOT attempt to automatically replace them.

Base44 publicly supports use of its SDK from external frontends, so maintaining this dependency is a valid V1 portability strategy.

---

## B44-004 — Environment Detection

LoExporter SHOULD detect references to environment variables such as:

```text
VITE_BASE44_APP_ID
VITE_BASE44_APP_BASE_URL
```

The supplied Base44 README requires these values for local execution.

LoExporter MAY place variable names in setup documentation.

LoExporter MUST NOT attempt to retrieve secret values from Base44's private secret storage.

Secret-bearing `.env` files are treated as intentionally unavailable source
artifacts in V1. LoExporter skips `.env`, `.env.local`, and other non-example
`.env.*` files, records the skip reason in the export manifest, and preserves
only safe example/sample/template files. Variable names detected from other
exported source remain eligible for setup documentation.

---

# 12. Extraction Strategy

The exact Base44 extraction mechanism remains a technical discovery item.

LoExporter MUST expose extraction behind an abstraction rather than coupling the export engine to a single technique.

```ts
type ExtractionMethod =
  | "project-state"
  | "application-request"
  | "editor-model"
  | "dom-traversal";
```

Preferred strategy order:

```text
1. Existing project state
        ↓ unavailable
2. Data already returned to the authenticated page
        ↓ unavailable
3. Editor/application model
        ↓ unavailable
4. DOM/UI traversal
```

The chosen mechanism MUST only operate with the permissions of the current browser session.

LoExporter MUST NOT attempt to defeat a server response indicating that the current account is unauthorized.

---

# 13. Platform Adapter Architecture

The core exporter MUST be platform-independent.

```ts
interface PlatformAdapter {
  readonly id: string;

  detect(context: BrowserContext): Promise<boolean>;

  getProjectMetadata(context: BrowserContext): Promise<ProjectMetadata>;

  discoverFiles(context: BrowserContext): Promise<ProjectFile[]>;

  readFile(context: BrowserContext, file: ProjectFile): Promise<FileContent>;

  validateProject(project: NormalizedProject): Promise<ValidationResult>;
}
```

Normalized file:

```ts
interface ProjectFile {
  id: string;
  path: string;
  type: "text" | "binary" | "unknown";
  size?: number;
  metadata?: Record<string, unknown>;
}
```

Retrieved content:

```ts
interface FileContent {
  path: string;
  data: string | Uint8Array;
  type: "text" | "binary";
}
```

Normalized project:

```ts
interface NormalizedProject {
  metadata: ProjectMetadata;
  files: Map<string, FileContent>;
  results: ExportedFileRecord[];
}
```

Future adapters:

```text
PlatformAdapter
    │
    ├── Base44Adapter
    ├── LovableAdapter
    ├── ReplitAdapter
    ├── BoltAdapter
    └── FutureAdapter
```

No Base44 DOM selectors, Base44 URLs, or Base44 data structures may exist inside the generic ZIP/export layer.

---

# 14. Chrome Extension Architecture

LoExporter V1 MUST use the current Chrome Extensions platform rather than legacy extension architecture.

Suggested architecture:

```text
┌──────────────────────────────┐
│       Extension Popup        │
│                              │
│ Status / Start / Progress    │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│        Service Worker        │
│                              │
│ Job coordination             │
│ Download initiation          │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│       Content Script         │
│                              │
│ Platform adapter             │
│ DOM extraction               │
│ Page communication           │
└──────────────┬───────────────┘
               │
       optional MAIN world
               │
               ▼
┌──────────────────────────────┐
│       Base44 Runtime         │
└──────────────────────────────┘
```

Chrome's scripting API supports execution either in the extension's isolated JavaScript world or the host page's `MAIN` world, which allows LoExporter to inspect page-owned runtime state when technically necessary.

---

# 15. Chrome Permissions

V1 SHOULD request the minimum permissions required.

Target permissions:

```json
{
  "permissions": ["activeTab", "scripting", "downloads"]
}
```

`activeTab` grants temporary access only after the user explicitly invokes the extension and avoids permanent access to every website.

The `downloads` permission is required for programmatically initiating the ZIP download.

Broad permissions such as:

```text
<all_urls>
```

SHOULD NOT be requested unless a later feature demonstrably requires them.

Chrome specifically recommends minimizing permissions and using `activeTab` where possible to reduce unnecessary access.

---

# 16. Path Safety Rules

Before adding any file to the ZIP, LoExporter MUST normalize its path.

The following MUST be rejected:

```text
../secret
../../file
/absolute/path
C:\absolute\path
```

The following MUST be normalized consistently:

```text
src\components\Button.jsx
```

to:

```text
src/components/Button.jsx
```

LoExporter MUST detect duplicate canonical paths.

Duplicate paths MUST NOT silently overwrite each other.

A duplicate path SHOULD be treated as an export integrity error and surfaced to the user.

When the same canonical path is discovered more than once, LoExporter MUST
compare the content bytes before deciding the outcome. Identical bytes MUST be
deduplicated to one ZIP entry. Conflicting bytes, including case-insensitive or
Unicode-normalization collisions on common extraction targets, MUST fail all
colliding records and MUST NOT place either ambiguous entry in the ZIP.

---

# 17. Failure Handling

LoExporter MUST prefer a partial but explicitly documented export over silently producing an incomplete project.

Example:

```text
Discovered: 143
Exported:   140
Failed:       3
```

Failed files MUST appear in `export-manifest.json`.

Example:

```json
{
  "path": "src/pages/Admin.jsx",
  "status": "failed",
  "error": "File content unavailable"
}
```

LoExporter MUST distinguish:

```text
Extraction failure
Access unavailable
Unsupported file type
Duplicate path
Cancelled by user
```

LoExporter MUST NOT label an export "Complete" when any required discovered file has failed.

---

# 18. Export Integrity

Where practical, LoExporter SHOULD calculate SHA-256 hashes for successfully retrieved files.

Example:

```json
{
  "path": "src/App.jsx",
  "size": 2841,
  "sha256": "..."
}
```

Hashes provide:

- debugging information;
- duplicate detection;
- regression testing;
- future official-export comparison;
- confidence that the ZIP writer did not modify retrieved content.

---

# 19. Privacy and Security Requirements

## SEC-001

Project source MUST be processed locally in V1.

## SEC-002

Project source MUST NOT be uploaded to a LoExporter backend.

## SEC-003

LoExporter MUST NOT collect browser cookies.

## SEC-004

LoExporter MUST NOT store Base44 session credentials.

## SEC-005

LoExporter MUST NOT inspect unrelated browser tabs.

## SEC-006

LoExporter MUST NOT request permissions solely because they might become useful in a future release.

## SEC-007

LoExporter MUST NOT attempt to access Base44 resources rejected by the server for the current account.

## SEC-008

LoExporter MUST NOT claim that an incomplete export is complete.

## SEC-009

Anonymous analytics are out of scope for initial V1.

---

# 20. Technical Discovery Spike

Implementation MUST begin with a Base44 extraction spike before the production adapter is finalized.

## SPIKE-001 — Determine File Tree Source

Determine where Base44 stores or retrieves the project tree.

Investigate:

- DOM representation;
- React/application state;
- API responses;
- WebSocket messages;
- editor models;
- cached application data.

---

## SPIKE-002 — Determine File Content Source

For at least:

```text
package.json
src/components/ui/breadcrumb.jsx
base44/entities/Agent.jsonc
functions/*/entry.ts
```

determine exactly where file contents originate when the user opens a file.

Record:

```text
Request URL, if applicable
Request method
Response shape
Authentication behavior
Whether content is transformed
Whether file content exists before the file is clicked
```

No undocumented endpoint may be incorporated into production solely because it exists. Its authentication behavior, stability, and access semantics must first be understood.

---

## SPIKE-003 — Determine Editor Technology

Identify whether Base44 uses:

```text
Monaco
CodeMirror
custom editor
other
```

If an editor model exposes file contents more reliably than DOM text, evaluate it as an extraction mechanism.

---

## SPIKE-004 — Verify Raw File Fidelity

Some provided files warrant additional verification.

For example, the supplied `base44Client.js` contains stubbed behavior for authentication and entities rather than what appears to be a live SDK client.

The supplied README also begins with an unexpected JavaScript fallback object before the Markdown content.

Therefore, the spike MUST determine whether Base44's code viewer exposes:

```text
actual repository source
OR
transformed source
OR
fallback/generated representations
```

This is a launch-blocking question.

---

## SPIKE-005 — Virtualized Tree Test

Create or use a project with enough files that the entire tree cannot appear on screen simultaneously.

Verify whether:

- all paths exist in page state;
- scrolling is required;
- collapsed directories are represented;
- hidden folders are represented.

---

## SPIKE-006 — Binary Asset Test

Determine how Base44 represents:

```text
PNG
JPG
SVG
fonts
JSON
other binary/static assets
```

Binary extraction MUST NOT be considered supported until validated separately from source text extraction.

---

## SPIKE-007 — Official Export Comparison

If a legitimate paid Base44 test account is available, generate an official Base44 ZIP and compare it against a LoExporter export of the same project.

Compare:

```text
directory tree
file count
file names
file hashes
configuration
backend resources
assets
```

This should become the project's golden fidelity test.

---

# 21. Acceptance Criteria

## Platform Detection

- [x] Detect a supported Base44 project after the user invokes the extension.
- [x] Show an unsupported-page state when the active tab is not supported.
- [x] Avoid starting extraction automatically on unrelated websites.

## Discovery

- [x] Discover nested project directories.
- [x] Discover files inside collapsed directories when technically accessible.
- [x] Display the number of discovered files before or during export.
- [x] Record every discovered file in the export job.

## Retrieval

- [x] Retrieve every accessible discovered text file.
- [x] Assign an explicit success, failed, or skipped state to every discovered file.
- [x] Continue exporting remaining files when one non-critical file fails.
- [x] Never silently omit a discovered file.

## Paths

- [x] Preserve relative directory structure.
- [x] Preserve filenames.
- [x] Preserve file extensions.
- [x] Reject unsafe relative paths.
- [x] Detect duplicate canonical paths.
- [x] Never silently overwrite duplicate files.

## Source Fidelity

- [x] Do not format source code.
- [x] Do not rewrite imports.
- [x] Do not regenerate an existing `package.json`.
- [x] Do not regenerate an existing Vite configuration.
- [x] Do not alter Base44 entity definitions.
- [x] Do not alter Base44 functions.
- [x] Preserve raw bytes when raw bytes are available.

## ZIP

- [x] Generate the ZIP entirely inside the browser.
- [x] Initiate one browser download for the completed ZIP.
- [x] Name the ZIP using the project slug/name when available.
- [x] Ensure the ZIP can be opened by standard ZIP utilities.
- [x] Ensure the ZIP contains all successfully exported files.

## Export Metadata

- [x] Add an export manifest to every archive.
- [x] Record discovered, successful, failed, and skipped file counts.
- [x] Record the extraction mechanism.
- [x] Record the LoExporter version.
- [x] Record the export timestamp.
- [x] Record individual file errors.
- [x] Never store Base44 authentication tokens in the manifest.

## Setup

- [x] Detect an existing `package.json`.
- [x] Use existing npm scripts rather than inventing replacements.
- [x] Generate local setup instructions.
- [x] Generate Unix/macOS setup helper.
- [x] Generate Windows setup helper.
- [x] Never overwrite an existing environment file.
- [x] Surface detected required environment-variable names without attempting to extract private secret values.

## Privacy

- [x] Upload zero source-code bytes to LoExporter infrastructure.
- [x] Read only the user-invoked active tab.
- [x] Avoid `<all_urls>` permission for V1.
- [x] Store no Base44 authentication credentials.

## Errors

- [x] Show a clear failed state when project detection fails.
- [x] Show a clear failed state when file discovery fails.
- [x] Show partial-export status when some files fail.
- [x] Include failures in the export report.
- [x] Allow the user to cancel an active export.

## Portability Architecture

- [x] Keep Base44-specific selectors inside `Base44Adapter`.
- [x] Keep Base44-specific request logic inside `Base44Adapter`.
- [x] Keep ZIP generation platform-independent.
- [x] Keep export reporting platform-independent.
- [x] Allow a second adapter to implement the same `PlatformAdapter` interface without modifying the ZIP engine.

---

# 22. Constraints and Non-Negotiables

## Product Constraints
 
 - V1 supports Base44 only.
 - V1 exports ZIP only.
 - GitHub integration is not required for V1.
 - No user account is required.
 - No LoExporter backend is required.
 - No cloud project storage is permitted in V1.
 - Project is open-source under the MIT License with public issue tracking and contribution workflows.

## Technical Constraints

- Must use Chrome's current extension architecture.
- Must minimize extension permissions.
- Must process exports locally.
- Must preserve source rather than recreate it.
- Must use a platform-adapter abstraction.
- Must fail visibly rather than silently producing corrupted exports.

## Access Constraints

- Must operate using the current user's legitimate session permissions.
- Must not bypass server-side subscription checks.
- Must not spoof another Base44 plan.
- Must not circumvent authentication.
- Must not retrieve inaccessible private resources.
- Must stop or report failure when Base44 explicitly denies access.

## Business Constraints

Before public launch:

- Review Base44 terms applicable to automated source extraction.
- Review Chrome Web Store policies.
- Publish a clear privacy policy.
- Accurately describe what the extension can and cannot export.
- Avoid marketing claims implying unauthorized access to paid Base44 functionality.

---

# 23. Performance Requirements

Initial V1 targets:

```text
Project size             Target

≤ 50 files               < 15 seconds
≤ 200 files              < 60 seconds
Typical project          stretch goal < 30 seconds
```

These targets may be revised after SPIKE-001 through SPIKE-006.

Performance requirements MUST NOT be achieved by sacrificing file integrity.

Correctness has higher priority than speed.

---

# 24. UX Requirements

The extension MUST communicate eight states clearly:

```ts
type ExportUIState =
  | "unsupported"
  | "ready"
  | "scanning"
  | "exporting"
  | "cancelled"
  | "completed"
  | "completed-with-warnings"
  | "failed";
```

A user should never need to inspect DevTools to understand whether an export succeeded.

The `cancelled` state means that the user requested cancellation and that no
successful export outcome was recorded. The extension MUST NOT render it as a
completed or failed export.

Errors SHOULD use human-readable explanations.

Bad:

```text
Error 0x83BA
```

Good:

```text
3 files could not be read from Base44.
The remaining 126 files were exported.
See the export report for details.
```

---

# 25. Reliability Strategy

Base44's interface may change without notice.

Therefore, the Base44 adapter SHOULD use multiple detection signals.

Example:

```text
Base44Adapter v1

URL detection
     +
project identifier detection
     +
file tree signature
     +
editor signature
```

If the adapter determines that Base44's current page structure is incompatible with the known extractor, LoExporter SHOULD fail closed.

Preferred result:

```text
Base44 changed something that LoExporter
doesn't recognize yet.

Export was not started.
```

Not:

```text
Export complete
```

with half the files missing.

---

# 26. Testing Strategy

## Unit Tests

Test:

```text
path normalization
duplicate detection
ZIP generation
manifest generation
adapter interfaces
file hashing
error aggregation
filename generation
```

## Adapter Tests

Test Base44 against projects containing:

```text
nested directories
empty directories where applicable
JSON
JSONC
JS
JSX
TS
TSX
CSS
HTML
backend functions
entity definitions
large source files
assets
duplicate filenames in different directories
```

## Regression Fixtures

Create saved test fixtures representing Base44 project structures.

Example:

```text
fixtures/
├── minimal/
├── nested/
├── backend-functions/
├── many-files/
├── assets/
└── malformed/
```

## Golden Export Tests

When an official Base44 export is legitimately available:

```text
Base44 official export
          vs.
LoExporter export
```

compare file lists and hashes.

---

# 27. Success Metrics

V1 launch targets:

```text
Accessible text file fidelity     100% in golden test projects
Silent skipped files              0
Source uploaded externally        0 bytes
User interactions to export       ≤ 3
Typical export duration           < 60 seconds
Successful pilot projects         ≥ 95%
```

A project with failed files counts as a partial export, not a successful complete export.

---

# 28. Risks

## RISK-001 — Base44 UI Changes

**Risk:** DOM extraction breaks.

**Mitigation:** Adapter isolation, multiple detection signals, fail-closed behavior, regression tests.

---

## RISK-002 — Virtualized File Tree

**Risk:** Only visible files appear in the DOM.

**Mitigation:** Prefer application state or file metadata over visible DOM enumeration.

---

## RISK-003 — Transformed Editor Content

**Risk:** Code viewer content may not equal repository content.

**Mitigation:** Validate against official exports and inspect network/runtime sources before choosing the extraction method.

---

## RISK-004 — Binary Assets

**Risk:** Text extraction succeeds but static assets are unavailable.

**Mitigation:** Treat binary extraction as a separate capability and report unsupported assets explicitly.

---

## RISK-005 — Large Projects

**Risk:** Building ZIP entirely in memory may cause high memory consumption.

**Mitigation:** Benchmark large projects during technical validation and introduce streaming/chunking if required.

---

## RISK-006 — Platform Restrictions

**Risk:** Base44 changes access semantics or explicitly blocks an extraction method.

**Mitigation:** Respect server authorization and fail instead of attempting circumvention.

---

## RISK-007 — Chrome Web Store Review

**Risk:** Permissions or product positioning raise review concerns.

**Mitigation:** Use minimal permissions, provide a clear privacy policy, avoid broad host access, and keep processing local.

---

# 29. Roadmap

## Phase 0 — Technical Spike

```text
Base44 detection
File tree discovery
File reading
Raw-content validation
Asset validation
```

Deliverable:

> Proof that a Base44 project containing at least 50 files can be reconstructed programmatically.

---

## V0.1 — Internal Prototype

```text
Base44 only
Text files
Directory preservation
ZIP download
Basic progress
```

---

## V0.5 — Private Beta

```text
Improved extraction
Error reporting
Export manifest
Setup helper
Binary assets
Regression tests
```

---

## V1.0 — Chrome Web Store

```text
Base44 → ZIP

Local processing
Integrity reporting
Setup assistance
Stable Base44 adapter
Privacy policy
Production UX
```

---

## V1.1 — GitHub Export

```text
Base44
   ↓
Normalized Project
   ↓
GitHub

Create repository
Commit source
Update repository manually
```

No continuous synchronization initially.

---

## V2 — Additional Platforms

Candidate adapters:

```text
Lovable
Replit
Bolt
Other AI app builders
```

Each platform MUST implement the existing `PlatformAdapter` contract.

Core export logic MUST remain unchanged.

---

# 30. Future Product Direction

The long-term product is not fundamentally a Base44 downloader.

The underlying product is:

> **A portability layer for browser-based and AI-generated development environments.**

Long-term architecture:

```text
Base44 ────┐
Lovable ───┤
Replit ────┤
Bolt ──────┤
Future ────┘
            │
            ▼
     Platform Adapters
            │
            ▼
     Normalized Project
            │
      ┌─────┼─────┐
      ▼     ▼     ▼
     ZIP  GitHub Local
```

This architecture allows LoExporter to remain simple at the user level:

> **Open project → Export project**

while platform-specific complexity remains isolated internally.

---

# 31. Launch Criteria

LoExporter V1 MUST NOT launch publicly until:

- [ ] Base44 project detection is reliable.
- [ ] File discovery works on nested projects.
- [ ] File discovery works with virtualized project trees.
- [ ] Text-file fidelity has been validated.
- [ ] Configuration-file fidelity has been validated.
- [ ] Base44 entity export has been validated.
- [ ] Base44 function export has been validated.
- [ ] Binary/static asset behavior is understood.
- [ ] Partial exports are clearly reported.
- [ ] Path traversal protection is implemented.
- [ ] Duplicate file protection is implemented.
- [ ] Project source remains local.
- [ ] Minimum Chrome permissions have been confirmed.
- [ ] Chrome Web Store requirements have been reviewed.
- [ ] Base44 applicable terms have been reviewed.
- [ ] At least 20 representative Base44 projects have been tested.
- [ ] No known silent-data-loss bugs remain.

---

# 32. Open Technical Questions

These questions do not block the PRD, but they block final implementation decisions.

### OQ-001

Where does Base44's complete file-tree metadata live?

### OQ-002

Does Base44 load file contents individually or preload them?

### OQ-003

Are file contents obtainable from authenticated application requests?

### OQ-004

Does Base44 maintain source files inside an accessible editor/runtime model?

### OQ-005

Is the visible source byte-for-byte equivalent to Base44's official exported source?

### OQ-006

Why do some currently retrieved files appear to contain stubbed or injected content?

### OQ-007

How are static/binary assets represented?

### OQ-008

What project identifier can be obtained reliably without depending on fragile DOM selectors?

### OQ-009

What Base44 UI changes should cause the adapter to fail closed?

### OQ-010

Can the complete export be performed without iteratively opening every file?

---

# 33. Product Principle

When deciding between additional intelligence and faithful extraction, V1 MUST choose faithful extraction.

The product principle is:

> **Don't rewrite what can simply be exported correctly.**

LoExporter's first responsibility is to reconstruct the user's accessible project accurately, transparently, and quickly.

Migration, conversion, deployment, and synchronization can be built later on top of that reliable foundation.
