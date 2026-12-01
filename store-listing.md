# YatriClip: Chrome Web Store listing text

Copy each section into the matching field in the Developer Dashboard.

## Name
YatriClip

## Summary (max 132 characters; it is the manifest description too)
Save pilgrim details on your device and copy values in one click from the side panel or an optional floating widget.

## Category
Productivity (Workflow & Planning)

## Language
English

## Detailed description
YatriClip is a small helper for people who book travel or visit tickets for a group and are tired of retyping the same names, ages, and contact details.

Save each person's details once. Then open the side panel, click Copy next to any value, and paste it into the form yourself.

What you can do
- Create and switch between trip profiles (e.g., Family, Parents, Group Trip) and duplicate or rename them.
- Save contact details: mobile, email, city, state, country, pincode.
- Save people (up to 500 per profile): full name, age, gender, ID type, ID number.
- Check which fields to show (both Contact and Pilgrim fields), check which people to include, reorder cards up or down, and choose Contact-first or Pilgrims-first order.
- Copy any single value with one click, or use "Copy summary" for a formatted text summary.
- Step through selected values in order with active row highlighting, Copy and next, Skip, and Stop.
- Open the panel from the toolbar or with Alt+Shift+Y. The side panel stays open while you click around a page.
- Optional draggable floating widget: enable per HTTPS site so you can keep a small Copy and next box anywhere on screen (you still paste with Ctrl+V yourself).
- Export and import backups (optionally encrypted with AES-GCM using your passphrase), or lock the panel with an optional local passphrase (6+ characters).

Built to be private
- All details stay in your browser on your device.
- No accounts, no servers, no analytics, no network requests.
- It does not read web page content or auto-fill forms. It only puts the value you click onto your clipboard (and only shows the floating widget on HTTPS websites you explicitly enable).
- ID numbers are partly hidden on screen (last four digits shown) and never shown inside the floating widget.

Good to know
- Works in Chrome or Edge 116 or newer on desktop. It does not run in mobile browsers.
- Saved details in browser storage are not encrypted (the optional passphrase lock hides the UI locally). Do not use it on a shared computer, and use "Clear all data" when finished.
- Unencrypted backup files are plain text and contain ID numbers; use an export passphrase or keep the file private.

Independent tool. Not affiliated with, endorsed by, or connected to any temple authority or booking website.

## Single purpose description
Store a user's contact and traveller details locally and copy individual values to the clipboard on request.

## Permission justifications
- storage: Saves the details the user enters (contact and traveller information) in chrome.storage.local so they persist between sessions, and syncs temporary stepper/lock state in chrome.storage.session. Nothing is sent off the device.
- clipboardWrite: Copies the single value the user clicks to the system clipboard so they can paste it into a form.
- sidePanel: Shows the extension's interface in the browser side panel, so it stays open while the user clicks and pastes into form fields on a page.
- scripting & optional_host_permissions: Used only if the user explicitly opts in via "Float widget" for a specific HTTPS domain (e.g. a booking portal) to inject the draggable copy-only floating widget (`widget.js`) on that site. Zero site permissions are granted on install, and the user can revoke any site anytime.
- Background service worker: Opens the side panel on toolbar click or keyboard shortcut, registers/injects the optional floating widget on user-approved domains, and relays stepper state to the widget.
- Host permissions: None required on install (only optional per-domain access when enabled by the user).
- Remote code: Not used. All code is in the package.

## Privacy practices tab
Data types to check: Personally identifiable information (do not check Personal communications).
- Personally identifiable information (name, age, gender, ID number, address fields): handled, stored locally on the user's device only.
- Select the three certifications:
  - I do not sell or transfer user data to third parties, outside of the approved use cases.
  - I do not use or transfer user data for purposes unrelated to my item's single purpose.
  - I do not use or transfer user data to determine creditworthiness or for lending purposes.
- Privacy policy URL: https://naveendonipathi.github.io/yatriclip/privacy-policy.html

## Distribution tab
- Visibility: Unlisted (only people with the link can install; it does not appear in store search).
- Regions: All regions, or the countries your friends and family live in.

## Graphics checklist
- Store icon 128x128: icons/icon128.png (included in the package)
- Small promo tile 440x280: promo-tile-440x280.png
- Screenshots 1280x800 (at least one, up to five): take them from the side panel with dummy data. Suggested shots:
  1. Contact section filled with sample details
  2. Pilgrim cards with masked ID numbers
  3. "Step through selected" bar showing the next value
  Use fake names and numbers only, never real ones.

## Test instructions for reviewers (optional field)
Click the toolbar icon or press Alt+Shift+Y to open the side panel. Click Edit contact and Add pilgrim to enter sample data, then click Copy next to any value (or Step through selected) and paste into any text box. Optionally click Float widget, enter a test domain (such as example.com), approve the site permission prompt, and open that domain to test the draggable copy-only floating box. No login or server is needed.
