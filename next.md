# Next Steps

## Current status

- The owner reports that cashier bills print on the HL300.
- The two shared photos show readable bill text. The owner asked to keep the app logo in its original blue color while receipts use a black logo.
- The owner wants the previous KOT bill layout. Keep the existing KOT unchanged; do not redesign it.
- The app logo was restored to its original blue transparent image (`public/Logo.png`). The current black transparent artwork is now a separate printer-only asset (`public/Logo-print.png`), preserving the existing receipt logo.
- Custom PNG logos now use the saved Logo darkness setting and a dithered black-and-white conversion; Printer Settings explains that a transparent or white logo background works best.
- The Mac app was rebuilt as version 2.3.4 and verified to include both logo images. The first attempt failed during a native SQLite rebuild; the installed ARM64 SQLite prebuild was verified with Electron and the package then completed with native rebuilding disabled.
- The latest local quick unit/integration run passed: 141 tests, 0 failures. The renderer build and static checks passed; static analysis reports existing warnings. Focused logo/print checks passed: 22 tests.
- Windows test run 8 completed successfully for installer build, quick tests, coverage, packaged-app smoke and the installed cashier robot (2,000 fake-printer orders). Mutation and long tests were skipped, so the overall test report remains INCOMPLETE.
- The run 8 installer includes the printer logo improvement and table eye-button removal, but predates the restored blue app logo and separate `Logo-print.png` asset.
- The logo changes and image regression tests are pushed cleanly on `copilot/area-v-windows-logo-color` at commit `ad3382b`; the unrelated `pro` file was excluded.
- Windows test run 10 completed successfully: installer build, quick tests (141 passed), coverage (99.38% statements, 97.33% branches, 100% functions, 99.54% lines), packaged-app smoke, and the 2,000-order installed-app fake-printer robot all passed.
- The `Tyep-Setup-test` artifact for run 10 is available from the run page and expires after 14 days. Mutation and long tests were skipped for this branch push.
- Order-list reordering fix is implemented and ready for clean-branch validation. The host now preserves each order's original host timestamp and sequence, merges client changes with host orders, and sends the merged list back instead of the client's incomplete list. Local quick tests pass (144); the renderer builds successfully. The new Windows installer has not yet been tested on the shop PCs.
- Bill and KOT number counters are still local to each PC; this change stabilizes order-list positions but does not yet solve duplicate bill/KOT numbers.
- The original local branch still has commit `06b419b`, which includes the separate `pro` file. Do not push that commit or expose that file.
- Client host-only conversion remains deferred.
- The owner has requested a release, but no release tag or release has been created because release gates remain incomplete.

## Work to do next

1. If ready to try the test installer, first back up `%APPDATA%\\Tyep POS` on both PCs. Install it on the host only; client host-only changes are still deferred. Keep the backup untouched.
2. Wait for the new Windows CI run to finish, then use its test installer only after the automated checks pass.
3. Keep the previous KOT layout unchanged. The Windows fake-printer tests cannot prove the physical receipt logo or printer output; the owner still needs to check it on the HL300.
4. Mutation/long tests and the owner hardware/pilot checks remain incomplete; `TEST-REPORT.md` stays INCOMPLETE until those gates pass.
5. Do not create a tag or publish a release. The owner makes the final release decision after required gates and real-printer review.

## Safety notes

- Keep the working printer configuration unchanged until a new build is checked.
- Before installing an updated build on a shop PC, close Tyep and make a separate backup copy of `%APPDATA%\\Tyep POS`. Never delete or overwrite the existing data.
- Do not install a test build on the client PC while client host-only changes are deferred.
- Never push the unrelated `pro` file; it is not part of this POS update.
