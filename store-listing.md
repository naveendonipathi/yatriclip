# YatriClip: Chrome Web Store listing text

Copy each section into the matching field in the Developer Dashboard.

## Name
YatriClip

## Summary (max 132 characters; it is the manifest description too)
Save pilgrim details on your device and copy each value with one click. Does not read or change any web page.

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
- Export and import backups (optionally encrypted with AES-GCM using your passphrase), or lock the panel with an optional local PIN.

Built to be private
- All details stay in your browser on your device.
- No accounts, no servers, no analytics, no network requests.
- It does not read, fill, or change any web page. It only puts the value you click onto your clipboard.
- ID numbers are partly hidden on screen (last four digits shown).

Good to know
- Works in Chrome or Edge 116 or newer on desktop. It does not run in mobile browsers.
- Saved details in browser storage are not encrypted (the optional PIN lock hides the UI locally). Do not use it on a shared computer, and use "Clear all data" when finished.
- Unencrypted backup files are plain text and contain ID numbers; use an export passphrase or keep the file private.

Independent tool. Not affiliated with, endorsed by, or connected to any temple authority or booking website.

## Single purpose description
Store a user's contact and traveller details locally and copy individual values to the clipboard on request.

## Permission justifications
- storage: Saves the details the user enters (contact and traveller information) in chrome.storage.local so they persist between sessions. Nothing is sent off the device.
- clipboardWrite: Copies the single value the user clicks to the system clipboard so they can paste it into a form.
- sidePanel: Shows the extension's interface in the browser side panel, so it stays open while the user clicks and pastes into form fields on a page.
- Background service worker: Opens the side panel when the toolbar icon is clicked or the keyboard shortcut is pressed. It performs no other actions.
- Host permissions: None requested. The extension does not access any website.
- Remote code: Not used. All code is in the package.

## Privacy practices tab
Data types to check: Personally identifiable information, and Personal communications is not needed.
- Personally identifiable information (name, age, gender, ID number, address fields): handled, stored locally on the user's device only.
- Select the three certifications:
  - I do not sell or transfer user data to third parties, outside of the approved use cases.
  - I do not use or transfer user data for purposes unrelated to my item's single purpose.
  - I do not use or transfer user data to determine creditworthiness or for lending purposes.
- Privacy policy URL: [paste the URL where you host privacy-policy.html]

## Distribution tab
- Visibility: Unlisted (only people with the link can install; it does not appear in store search).
- Regions: All regions, or the countries your friends and family live in.

## Graphics checklist
- Store icon 128x128: icons/icon128.png (included in the package)
- Small promo tile 440x280: promo-tile-440x280.png
- Screenshots 1280x800 (at least one, up to five): take them from the side panel with dummy data. Suggested shots:
  1. Contact section filled with sample details
  2. Pilgrim cards with masked ID numbers
  3. "Step through all" bar showing the next value
  Use fake names and numbers only, never real ones.

## Test instructions for reviewers (optional field)
Click the toolbar icon or press Alt+Shift+Y to open the side panel. Click Edit contact and Add pilgrim to enter sample data, then click Copy next to any value and paste it into any text box. The extension does not interact with any website and needs no login.
