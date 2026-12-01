# YatriClip

YatriClip is a privacy-first Chrome/Edge side-panel extension for saving contact and traveller/pilgrim details on your device and copying individual values with one click—from the side panel or an optional per-site floating widget.

## Features

- **Side Panel Workflow:** Opens from the toolbar icon or with `Alt+Shift+Y` (customizable at `chrome://extensions/shortcuts`) and stays open alongside booking forms.
- **Optional Draggable Floating Widget:** Click **Float widget** to grant optional permission for a specific HTTPS domain (e.g., `booking-site.com`) and pin a draggable **Copy and next / Skip / Stop** box anywhere on screen. Still strictly clipboard-only (you paste with `Ctrl+V` yourself), never reads page content, never displays raw ID numbers on the page, and can be revoked per site anytime.
- **Trip Profiles / Templates:** Create, rename, duplicate, and switch between saved contact + pilgrim sets (e.g., *Family*, *Parents*, *Group Trip*).
- **Contact & Pilgrim Details:**
  - **Contact:** Mobile, Email, City, State, Country, Pincode
  - **Pilgrims (up to 500 per profile):** Full name, Age, Gender, ID type (`Aadhaar`, `Passport`, `PAN`, `Voter ID`, `Driving licence`), and ID number
- **Field Visibility, Selection & Ordering:**
  - Tick which Contact or Pilgrim fields to show (from the **Fields** toggle or inside any edit/new form)—unticked fields stay hidden on cards, stepper, and summary without losing saved values.
  - Check or uncheck which pilgrims to include (selected cards stay at the top, unselected move below).
  - Reorder pilgrim cards up or down (`↑` / `↓`), and switch layout & step order between **Contact first** and **Pilgrims first**.
  - Click **Copy** next to any field, **Copy summary** for a formatted text overview, or **Step through selected** with **active row highlighting**, **Copy and next**, **Skip**, and **Stop**.
- **Privacy & Security:**
  - ID numbers are masked on screen (last 4 digits shown) and excluded from hover tooltips.
  - **Encrypted Backups:** Export/import `.json` backups as plain text or optionally encrypted with a passphrase (`PBKDF2-SHA256`, 600,000 iterations + `AES-GCM` via Web Crypto).
  - **Optional Panel Passphrase Lock:** Lock the side panel locally with a salted `PBKDF2-SHA256` hash (minimum 6 characters), including manual lock and auto-lock when hidden or after 5 minutes idle.
  - All data stays in `chrome.storage.local` on your device—no accounts, no servers, no analytics, no network requests, and zero mandatory website permissions on install.

## Requirements

- Desktop Chrome or Chromium-based browser (e.g. Edge) **version 116 or newer** (required for the Side Panel API).

## Load Unpacked Locally

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the [`yatriclip-store`](yatriclip-store/) folder (the folder containing `manifest.json`).

## Repository Structure

- `yatriclip-store/` — Unpacked Manifest V3 extension source (`manifest.json`, `background.js`, `shared.js`, `widget.js`, `popup.html`, `popup.css`, `popup.js`, `icons/`)
- `yatriclip-store.zip` — Packaged archive (`v1.4.0`) ready for Chrome Web Store upload
- `privacy-policy.html` — Standalone privacy policy page
- `store-listing.md` — Chrome Web Store listing copy, permission justifications, and checklist
- `promo-tile-440x280.png` — Chrome Web Store small promo tile (`440x280`)

## Security Note

Saved details in `chrome.storage.local` are **not encrypted** (the optional passphrase lock protects the extension UI locally). Use a passphrase when exporting backups, avoid shared computers, and use **Clear all data** when finished.

## Disclaimer

Independent tool. Not affiliated with, endorsed by, or connected to any temple authority or booking website.
