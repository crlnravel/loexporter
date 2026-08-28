# LoExporter Privacy Policy Draft

Status: draft pending publisher identity, contact details, and legal review.

## Scope

LoExporter is a browser extension with one purpose: export accessible source
files from a user-invoked Base44 project tab into a local ZIP archive.

## Data Processed

When the user invokes an export, LoExporter processes the active tab URL,
project metadata, file paths, file contents, file sizes, and SHA-256 checksums.
These values are needed to discover, validate, report, and package the chosen
project. The extension does not intentionally retrieve Base44 private secret
storage values.

Secret-bearing `.env`, `.env.local`, and other non-example `.env.*` files are
skipped. Safe `.env.example`, `.env.sample`, and `.env.template` files may be
included. The export manifest records skipped-file reasons but never records
their values.

## Use and Sharing

Processed data is used only to create the requested archive, manifest, setup
helpers, progress state, and local download. LoExporter has no upload,
telemetry, analytics, advertising, or remote-code path. Project source is not
sent to LoExporter-operated servers or third parties by the extension.

The browser may continue to make requests required by the Base44 page itself.
LoExporter does not replace or intercept those requests in its production
entry points.

## Storage and Retention

The ZIP is stored wherever the user selects through the browser download
flow. LoExporter keeps only short-lived export progress and terminal status in
the extension's local IndexedDB state so the popup can recover after a page
close or service-worker restart. Expired state is ignored after 30 minutes.

The user can remove the downloaded archive and browser extension data through
the browser's normal controls.

## Permissions

- `activeTab`: inspect only the tab on which the user invokes the extension.
- `scripting`: read visible page state and interact with the Base44 file-tree UI
  in the active tab.
- `downloads`: save the locally assembled ZIP through the browser.

No broad host permission, cookies permission, debugger permission, webRequest
permission, externally connectable endpoint, or persistent content script is
used.

## User Choice and Security

The popup discloses that the active tab is read and that source is packaged
locally. Users should export only projects they own or are authorized to
access. LoExporter does not bypass authentication, subscription controls, or
security features.

DYOR / use at your own risk: users are responsible for complying with Base44's
Terms of Service and applicable law. This notice is not legal advice and does
not override any platform terms.

## Contact

Publisher contact: [ADD PUBLISHER CONTACT BEFORE PUBLICATION]

This draft must be reviewed and completed before any Chrome Web Store listing.
