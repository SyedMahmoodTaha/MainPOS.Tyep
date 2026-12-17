# Tyep POS Release Test Plan

## Scope

The release gate protects bill math, printer output, layout migration, Electron startup, and the generated build. Real printer, 100,000-order, Windows-host, and live-restaurant behavior require hardware checks.

## Commands

- `npm run test:quick`: unit and integration tests.
- `npm run test:coverage`: unit/integration tests with the 80% coverage gate.
- `npm run test:e2e`: Electron smoke test using a temporary data folder.
- `npm run test:long`: slow soak test.
- `npm run test:all`: lint, build, fast tests, coverage, Electron smoke test, and report.

## Environment

Set `TYEP_USER_DATA` to a temporary folder for isolated tests. Tests must not use `.env` values or saved passwords and must not send jobs to real printers.

## Exit Criteria

The release is blocked unless:

- `npm run test:all` has zero failures.
- `npm run test:long` has zero failures on the same commit.
- Coverage is at least 80%.
- The Windows packaged-app smoke test passes.
- The real-hardware checklist is signed.
- A data-folder backup exists on both PCs.
