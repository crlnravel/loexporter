/**
 * Setup File Generator for LoExporter.
 * Produces README.md, setup.sh, setup.ps1, and a safe root env example
 * inside the export archive
 * to guide local execution per PRD FR-010 and FR-011.
 */

import type { ExportManifest } from './manifest-generator';
import type { FileContent } from '../adapters/types';
import { BASE44_TERMS_DISCLAIMER } from '../shared/disclaimer';

export interface SetupFiles {
  readme: string;    // .loexporter/README.md content
  setupSh: string;   // .loexporter/setup.sh content  
  setupPs1: string;  // .loexporter/setup.ps1 content
  envExample: string;
}

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

export interface PackageSetupInfo {
  hasPackageJson: boolean;
  packageJsonValid: boolean;
  packageManager: PackageManager;
  installCommand: string;
  devCommand?: string;
  base44Dependencies: string[];
}

function packageManagerFromName(value: unknown): PackageManager | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const manager = value.split('@', 1)[0];
  return manager === 'npm' || manager === 'pnpm' || manager === 'yarn' || manager === 'bun'
    ? manager
    : undefined;
}

/** Detects setup commands and Base44 packages from exported package metadata. */
export function detectPackageSetup(files: Map<string, FileContent>): PackageSetupInfo {
  const packageFile = files.get('package.json');
  const packageManagerFromLockfile = files.has('pnpm-lock.yaml')
    ? 'pnpm'
    : files.has('yarn.lock')
      ? 'yarn'
      : files.has('bun.lockb') || files.has('bun.lock')
        ? 'bun'
        : 'npm';

  let packageManager: PackageManager = packageManagerFromLockfile;
  let packageJsonValid = false;
  let devCommand: string | undefined;
  const base44Dependencies = new Set<string>();

  if (packageFile && typeof packageFile.data === 'string') {
    try {
      const packageJson = JSON.parse(packageFile.data) as Record<string, unknown>;
      packageJsonValid = true;
      packageManager = packageManagerFromName(packageJson.packageManager) || packageManager;

      const scripts = packageJson.scripts as Record<string, unknown> | undefined;
      if (scripts && typeof scripts.dev === 'string') {
        devCommand = `${packageManager} run dev`;
      }

      for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
        const dependencies = packageJson[section] as Record<string, unknown> | undefined;
        if (!dependencies || typeof dependencies !== 'object') {
          continue;
        }
        for (const dependency of Object.keys(dependencies)) {
          if (dependency.startsWith('@base44/')) {
            base44Dependencies.add(dependency);
          }
        }
      }
    } catch {
      // The caller surfaces invalid package JSON through validation.
    }
  }

  return {
    hasPackageJson: packageFile !== undefined,
    packageJsonValid,
    packageManager,
    installCommand: `${packageManager} install`,
    devCommand,
    base44Dependencies: Array.from(base44Dependencies).sort(),
  };
}

/**
 * Formats byte counts into human-readable strings.
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Generates setup helper files based on the export manifest and detected environment variables.
 */
export function generateSetupFiles(
  manifest: ExportManifest,
  envVars: string[],
  helperDir = '.loexporter',
  packageInfo: PackageSetupInfo = {
    hasPackageJson: true,
    packageJsonValid: true,
    packageManager: 'npm',
    installCommand: 'npm install',
    devCommand: 'npm run dev',
    base44Dependencies: [],
  },
): SetupFiles {
  const { project, extraction, summary, files } = manifest;

  const successfulFiles = files.filter((f) => f.status === 'success');
  const failedFiles = files.filter((f) => f.status === 'failed');
  const skippedFiles = files.filter((f) => f.status === 'skipped');

  // Format environment variables list
  const uniqueEnvVars = Array.from(new Set(envVars)).sort();
  const envVarListText = uniqueEnvVars.length > 0
    ? uniqueEnvVars.map((v) => `- \`${v}\``).join('\n')
    : '_No specific environment variables detected._';

  const envVarShellComments = uniqueEnvVars.length > 0
    ? uniqueEnvVars.map((v) => `echo "  - ${v}"`).join('\n')
    : 'echo "  None detected."';

  const envVarPsComments = uniqueEnvVars.length > 0
    ? uniqueEnvVars.map((v) => `    Write-Host "  - ${v}" -ForegroundColor Yellow`).join('\n')
    : '    Write-Host "  None detected." -ForegroundColor Gray';
  const base44DependenciesText = packageInfo.base44Dependencies.length > 0
    ? packageInfo.base44Dependencies.map((dependency) => `- \`${dependency}\``).join('\n')
    : '_No @base44 packages detected in package.json._';
  const installCommand = packageInfo.hasPackageJson ? packageInfo.installCommand : undefined;
  const devCommand = packageInfo.devCommand || 'No `dev` script detected in package.json.';
  const installInstructions = installCommand
    ? `2. Install dependencies with \`${installCommand}\`:\n   \`\`\`bash\n   ${installCommand}\n   \`\`\``
    : '2. No package.json was exported; initialize dependencies manually if needed.';
  const devInstructions = packageInfo.devCommand
    ? `4. Start the local development server with \`${devCommand} -- --logLevel info\`:\n   \`\`\`bash\n   ${devCommand} -- --logLevel info\n   \`\`\``
    : '4. No `dev` script was detected; inspect package.json for the project start command.';
  const envExample = [
    '# Generated by LoExporter. Copy to .env.local and review before use.',
    `VITE_BASE44_APP_ID=${manifest.project.projectId || ''}`,
    `VITE_BASE44_APP_BASE_URL=${manifest.project.appBaseUrl || ''}`,
    '# VITE_BASE44_FUNCTIONS_VERSION=',
  ].join('\n') + '\n';

  // Build README.md content
  const readme = `# Export Report: ${project.projectName || 'Project'}

Exported with **LoExporter** (v${manifest.exporterVersion}) from **${manifest.platform}**.

## Summary

| Metric | Value |
| --- | --- |
| **Platform** | ${manifest.platform} |
| **Project Name** | ${project.projectName} |
| **Project Slug** | ${project.projectSlug || 'N/A'} |
| **Source URL** | ${project.sourceUrl} |
| **Exported At** | ${extraction.completedAt} |
| **Extraction Method** | ${extraction.method} |
| **Discovered Files** | ${summary.discovered} |
| **Successfully Exported** | ${summary.succeeded} |
| **Failed to Export** | ${summary.failed} |
| **Skipped Files** | ${summary.skipped} |
| **Total Export Size** | ${formatBytes(summary.totalBytes)} |

---

## File Breakdown

### Successfully exported

${
  successfulFiles.length > 0
    ? successfulFiles.map((f) => `- \`${f.path}\` (${formatBytes(f.size ?? 0)})`).join('\n')
    : '_No files exported successfully._'
}

### Failed to export

${
  failedFiles.length > 0
    ? failedFiles.map((f) => `- \`${f.path}\`${f.error ? ` — Error: ${f.error}` : ''}`).join('\n')
    : '_None._'
}

${
  skippedFiles.length > 0
    ? `### Skipped files\n\n${skippedFiles.map((f) => `- \`${f.path}\``).join('\n')}\n`
    : ''
}
### Generated by LoExporter

- \`${helperDir}/export-manifest.json\` — Machine-readable export metadata and file integrity checksums
- \`${helperDir}/README.md\` — Export report, detected environment variables, and local setup guide
- \`${helperDir}/setup.sh\` — Automated setup script for macOS and Linux
- \`${helperDir}/setup.ps1\` — Automated setup script for Windows PowerShell
- \`.env.example\` — Safe root environment template with non-secret app configuration

---

## Detected Environment Variables

${envVarListText}

${
  uniqueEnvVars.length > 0
    ? `> **Note:** If these environment variables are required by your project, create a \`.env\` or \`.env.local\` file in the project root before running the application.`
    : ''
}

## Environment Template

LoExporter includes a safe \`.env.example\` at the project root with the
non-secret Base44 app ID and any public app origin discovered from the page.
Copy it to \`.env.local\`, review the values, and fill in
\`VITE_BASE44_APP_BASE_URL\` if it is blank. Secret-bearing environment
files are never included in the export.

---

## Platform Dependencies & SDKs

This project was exported from ${manifest.platform}. If the project uses platform-specific backend APIs or SDKs, those calls may require mock implementations or valid API keys to function outside the hosted environment.

### Detected Base44 Packages

${base44DependenciesText}

## Base44 Terms Reminder

${BASE44_TERMS_DISCLAIMER}

---

## Local Setup Instructions

### Prerequisites
- [Node.js](https://nodejs.org/) (version 18 or higher recommended)
- **${packageInfo.packageManager}** (${packageInfo.packageManager === 'npm' ? 'bundled with Node.js' : 'required by the exported lockfile'})

### Automated Setup

**macOS / Linux:**
\`\`\`bash
chmod +x ${helperDir}/setup.sh
./${helperDir}/setup.sh
\`\`\`

**Windows (PowerShell):**
\`\`\`powershell
powershell -ExecutionPolicy Bypass -File ${helperDir}/setup.ps1
\`\`\`

### Manual Setup

1. Open a terminal in the extracted project root directory.
${installInstructions}
3. (Optional) Create \`.env.local\` if your project requires environment variables.
${devInstructions}

If the Vite configuration suppresses its server banner, append
\`-- --logLevel info\` to the dev command. The default local URL is
\`http://localhost:5173/\`.

---

## Limitations of the Export

- **Backend & Cloud Database:** Dynamic database records or cloud functions hosted natively by ${manifest.platform} are not local database engines. Frontend queries targeting external platform endpoints may need local mocks or active API endpoints.
- **Client-Accessible Assets:** LoExporter exports all client-side files, components, stylesheets, and assets available in the project tree.
`;

  // Build setup.sh content
  const setupSh = `#!/usr/bin/env bash
set -e

# LoExporter Setup Script (macOS / Linux)
# Navigates to project root, checks prerequisites, installs dependencies, and displays dev instructions.

SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "\${SCRIPT_DIR}/.." && pwd)"
cd "\${PROJECT_ROOT}"

echo "========================================"
echo " LoExporter Setup Helper"
echo "========================================"
echo "Project Root: \${PROJECT_ROOT}"
echo ""

# 1. Check Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed or not in PATH."
  echo "Please install Node.js (v18+) from https://nodejs.org/"
  exit 1
fi
NODE_VERSION=$(node -v)
echo "Found Node.js: \${NODE_VERSION}"

# 2. Check package manager when package metadata is present
if [ -f "package.json" ]; then
  if ! command -v ${packageInfo.packageManager} >/dev/null 2>&1; then
    echo "Error: ${packageInfo.packageManager} is not installed or not in PATH."
    echo "Please install ${packageInfo.packageManager} before continuing."
    exit 1
  fi
  PACKAGE_MANAGER_VERSION=$(${packageInfo.packageManager} --version)
  echo "Found ${packageInfo.packageManager}: \${PACKAGE_MANAGER_VERSION}"
fi

# 3. Install dependencies without modifying package.json or vite config
echo ""
if [ -f "package.json" ]; then
  echo "Installing project dependencies with ${packageInfo.installCommand}..."
  ${packageInfo.installCommand}
else
  echo "No package.json found; dependency installation was skipped."
fi

# 4. Report Environment Variables (Will NOT overwrite existing .env or .env.local)
echo ""
echo "========================================"
echo " Environment Variable Check"
echo "========================================"
${envVarShellComments}

if [ -f ".env" ] || [ -f ".env.local" ]; then
  echo ""
  echo "Existing environment file found (.env / .env.local). Preserving existing configuration."
else
  echo ""
  echo "Tip: If your application requires environment variables, create a .env.local file in the project root."
fi

# 5. Development Command
echo ""
echo "========================================"
echo " Setup Completed Successfully!"
echo "========================================"
echo "To start the local development server, run:"
  echo "  ${packageInfo.devCommand ? `${packageInfo.devCommand} -- --logLevel info` : '# No dev script detected'}"
  echo "The default local URL is: http://localhost:5173/"
echo "========================================"
`;

  // Build setup.ps1 content
  const setupPs1 = `# LoExporter Setup Script (Windows PowerShell)
# Navigates to project root, checks prerequisites, installs dependencies, and displays dev instructions.

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path "$ScriptDir\\.."
Set-Location $ProjectRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " LoExporter Setup Helper" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Project Root: $ProjectRoot"
Write-Host ""

# 1. Check Node.js
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js is not installed or not in PATH. Please install Node.js (v18+) from https://nodejs.org/"
    exit 1
}
$NodeVersion = node -v
Write-Host "Found Node.js: $NodeVersion" -ForegroundColor Green

# 2. Check package manager when package metadata is present
if (Test-Path "package.json") {
    if (-not (Get-Command "${packageInfo.packageManager}" -ErrorAction SilentlyContinue)) {
        Write-Error "${packageInfo.packageManager} is not installed or not in PATH. Please install it before continuing."
        exit 1
    }
    $PackageManagerVersion = & ${packageInfo.packageManager} --version
    Write-Host "Found ${packageInfo.packageManager}: $PackageManagerVersion" -ForegroundColor Green
}

# 3. Install dependencies
Write-Host ""
if (Test-Path "package.json") {
    Write-Host "Installing project dependencies with ${packageInfo.installCommand || 'the detected package manager'}..." -ForegroundColor Yellow
    ${packageInfo.installCommand || '# Inspect package.json for the install command.'}
} else {
    Write-Host "No package.json found; dependency installation was skipped." -ForegroundColor Yellow
}

# 4. Report Environment Variables (Will NOT overwrite existing .env or .env.local)
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Environment Variable Check" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
${envVarPsComments}

if ((Test-Path ".env") -or (Test-Path ".env.local")) {
    Write-Host ""
    Write-Host "Existing environment file found (.env / .env.local). Preserving existing configuration." -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "Tip: If your application requires environment variables, create a .env.local file in the project root." -ForegroundColor Gray
}

# 5. Development Command
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host " Setup Completed Successfully!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "To start the local development server, run:" -ForegroundColor White
Write-Host "  ${packageInfo.devCommand ? `${packageInfo.devCommand} -- --logLevel info` : '# No dev script detected'}" -ForegroundColor Cyan
Write-Host "The default local URL is: http://localhost:5173/" -ForegroundColor Gray
Write-Host "========================================" -ForegroundColor Green
`;

  return {
    readme,
    setupSh,
    setupPs1,
    envExample,
  };
}
