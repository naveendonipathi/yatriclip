# YatriClip

YatriClip is a privacy-first Chrome/Edge side-panel extension for saving contact and traveller/pilgrim details on your device and copying individual values with one click—without reading or modifying any web page.

## Features

- **Side Panel Workflow:** Opens from the toolbar icon or with `Alt+Shift+Y` (customizable at `chrome://extensions/shortcuts`) and stays open alongside booking forms.
- **Contact & Pilgrim Details:**
  - **Contact:** Mobile, Email, City, State, Country, Pincode
  - **Pilgrims (up to 500):** Full name, Age, Gender, ID type (`Aadhaar`, `Passport`, `PAN`, `Voter ID`, `Driving licence`), and ID number
- **One-Click & Guided Copying:**
  - Click **Copy** next to any field to copy that value.
  - Use **Step through all**, **Step through contact**, or **Step** on any pilgrim card to step through values sequentially with **Copy and next**, **Skip**, and **Stop**.
- **Privacy & Masking:**
  - ID numbers are masked on screen (last 4 digits shown) and excluded from hover tooltips.
  - All data stays in `chrome.storage.local` on your device—no accounts, no servers, no analytics, no network requests, and no host permissions.
- **Backup & Reset:** Export or import JSON backups locally, or remove everything with **Clear all data**.

## Requirements

- Desktop Chrome or Chromium-based browser (e.g. Edge) **version 116 or newer** (required for the Side Panel API).

## Load Unpacked Locally

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the [`yatriclip-store`](yatriclip-store/) folder (the folder containing `manifest.json`).

## Repository Structure

- `yatriclip-store/` — Unpacked Manifest V3 extension source (`manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`, `icons/`)
- `yatriclip-store.zip` — Packaged archive ready for Chrome Web Store upload
- `privacy-policy.html` — Standalone privacy policy page
- `store-listing.md` — Chrome Web Store listing copy, permission justifications, and checklist
- `promo-tile-440x280.png` — Chrome Web Store small promo tile (`440x280`)

## Security Note

Saved details in `chrome.storage.local` and exported `.json` backup files are **not encrypted**. Do not use on shared computers, keep exported backups private, and use **Clear all data** when finished.

## Disclaimer

Independent tool. Not affiliated with, endorsed by, or connected to any temple authority or booking website.
