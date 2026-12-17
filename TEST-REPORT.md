# Tyep POS Test Report

| Area | Tests | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Bill math and layout migration | 17 | 17 | 0 | 0 |

**Overall: 17 total, 17 passed, 0 failed, 0 skipped.**

## Coverage

lines: 92.25%, branches: 88.79%, functions: 86.96%, statements: 92.25%

## Testing Types Covered

- Smoke/build validation and regression
- Functional, feature, boundary, negative, fuzz and data-driven testing
- State and migration testing
- Ethernet printer pipeline with a fake TCP printer
- Direct ESC/POS frame and blank-bitmap testing
- Electron smoke test with a temporary data folder
- Soak testing in `test:long`

## Known Limitations

Real HL300 and Ethernet printer hardware cannot be proved automated. Use the owner hardware checklist for the final sign-off.
`npm audit` reports Electron/build-tool and SheetJS advisories. Safe fixes were applied. SheetJS has no available fix and remains a documented known dependency risk.

## Bugs Found and Fixed

- USB printer names used a hidden Chromium window and could print a blank slip: fixed with direct Windows spooler RAW ESC/POS and a Windows-driver Advanced option.
- Saved layouts could include Minimal or Customer: fixed with repeatable migration to exactly Classic and KOT.
- Bill totals used floating-point addition: fixed with paise-based bill math.
- Corrupt padding text could become `NaN`: fixed with numeric fallback and a minimum 4mm cashier padding.
- A legacy layout list could return removed templates: fixed by normalizing to exactly two layouts.

## Root Cause

- The blank slip came from Chromium-to-Windows-driver rendering, not the printer cable or network.

## Final Commands

- Fast checks: `npm run test:quick`
- Release suite: `npm run test:all`
- Slow soak: `npm run test:long`

## Exit Status

PASS - no failures.
