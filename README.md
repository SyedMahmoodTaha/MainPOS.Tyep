# Tyep POS for Windows

Tyep POS is an Electron and React point-of-sale app for a host PC and a local-network client PC. Windows installers are built and published by GitHub Actions when a `v*` version tag is pushed.

## First installer and automatic updates

Existing portable users must install the NSIS Setup build once; portable builds do not contain the updater. After that, a published GitHub Release with `latest.yml` lets the installed app find future updates. Before building, make sure the version in `package.json` matches both root version fields in `package-lock.json`.

Before trying the installer on either real POS computer, back up the entire data folder on both PCs:

1. Press **Windows key + R**, type `%APPDATA%`, and press **Enter**.
2. Find the folder named **Tyep POS** and copy the whole folder.
3. Paste the copy somewhere safe, such as a USB drive, and name it with the PC name and date.
4. Do this separately on the host and client. Do not delete the backup or old portable app until the installer has been tested.

The app's current data folder is `%APPDATA%\Tyep POS` (not `%APPDATA%\Tyep`). The installer keeps the existing app name **Tyep**, product name **Tyep**, and app ID `com.tyep.pos`, and the code deliberately keeps that data folder. Orders, users, printer settings, and the SQLite database therefore remain in place when the installer replaces the portable app.

Install the one-time Setup on the host first, open it, and confirm the existing login, orders, and printer still work. Then install the same Setup on the client and confirm it reconnects to the host. Try this first on a non-production PC or a backed-up copy. Keep both PCs on the same app version; the updated client warns when the host reports a different version.

On a brand-new installation with no saved users, Tyep asks you to create a private Admin name, username, and password. Existing saved accounts are not replaced. Set up the host account first; a client will receive it through the existing sync.

After backing up the POS data, open **Settings > Bill printing preference** to choose and preview the **Cashier bill** or **KOT** layout, then save the preference.

## Publishing a new version

Pushing a `v*` tag starts the **Windows Release** workflow. It first checks that the tag exactly matches the app version, then publishes only when the Windows installer, quick tests, coverage, mutation tests, long tests, and packaged-app smoke test pass, the generated report says **PASS**, and both owner sign-offs are complete.

1. Keep the version in `package.json` and both root version fields in `package-lock.json` the same. Do not choose or change the next version until the owner is ready.
2. Before testing on either shop PC, back up the full `%APPDATA%\Tyep POS` folder on both PCs using the steps above. Test the installer and real printers only after those backups are safe.
3. Complete the HL300 hardware test and pilot/UAT checklist, and record the owner, date, and evidence in `OWNER-SIGNOFF.json`. The automated tests and fake printers cannot complete these owner checks.
4. Confirm the latest Windows test run is green, `TEST-REPORT.md` says **PASS**, and both owner sign-offs say **DONE**.
5. Only then should the owner choose the version and push its matching `v*` tag. The workflow then creates the public GitHub Release with the Setup installer and `latest.yml`.

The updater only checks published GitHub Releases, not Actions artifacts. Do not delete or overwrite assets from older releases. No personal access token is stored in the app; the workflow uses GitHub's built-in token.

When a new update is ready, Tyep shows **Restart now** or **Later**. It never restarts by itself. Restart only when no sale or checkout is open, and update the host and client together. If an update cannot be found or installed, check the public Releases page and the log at `%APPDATA%\Tyep POS\updater.log`.

## Security

The build no longer packages login passwords. The first Admin password is created on the PC and saved with its user data; it is not embedded in the installer. Remove the old `VITE_ADMIN_*` and `VITE_CASHIER_*` values from GitHub Actions secrets after deploying this change, and change passwords that were used by previous portable builds.

Never commit `.env` files, account passwords, generated installers or POS database files. A local `.env` may be used for private development-only Firebase settings; it must remain ignored and must not contain POS login credentials.

## Local development

Use Node.js 22, matching the Windows build workflow:

```powershell
npm ci
npm run dev
```

In another terminal, `npm run desktop` builds and opens Electron. On a clean development profile, create an Admin account on the first-run screen. `npm run lint` checks the source, `npm run build` builds the renderer, and `npm run dist` creates a local Windows installer without publishing it.

In New Order, Favourites and Frequently Used stay pinned above other categories. Frequently Used ranks products by quantity in completed orders. Bill and token numbers roll over at 03:00 local time. If saved orders remain open or carts are held, closing the POS prompts before it exits; Close Anyway does not settle or complete them.

Developer Mode now supports removing menu categories while moving their products to a remaining category. Global search can find any account from a cashier or manager session; selecting one signs out and still requires that account's password. New orders require an order type before Save or KOT. Inventory tracks shared ingredients and per-menu-item recipe usage; stock is received by package with a base-unit conversion and expiry date, then deducted from unexpired batches when an order is marked completed. This lets one ingredient, such as a cheese slice, be shared across multiple menu items. Inventory can be searched and filtered; archive discontinued ingredients to hide them while retaining stock and recipe history. The Inventory page's global switch can disable inventory checks and deductions for POS orders.

The Home Quick Actions include New Order, Tables, Orders, Delivery, and Printer Settings. The mobile-first Delivery PWA, Firebase setup, rider workflow, and deployment notes are in [DAPP/README.md](./DAPP/README.md).

On Home, press Space for New Order, T for Tables, O for Orders, or Ctrl+Space to focus global search. In New Order, press I for Item Code, S for menu search, or K for KOT search. These shortcuts do not intercept typing in fields or dialogs.

Version 2.3.1 introduced the one-time installer migration, automatic updates, safer account setup, and printer fixes without changing the POS database layout.
