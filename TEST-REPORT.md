# Tyep POS Test Report

## Test areas

| Area | Ran | Passed | Failed | Skipped | Status / skip reason |
|---|---:|---:|---:|---:|---|
| A. Bill math and data | 7 | 7 | 0 | 0 | PASS |
| B. Bill layout rendering | 2 | 2 | 0 | 0 | PASS |
| C. Print pipeline with fake printers | 25 | 25 | 0 | 0 | PASS |
| D. Button-flow state machine | 7 | 7 | 0 | 0 | PASS |
| E. Settings migration | 22 | 22 | 0 | 0 | PASS |
| F. Host/client sync | 90 | 90 | 0 | 0 | PASS |
| G. Auto-update | 1 | 1 | 0 | 0 | PASS |
| H. Security and input validation | 1 | 1 | 0 | 0 | PASS |
| I. Data safety | 1 | 1 | 0 | 0 | PASS |
| J. Soak and performance | 0 | 0 | 0 | 1 | NOT RUN — tests/long/print-soak.test.js (no result file; NOT RUN) |
| K. Installed-app startup smoke | 0 | 0 | 0 | 1 | NOT RUN — tests/e2e/packaged-smoke.spec.js (no result file; NOT RUN) |
| L. Real-hardware checklist | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| M. Table fill-and-clear cycles | 1 | 1 | 0 | 0 | PASS |
| N. Black-box robot cashier | 1 | 1 | 0 | 1 | PARTIAL — tests/e2e/installed-cashier.spec.js (no result file; NOT RUN) |
| O. Test-design techniques | 1 | 1 | 0 | 0 | PASS |
| P. Negative, fuzz and destructive | 1 | 1 | 0 | 0 | PASS |
| Q. Fault injection and recovery | 1 | 1 | 0 | 0 | PASS |
| R. Compatibility and conversion | 1 | 1 | 0 | 0 | PASS |
| S. Localization, accessibility and usability | 1 | 1 | 0 | 0 | PASS |
| T. Date and time | 1 | 1 | 0 | 0 | PASS |
| U. Baseline, regression and benchmark | 1 | 1 | 0 | 0 | PASS |
| V. Mutation, coverage and static analysis | 3 | 3 | 0 | 0 | PASS |
| W. Concurrency, load and volume | 1 | 1 | 0 | 0 | PASS |
| X. Pilot and acceptance testing | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| Y. Test management and documentation | 2 | 2 | 0 | 0 | PASS |

**Overall:** FAILED
**Totals:** 171 ran, 171 passed, 0 failed, 3 skipped.

## Failures

| Test name | Area | Error | File |
|---|---|---|---|
| None recorded | — | No failing test result was recorded. | — |

## Runner areas

| Area | Command result | Duration | Output |
|---|---|---:|---|
| Static analysis | PASS | 385 ms | `test-results/run-all/01-static-analysis.log` |
| Production build | PASS | 950 ms | `test-results/run-all/02-production-build.log` |
| Unit and integration | PASS | 1766 ms | `test-results/run-all/03-unit-and-integration.log` |
| Coverage | PASS | 2081 ms | `test-results/run-all/04-coverage.log` |
| Installed-app smoke and cashier robot | PASS | 3791 ms | `test-results/run-all/05-installed-app-smoke-and-cashier-robot.log` |

## Skipped / incomplete areas

- **J Soak and performance:** tests/long/print-soak.test.js (no result file; NOT RUN)
- **K Installed-app startup smoke:** tests/e2e/packaged-smoke.spec.js (no result file; NOT RUN)
- **N Black-box robot cashier:** tests/e2e/installed-cashier.spec.js (no result file; NOT RUN)
- **L Real-hardware checklist:** Owner must complete real hardware/pilot validation; automation cannot perform it.
- **X Pilot and acceptance testing:** Owner must complete real hardware/pilot validation; automation cannot perform it.
