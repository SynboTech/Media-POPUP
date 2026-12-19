# Media POPUP

**Your media accounts and MCP connections, one click away.**

Media POPUP is a small, open-source browser extension for people who manage multiple publishing, social, and AI tool accounts. Keep website links, sign-in details, and MCP API keys together in an encrypted local vault. Open it from the toolbar whenever you need it.

> **Try it:** This is an early release. If the workflow helps you—or a site behaves differently than expected—[open an issue](https://github.com/SynboTech/Media-POPUP/issues). Your feedback will shape the next version.

## What you can do

- **Find accounts quickly.** Search by site or account, use `/` to jump to search, and press `Enter` when one result remains.
- **Keep useful context.** Save a login URL and notes alongside each account.
- **Sign in with fewer steps.** For supported single-page forms, request access to that site, open its login page, and let the extension attempt to fill and submit. You remain in control of the browser permission.
- **Connect AI tools.** Store an HTTPS MCP endpoint and API key, then copy a `mcpServers` configuration with either a Bearer token or an `X-API-Key` header.
- **Manage access.** Review and revoke previously granted website permissions in Settings.

## Install and try it

Requires **Chrome or Edge 111+**. This development build is installed from source; it is not currently distributed through an extension store.

1. Download this repository and extract it, or clone it with `git clone https://github.com/SynboTech/Media-POPUP.git`.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, select **Load unpacked**, and choose the repository folder containing `manifest.json`.
4. Pin **Media POPUP** to your toolbar, open it, and create a master password of at least nine characters.
5. Add a website account or an MCP service and try the search, copy, and open actions.

## Everyday use

- Open an account card to see its URL and notes, or edit its saved details.
- Use the password generator when creating a website account. It generates a 20-character password.
- Press `/` to focus search. Press `Esc` to clear search or return to the account list.
- Open **Settings** to change your master password, review or revoke site access, set the auto-lock time (1, 5, 15 or 30 minutes), or pick a language and appearance. Each of these opens on its own page.
- Use the buttons at the top right to switch the language (Simplified Chinese, Traditional Chinese or English; it follows your browser language by default) or to switch between **Classic Light** and **Classic Black**.
- The popup locks when closed or after the auto-lock time (five minutes by default).

## Privacy and security

Your account data stays in this browser profile in `chrome.storage.local`. The vault is encrypted with AES-256-GCM using a key derived from your master password with Argon2id (64 MiB memory, 3 passes, 4 lanes). The key-derivation settings are authenticated together with the data, so tampering with them makes decryption fail. Vaults created by earlier versions (PBKDF2-SHA-256) are upgraded automatically the next time you unlock. The extension writes the upgraded vault, reads it back to verify the contents, and attempts to restore the prior vault if verification fails. The vault uses only symmetric cryptography, which is not affected by Shor's algorithm; your master password remains the most important protection. The master password and plaintext account passwords are not written to extension storage. The extension has no cloud sync or analytics service.

Website access is requested only when you choose a site's login action, and you can revoke it later. Autofill runs in the page's main frame only when the origin matches the saved URL and exactly one visible password field is found. It submits only when the form target remains on that origin.

**Keep your master password safe:** there is no recovery mechanism. Copying a password, API key, or MCP configuration puts the secret on your system clipboard; the extension does not clear the clipboard afterward. Do not share your browser profile or a copied configuration containing a real key.

## Current limits

Login flows vary by site. Multi-step login, email codes, CAPTCHA, two-factor authentication, SSO, and wallet login may still need to be completed manually. MCP clients also differ in their configuration format, so check your client's documentation before pasting the generated JSON.

## Feedback and contributions

Found a broken login flow, a confusing screen, or an MCP client that needs a different config format? [Open an issue](https://github.com/SynboTech/Media-POPUP/issues) with the site or client name and the steps to reproduce. **Never include passwords, API keys, or exported browser data in an issue.** Pull requests are welcome.

## Third-party code

`vendor/hash-wasm-argon2.umd.min.js` is the Argon2 build of [hash-wasm](https://github.com/Daninet/hash-wasm) 4.13.0 by Dani Biró, used under the MIT License (see `vendor/hash-wasm-LICENSE.txt`). It runs as WebAssembly, which is why the extension's content security policy includes `'wasm-unsafe-eval'`.

## License

No license has been added yet. Until one is added, please ask the repository owner before redistributing modified versions.
