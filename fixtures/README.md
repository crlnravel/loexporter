# Base44 Regression Fixtures

These directories contain sanitized synthetic known-truth snapshots for adapter and export tests. A real Base44 capture is still required for the live
fidelity gate. Do
not commit cookies, authorization headers, signed asset URLs, API keys, secret
values, or unredacted `.env` files.

## Capture Procedure

1. Use a known-truth Base44 project whose source files were authored by the tester.
2. Open the project in Chrome, invoke the extension only after the page is fully loaded, and record the URL, project identifier, visible tree paths, and loaded Monaco model paths.
3. Capture only the minimum serializable data needed for the failing behavior: metadata, tree nodes, model paths and contents, and selected asset bytes. Prefer the adapter diagnostic probes in a development-only context; do not enable them in the production export path.
4. Remove query strings, fragments, cookies, authorization values, environment secret values, signed URLs, and unrelated application state before saving the snapshot.
5. Store the snapshot under the matching fixture directory with a small expected-output file describing paths, statuses, bytes, and hashes.
6. Add a regression test that consumes the fixture and fails if the adapter or export engine changes the expected result.

## Fixture Layout

Each populated fixture may contain:

- `metadata.json`: sanitized project metadata and source URL.
- `tree.json`: serialized file-tree data or DOM-discovery result.
- `models.json`: sanitized Monaco model paths and text contents.
- `expected.json`: expected discovery, status, path, size, and SHA-256 results.
- `assets/`: only non-sensitive binary fixtures required for byte-round-trip tests.

The six fixture categories are `minimal`, `nested`, `backend-functions`,
`many-files`, `assets`, and `malformed`. A live capture is not a release gate
until its snapshot is sanitized and checked into one of these directories.
