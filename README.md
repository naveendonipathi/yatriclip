# YatriClip

YatriClip is a privacy-first Chrome/Edge side-panel extension for saving contact and traveller/pilgrim details on your device and copying individual values with one click—without reading or modifying any web page.

## Features

- **Side Panel Workflow:** Opens from the toolbar icon or with `Alt+Shift+Y` (customizable at `chrome://extensions/shortcuts`) and stays open alongside booking forms.
- **Trip Profiles / Templates:** Create, rename, duplicate, and switch between saved contact + pilgrim sets (e.g., *Family*, *Parents*, *Group Trip*).
- **Contact & Pilgrim Details:**
  - **Contact:** Mobile, Email, City, State, Country, Pincode
  - **Pilgrims (up to 500 per profile):** Full name, Age, Gender, ID type (`Aadhaar`, `Passport`, `PAN`, `Voter ID`, `Driving licence`), and ID number
- **Field Visibility & Selection:**
  - Tick which Contact or Pilgrim fields to show (from the **Fields** toggle or inside any edit/new form)—unticked fields stay hidden on cards, stepper, and summary without losing saved values.
  - Check or uncheck which pilgrims to include before stepping through or copying a summary.
  - Reorder pilgrim cards up or down (`↑` / `↓`), and choose **Contact first** or **Pilgrims first** order.
  - Click **Copy** next to any field, **Copy summary** for a formatted text overview, or **Step through selected** with **active row highlighting**, **Copy and next**, **Skip**, and **Stop**.
- **Privacy & Security:**
  - ID numbers are masked on screen (last 4 digits shown) and excluded from hover tooltips.
  - **Encrypted Backups:** Export/import `.json` backups as plain text or optionally encrypted with a passphrase (`PBKDF2-SHA256` + `AES-GCM` via Web Crypto).
  - **Optional Panel PIN Lock:** Lock the side panel locally with a salted `PBKDF2-SHA256` passphrase hash, including manual lock and auto-lock when hidden or after 5 minutes idle.
  - All data stays in `chrome.storage.local` on your device—no accounts, no servers, no analytics, no network requests, and no host permissions.

## Requirements

- Desktop Chrome or Chromium-based browser (e.g. Edge) **version 116 or newer** (required for the Side Panel API).

## Load Unpacked Locally

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the [`yatriclip-store`](yatriclip-store/) folder (the folder containing `manifest.json`).

## Repository Structure

- `yatriclip-store/` — Unpacked Manifest V3 extension source (`manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`, `icons/`)
- `yatriclip-store.zip` — Packaged archive (`v1.3.0`) ready for Chrome Web Store upload
- `privacy-policy.html` — Standalone privacy policy page
- `store-listing.md` — Chrome Web Store listing copy, permission justifications, and checklist
- `promo-tile-440x280.png` — Chrome Web Store small promo tile (`440x280`)

## Security Note

Saved details in `chrome.storage.local` are **not encrypted** (the optional PIN lock protects the extension UI locally). Use a passphrase when exporting backups, avoid shared computers, and use **Clear all data** when finished.

## Disclaimer

Independent tool. Not affiliated with, endorsed by, or connected to any temple authority or booking website.
