# Next Steps

## Current status

- The owner reports that cashier bills print on the HL300.
- The two shared photos show readable bill text. The owner asked to keep the app logo in its original blue color while receipts use a black logo.
- The owner wants the previous KOT bill layout. Keep the existing KOT unchanged; do not redesign it.
- The app logo was restored to its original blue transparent image (`public/Logo.png`). The current black transparent artwork is now a separate printer-only asset (`public/Logo-print.png`), preserving the existing receipt logo.
- Custom PNG logos now use the saved Logo darkness setting and a dithered black-and-white conversion; Printer Settings explains that a transparent or white logo background works best.
- The Mac app was rebuilt as version 2.3.4 and verified to include both logo images. The first attempt failed during a native SQLite rebuild; the installed ARM64 SQLite prebuild was verified with Electron and the package then completed with native rebuilding disabled.
- The latest local focused logo/print tests passed: 22 tests. The renderer build and static checks passed; static analysis reports existing warnings.
- Windows test run 8 completed successfully for installer build, quick tests, coverage, packaged-app smoke and the installed cashier robot (2,000 fake-printer orders). Mutation and long tests were skipped, so the overall test report remains INCOMPLETE.
- The run 8 installer includes the printer logo improvement and table eye-button removal, but predates the restored blue app logo and separate `Logo-print.png` asset. A fresh Windows build is needed for those changes.
- The local branch contains commit `06b419b`, which also includes a separate `pro` file. Do not push that commit or expose that file. Send only the reviewed app/logo/test changes through a clean branch.
- Client host-only conversion remains deferred.
- The owner has requested a release, but no release tag or release has been created because release gates remain incomplete.

## Work to do next

1. Push a clean branch containing only the reviewed app-color restoration, printer-only logo asset, and its regression test; leave the unrelated `pro` file out.
2. Verify the fresh Windows installer, quick tests, coverage, packaged-app smoke, and robot cashier results. Keep the previous KOT layout unchanged.
3. Update `TEST-REPORT.md` only from actual test results. Mutation/long tests and the owner hardware/pilot checks remain incomplete; no report can mark the release ready before these gates pass.
4. Do not create a tag or publish a release. The owner makes the final release decision after required gates and real-printer review.

## Safety notes

- Keep the working printer configuration unchanged until a new build is checked.
- Before installing an updated build on a shop PC, close Tyep and make a separate backup copy of `%APPDATA%\\Tyep POS`. Never delete or overwrite the existing data.
- Do not install a test build on the client PC while client host-only changes are deferred.
- Never push the unrelated `pro` file; it is not part of this POS update.
