# Media POPUP

**Your media accounts, MCP connections, cards and system logins, one click away.**

Media POPUP is a small, open-source browser extension for people who manage multiple publishing, social, and AI tool accounts. Keep website sign-ins, MCP API keys, cards, system accounts and private notes together in an encrypted local vault. Open it from the toolbar whenever you need it.

![Media POPUP: the account list with one-click sign-in, copy buttons and MCP entries](docs/screenshots/media-popup-01-hero.png)

> **Try it:** This is an early release. If the workflow helps you—or a site behaves differently than expected—[open an issue](https://github.com/SynboTech/Media-POPUP/issues). Your feedback will shape the next version.

## What you can do

- **Find accounts quickly.** Search by site or account, use `/` to jump to search, and press `Enter` when one result remains.
- **Keep useful context.** Save a login URL and notes alongside each account.
- **Sign in with fewer steps.** For supported single-page forms, request access to that site, open its login page, and let the extension attempt to fill and submit. You remain in control of the browser permission.
- **Connect AI tools.** Store an HTTPS MCP endpoint and API key, then copy a `mcpServers` configuration with either a Bearer token or an `X-API-Key` header.
- **Manage access.** Review and revoke previously granted website permissions in Settings.
- **Store more than logins.** Save bank and membership cards, ID documents, computer, server, database and Wi-Fi logins, and secure notes. Each type has its own fields and copy buttons.
- **Back up your vault.** Export an encrypted keystore file, then import it after a reinstall or in another browser.

## Take a quick tour

### Connect your AI tools

Save an MCP server's HTTPS address and API key next to your other accounts. **Copy config** puts a ready-to-paste `mcpServers` entry on your clipboard.

![Adding an MCP service, and the MCP tab with an entry expanded to show its URL, auth type and notes](docs/screenshots/media-popup-03-mcp.png)

### Light or black, your choice

Switch between **Classic Light** and **Classic Black** with the button at the top right. Until you choose, it follows your system's appearance.

![The same account list in the Classic Light and Classic Black themes](docs/screenshots/media-popup-02-themes.png)

### Speaks your language

English, Simplified Chinese and Traditional Chinese. The popup follows your browser's language, and the language button at the top right lets you pick another.

![The account list shown in English, Simplified Chinese and Traditional Chinese](docs/screenshots/media-popup-05-languages.png)

### Everything in its place

Settings is a short menu. Changing your master password, reviewing site access, choosing when the vault locks, and picking a language or theme each open on their own page.

![The Settings menu, the Appearance page and the Site access page](docs/screenshots/media-popup-06-settings.png)

## What you can store

| Type | Kinds | Fields | Quick actions |
|---|---|---|---|
| Website account | X, Instagram, Facebook, TikTok, YouTube, LinkedIn, Reddit, Weibo, RED, other | Login, password, sign-in URL | Copy login or password, **Sign in** |
| MCP service | — | Service ID, API key, HTTPS endpoint, auth header | Copy URL, key or `mcpServers` config |
| Card | Bank card, membership card, ID document, other | Holder, number, expiry, security code, PIN, issuer | Copy number, security code or PIN |
| System account | Computer, server, database, Wi-Fi, router or device, other | Address or network name, port, username, password | Copy SSH command (servers), address or network name, username, password |
| Secure note | — | Free text, up to 10,000 characters | Copy content |

Bank card numbers are checked for length and checksum, and the card network (Visa, Mastercard, UnionPay and others) is shown as you type. In the list, card numbers show only their last four digits. Full numbers and note contents stay hidden until you open an entry and select **Show**, and they hide again after 30 seconds. Search never looks inside passwords, security codes, PINs or notes. The SSH command is only built when the host and username contain plain characters; otherwise only the address is copied.

## Install and try it

Requires **Chrome or Edge 111+**. This development build is installed from source; it is not currently distributed through an extension store.

1. Download this repository and extract it, or clone it with `git clone https://github.com/SynboTech/Media-POPUP.git`.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, select **Load unpacked**, and choose the repository folder containing `manifest.json`.
4. Pin **Media POPUP** to your toolbar, open it, and create a master password of at least nine characters. Each visible character counts once, including a combined emoji. Repetitive passwords trigger a warning. Choose a long, unique passphrase.
5. Add a website account or an MCP service and try the search, copy, and open actions.

## Everyday use

- Open an account card to see its URL and notes, or edit its saved details. Large vaults show 100 entries at a time; select **Show more** at the bottom for the rest.
- If you go back from the editor with unsaved changes, you'll be asked to go back once more to discard them.
- If an imported password or API key contains line breaks, leave its field blank to keep the original value. Enter a new value only to replace it.
- Before switching card or system types, clear any fields the new type would hide. The editor highlights the field that needs attention.
- Use the password generator when creating a website account. It generates a 20-character password.
- Press `/` to focus search. Press `Esc` to clear search or return to the account list.
- Open **Settings** to change your master password, review or revoke site access, set the auto-lock time (1, 5, 15 or 30 minutes), or pick a language and appearance. Each of these opens on its own page.
- Use the buttons at the top right to switch the language (Simplified Chinese, Traditional Chinese or English; it follows your browser language by default) or to switch between **Classic Light** and **Classic Black**.
- The popup locks when closed or after the auto-lock time (five minutes by default).

While an entry is being saved, its fields are temporarily unavailable. If you have unsaved changes, selecting Settings or Back shows a warning. Repeat the same action within three seconds to discard your draft. Locking clears drafts immediately.

If two windows edit the same vault, the first successful save wins. A window with outdated data locks instead of overwriting newer changes. Unlock it and reapply your edit.

## Back up and restore

**Export.** Open **Settings → Export keystore file**, enter your master password, and select **Export file**. The download is named like this:

```
MediaPOPUP-keystore_2026-12-19_1432_a1b2c3.json
```

The name shows the export date and time and a six-character **vault ID**. The vault ID comes from the vault's random salt, so backups from different vaults are easy to tell apart. It changes when you change your master password. The file contains no readable account data: the vault inside is still encrypted with the master password you used when exporting, and you need that password to restore it.

**Import.** Open **Settings → Import keystore file**. The browser's file picker closes extension popups, so import continues in a new tab. Choose the file, enter the master password it was exported with, and pick a mode:

- **Merge** skips exact duplicates, ignoring internal IDs. If a password, PIN, issuer or other saved detail differs, both versions are kept.
- **Replace all** deletes your current accounts and uses the file's accounts instead. You'll be asked to click twice.

Imported accounts are re-encrypted with your *current* master password. On a new browser, create a vault first (any master password), then import your keystore.

A backup can contain up to 5,000 entries and occupy up to 10 MiB. Website and MCP entries require HTTPS addresses. **Replace all** stops if any record would be skipped or any saved field would be lost or changed. Missing or repeated internal IDs are repaired automatically. **Merge** can skip invalid records and reports how many were skipped.

## Privacy and security

![Unlock screen: the vault stays encrypted until you enter your master password](docs/screenshots/media-popup-04-security.png)

Your account data stays in this browser profile in `chrome.storage.local`. The vault is encrypted with AES-256-GCM using a key derived from your master password with Argon2id (64 MiB memory, 3 passes, 4 lanes). The key-derivation settings are authenticated together with the data, so tampering with them makes decryption fail. Vaults created by earlier versions (PBKDF2-SHA-256) are upgraded automatically the next time you unlock. The extension decrypts and verifies the upgraded copy before replacing the original. If verification fails, the original stays in place. The vault uses only symmetric cryptography, which is not affected by Shor's algorithm; your master password remains the most important protection. The master password and plaintext account passwords are not written to extension storage. The extension has no cloud sync or analytics service. Exported keystore files hold the same encrypted vault; anyone who gets a copy can try to guess your master password offline, so store backups as carefully as the password itself.

Website access is requested only when you choose a site's login action, and you can revoke it later. Autofill runs in the page's main frame only when the origin matches the saved URL and exactly one visible password field is found. For forms, the extension checks the browser’s resolved destination and method before filling and again before submitting. Autofill requires a same-origin HTTPS POST form with a sign-in signal such as a current-password field or a sign-in button. Forms marked for registration, new passwords or password resets are skipped. If the extension cannot identify a login form, sign in manually.

Locking the vault or leaving the current screen cancels a sign-in still waiting for site permission and an export still being verified. A request already sent to a site or a download already handed to the browser cannot be recalled.

**Keep your master password safe:** there is no recovery mechanism. Copying a password, API key, or MCP configuration puts the secret on your system clipboard; the extension does not clear the clipboard afterward. Do not share your browser profile or a copied configuration containing a real key.

## Current limits

Login flows vary by site. Multi-step login, email codes, CAPTCHA, two-factor authentication, SSO, and wallet login may still need to be completed manually. MCP clients also differ in their configuration format, so check your client's documentation before pasting the generated JSON.

## Feedback and contributions

Found a broken login flow, a confusing screen, or an MCP client that needs a different config format? [Open an issue](https://github.com/SynboTech/Media-POPUP/issues) with the site or client name and the steps to reproduce. **Never include passwords, API keys, or exported browser data in an issue.** Pull requests are welcome.

## About the screenshots

The images in `docs/screenshots/` are captures of the real extension (version 1.5.0, before keystore backup and the card, system and note types were added) filled with sample data for a fictional brand, "Northwind Studio". No real accounts or keys appear in them.

## Running the tests

End-to-end tests load the extension in Chromium and check vault encryption, migration, tamper resistance, the cross-window locks, keystore export and import, every entry type and the autofill rules:

```
pip install playwright argon2-cffi cryptography
python -m playwright install chromium
python tests/e2e/run_all.py
MP_LANG=zh-CN python tests/e2e/run_all.py
```

The runner checks each script's output against expected results and writes the English and Simplified Chinese logs to `tests/e2e/results.log` and `tests/e2e/results-zh.log` respectively. Set `CHROME_PATH` to use a specific Chromium build. Branded Google Chrome 137 and later no longer accepts `--load-extension`, so use Playwright's Chromium or Chrome for Testing.

## Third-party code

`vendor/hash-wasm-argon2.umd.min.js` is the Argon2 build of [hash-wasm](https://github.com/Daninet/hash-wasm) 4.13.0 by Dani Biró, used under the MIT License (see `vendor/hash-wasm-LICENSE.txt`). It runs as WebAssembly, which is why the extension's content security policy includes `'wasm-unsafe-eval'`.

## License

No license has been added yet. Until one is added, please ask the repository owner before redistributing modified versions.
