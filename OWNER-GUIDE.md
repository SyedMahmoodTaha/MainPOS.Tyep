# Tyep POS Owner Guide

## Back Up Both PCs

1. On the Host PC, press **Windows + R**.
2. Type `%APPDATA%`, then press **Enter**.
3. Open `Tyep POS`, copy the whole folder, and save it to a USB drive as `HOST-YYYY-MM-DD`.
4. Repeat steps 1-3 on the Client PC using the name `CLIENT-YYYY-MM-DD`.
5. Do not remove or replace these backups until the new build is confirmed.

## Run Tests

1. Open the Tyep project in VS Code.
2. Open the terminal.
3. Run `npm run test:quick`.
4. Before release, run `npm run test:all`.
5. Run `npm run test:long`.
6. A pass means every test has a green result and `TEST-REPORT.md` says `PASS - no failures`.
7. A fail means stop and do not publish.

## Test a Printer

1. Open **Settings**.
2. Select the **Kitchen** printer or network printer.
3. Select the **Cashier** printer or network printer.
4. Leave **Print method** on **Direct (recommended)** unless advanced testing requires Windows driver.
5. Press **Save printer settings**.
6. Press **Print test bill for cashier** and **Print test bill for kitchen**.
7. If a print fails, press **Retry print** after checking the printer is powered on and has paper.

## Backup Restore

1. Close Tyep on the PC.
2. Press **Windows + R**, type `%APPDATA%`, and press **Enter**.
3. Rename the existing `Tyep POS` folder to `Tyep POS - old`.
4. Copy the backup folder to `%APPDATA%` and rename it exactly `Tyep POS`.
5. Open Tyep and confirm the orders, users and printer settings.

## Update

1. Update the Host and Client only after the GitHub Release is complete.
2. Install the Setup on the Host first.
3. Confirm login, orders and printer output.
4. Install the same Setup on the Client.
5. Confirm the Client connects to the Host.
6. If an old build is needed, install the previous Setup from GitHub Releases and restore the matching backup.
