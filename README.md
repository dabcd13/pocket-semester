# Pocket Semester

A local-first money tracker for Indian college students. Record pocket money, mess and hostel costs, UPI payments and cash spending. See a daily spending estimate based on the money you have, your next allowance date and bills coming due.

© 2026 dabcd13. All rights reserved. See the [copyright and reuse terms](COPYRIGHT.md).

![A student counting cash at a campus canteen](docs/media/cover.jpg)

[Download the 12-second tour (MP4)](https://github.com/dabcd13/pocket-semester/raw/refs/heads/main/docs/media/tour.mp4) · Open the sample ledger and explore a personal AI spending review.

<details>
<summary>Preview a screen from the tour</summary>

![The spending review in Pocket Semester](docs/media/preview.jpg)

</details>

![Pocket Semester overview with sample data](docs/dashboard.png)

## Try it in your browser

**Double-click `dist/index.html`** to start without installing anything. Select **Try sample data** to explore the semester ledger. **AI review** can explain your recorded figures or test a purchase and a delayed allowance. Use your preferred chat assistant, or connect a model through the desktop server. See the [personal AI guide](docs/PERSONAL-AI.md).

To run the desktop server, install [Node.js 22 or newer](https://nodejs.org/). In this project folder run:

```sh
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Choose **Try sample data** to explore a fictional allowance, campus spending and a hostel bill. Exit sample mode when you want to create your own records. Sample edits stay in memory.

## Use your own records

1. Open **Budget**. Enter your balance before the first transaction in your history, your next allowance date and any monthly category caps.
2. Add upcoming bills so the daily estimate reserves the money you owe. When you pay a listed bill, choose **Record payment** to add the expense and remove the reserve in one step.
3. Add income and expenses manually, paste a transaction alert using **Import SMS**, or upload a CSV from **Transactions**.
4. Open **Settings** to export an encrypted backup. To transfer your data, open Settings on the other device, select that file and enter its passphrase. Restoring replaces that device's current records.

### Transaction SMS

Share a single completed text alert to Pocket Semester on Android, or paste one into either app. Example:

```text
A/c XX31 debited by INR 125.50 to Campus Mess on 04/12/26 via UPI. Avl Bal INR 9,000.
```

The parser looks for one INR amount and a clear debit or credit direction. Review the extracted date, merchant and category before saving. It assumes today's date when the alert lacks a supported date and tells you when it does. Formats vary between banks, so use manual entry for an unclear alert. The Android app does not request SMS permissions or scan your inbox.

### CSV

Download the template in **Transactions**. Required headers are `date,name,kind,amount,category,method`. Use a date such as `2026-12-04`, a positive amount such as `125.50`, and a kind of `expense` or `income`. The app shows the first ten valid records and how many will import. Entries with matching date, direction, amount, payment method and normalized name are counted against already recorded entries. Review this count before importing. See the in-app category and method selectors for supported values.

### Safe-to-spend estimate

The app totals your opening balance and recorded income, subtracts recorded expenses, then reserves unpaid bills due by your next allowance date, including overdue bills. It divides the remaining amount by the number of calendar days left, beginning today and ending the day before your allowance. A shortfall shows a daily estimate of ₹0. Monthly caps track calendar-month spending independently of this calculation.

## Android

Open the `android` folder in [Android Studio](https://developer.android.com/studio) with JDK 17, Android SDK 35 and Gradle 8.11.1 installed. This project uses an installed Gradle distribution. Select it in Android Studio if prompted. Run the `app` configuration on a device or emulator.

To build a debug APK from the repo root with the same tools:

```sh
gradle -p android :app:assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`. The **Verify apps** GitHub Actions workflow also builds and uploads a debug APK. The app targets Android API 35 and supports API 26 or higher with an up-to-date Android System WebView. Use the [Android checklist](docs/ANDROID-CHECKLIST.md) to verify native sharing and file picking on a device.

## Project layout

| Path | Purpose |
|---|---|
| `web/` | Browser UI, state validation, budgeting, parsers and backup encryption |
| `dist/index.html` | Standalone app bundled for the browser and Android |
| `scripts/` | Build script, loopback desktop server and optional personal AI adapters |
| `android/` | Android shell, bundled web assets, share target and system file picker |
| `test/` | Parser, budget, data validation and encrypted backup tests |
| `.github/workflows/` | Verification, debug APK artifact and optional browser deployment |

After editing source, run `npm ci`, `npm run build` and `npm test`. Bundled DM Sans typography and its license are in `assets/fonts/`. esbuild is used during development. The generated interface loads its scripts and font from the standalone file. The Android shell bundles the same web code in the APK.

## Privacy

The tracker runs locally without a bank connection or sign-in. Optional desktop AI sends the displayed brief to the model you configure when you choose **Send displayed brief**. Saved transactions and settings are scoped to this browser profile and origin, or to the installed Android app. They use local storage and are not separately encrypted at rest. Keep a backup before clearing browser or app data. Exported files use AES-256-GCM with a PBKDF2-SHA-256 key derived from your passphrase. Keep the passphrase safely. The same passphrase is required to restore the file.

Use fictional inputs when making demos or screenshots. Run on localhost or an origin you control for personal data. A hosted browser version loads code from its host, and pages under the same origin can share browser storage.

## Put it on GitHub

Start with the [publishing guide](docs/PUBLISHING.md). It explains how to upload the source, share a repository link and optionally publish a browser demo.
