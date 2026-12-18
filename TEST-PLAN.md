# Tyep POS Release Test Plan

## Scope

The release gate protects bill math, printer output, layout migration, Electron startup, and the generated build. Real printer, 100,000-order, Windows-host, and live-restaurant behavior require hardware checks.

## Commands

- `npm run test:quick`: unit and integration tests.
- `npm run test:coverage`: unit/integration tests with the 90% branch-coverage gate on each critical file.
- `npm run test:mutation`: Stryker mutation testing on bill math, print core, button flow, layout migration, and host/client sync (minimum score 80%).
- `npm run test:e2e`: Electron smoke test; the installed-app cashier robot is enabled only when `TYEP_INSTALLED_EXE` points to the installed Windows executable.
- `npm run test:long`: extended fake-printer soak test.
- `npm run test:area -- <letter>`: run one available test area at a time; each run saves its actual counts and outcome under `test-results/areas/`. Areas L and X stay owner-only and are recorded as requiring owner action.
- `npm run test:all`: oxlint, build, unit/integration tests, coverage, Electron smoke, mutation, long suite, and report.

## Environment

Set `TYEP_USER_DATA` to a temporary folder for isolated tests. Tests must not use `.env` values or saved passwords and must not send jobs to real printers.

## Exit Criteria

The release is blocked unless:

- `npm run test:all` has zero failures.
- Each critical source file has at least 90% branch coverage; line and function counts are reported per file.
- Stryker mutation score is at least 80% overall and for each critical-file target; every survivor has a written explanation.
- Windows `windows-test-build` passes the test suite, creates a non-publishing NSIS artifact, silently installs it, and passes installed-app K and N.
- The Windows installer artifact is built independently of test gates, so a failed test does not prevent the test installer from being uploaded. Coverage, mutation, long tests, and installed-app checks run in separate jobs; the heavy mutation and long jobs also run in the nightly Windows workflow.
- Area L (real HL300 hardware) and area X (pilot/UAT) require owner evidence, signed checklists, and completed entries in `OWNER-SIGNOFF.json`. They cannot be inferred from CI.
- Do not release until the owner completes L and X and reports the real printer result.
