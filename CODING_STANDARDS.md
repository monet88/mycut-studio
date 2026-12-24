# Coding Standards

Judgement-call standards for code review (`integration/` and Phase 1+ work). Mechanical rules (zero `dependencies`, no `"type": "module"`, pure `src/shared/contracts`, manifest SHA-256) are enforced by `pnpm lint`.

- **Single contract source ([ADR 0010](docs/adr/0010-typed-contracts-and-project-migration.md)):** Derive domain, IPC, and HTTP DTO types from `src/shared/contracts/` rather than hand-declaring duplicates in preload, main, or renderer. Preserve unknown keys with `z.looseObject(...)`.
- **Module boundaries ([ADR 0005](docs/adr/0005-module-architecture-main-preload-backend.md)):** Extracted main/backend modules accept paths, settings, and ports via dependencies instead of freezing env/paths at module top level; avoid cross-process globals (`globalThis.__catcutApprovedExportDirs`). Guard lazy `require("electron")` when code must run under plain Node tests.
- **Test seams & helper reuse ([ADR 0007](docs/adr/0007-testing-fixtures-parity-ci.md)):** Test at public HTTP/IPC/CLI/Electron seams, never minified internals. Reuse shared helpers in `tests/helpers/`; keep Vitest (`pnpm test`) free of Electron launches and put `_electron` tests in `tests/e2e/`.
- **Shutdown dialog safety:** Never invoke blocking modal `dialog.showErrorBox` once app teardown (`isQuitting`) has started; log and exit cleanly.
- **Parity honesty ([ADR 0007](docs/adr/0007-testing-fixtures-parity-ci.md), [PARITY-MATRIX.md](docs/PARITY-MATRIX.md)):** Only promote a feature from `A-U` to `A-S` with real execution evidence; never mark mocked behavior as verified parity.
- **Vocabulary ([GLOSSARY.md](GLOSSARY.md)):** Use canonical domain terms (`Project`, `DraftsDir`, `MediaAsset`, `Segment`, `OverlayClip`, `Session token`) in identifiers, tests, and docs.
- **Silent runtime patches:** Apply background polling or worker updates (`proxyStatus`, cache URLs) via a silent store patch (`skipHistory` + `skipAutosave`), never via `applyCommand`, to avoid polluting Undo history or racing backend persistence.
