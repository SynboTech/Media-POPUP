# Security and functionality audit

Scope: Media POPUP 1.6.0 on branch `release/v1.5.0`, 2026-12-19. Source review and static validation of the keystore changes. The 1.5.0 audit is in the git history.

## Result

No critical or high severity defect was found. The vault uses Argon2id (64 MiB, 3 passes, 4 lanes) and AES-256-GCM with the KDF settings authenticated as associated data. Account content is rendered with DOM text nodes only. Site access is requested per HTTPS origin, and the login script re-checks the page origin before filling or submitting. The extension requests only `storage` and `scripting`, makes no network requests of its own, and exposes no external messaging or web-accessible resources.

## Changes reviewed since 1.5.0

- **Keystore export.** Requires the current master password. The file wraps the stored, still-encrypted vault with format metadata (`format`, `formatVersion`, `app`, `appVersion`, `exportedAt`, `vaultId`). It contains no plaintext account data. The file name carries the export time and a 6-hex vault ID taken from SHA-256 of the vault's public salt. The download uses a `data:` URL, so it does not need the `downloads` permission and still works if the popup closes.
- **Keystore import.** Runs in a tab because file pickers close extension popups. The file is treated as untrusted:
  - at most 10 MB;
  - strict format, version and base64 checks;
  - salt of 16–64 bytes, IV of 12 bytes;
  - Argon2 memory capped at 256 MiB, at most 10 passes, at most 8 lanes;
  - AES-GCM authentication is required.
- **Import entry cleanup.** Decrypted entries are rebuilt from known fields only:
  - HTTPS URLs only;
  - unknown platforms become "Other";
  - IDs must match `[\w-]{1,64}`, otherwise a new UUID is assigned;
  - lengths are capped and at most 5,000 entries are read;
  - invalid entries are dropped and counted.
- **Merge and replace.** Merge skips exact duplicates and the same account (same platform, login, URL and password). Replace needs a second click. Imported data is re-encrypted with the current master password, and a merge that adds nothing does not write.
- **Write conflict check.** Each save first confirms that the stored vault is still the version this window last read or wrote. If another window has changed it, the save is refused, the window locks, and in-memory data is cleared. The storage change listener also locks a window when another window writes.
- **Audit fixes.** A failed storage write now restores the previous in-memory version marker, so a retry is not mistaken for an external edit. Migration rollback first checks that another window has not replaced the vault; a failed rollback is surfaced rather than reported as unchanged data. Export also checks that the vault it serializes is the same revision that was decrypted with the entered password.

## Findings and limits

1. **Clipboard exposure (unchanged, known behavior).** Copied passwords, API keys and MCP configurations stay on the system clipboard until something replaces them.
2. **Concurrent windows (reduced).** The check-before-write and the change listener detect many conflicting writes. `chrome.storage` has no transactions, so a window of a few milliseconds between the check and the write remains; simultaneous saves can still overwrite each other.
3. **Keystore files (new, by design).** A leaked keystore allows offline guessing of the master password that was in use at export time. Argon2id raises the cost of each guess, but a strong master password remains the main protection. Users should store backups as carefully as the password. Changing the master password does not affect keystores exported earlier.
4. **Importing from untrusted files.** A keystore needs its own password, so a hostile file must come with a password the user knowingly enters. Even so, an imported entry can add a sign-in target. Users should review imported entries before using **Sign in**. A crafted file within the KDF limits can make one decryption take several seconds.
5. **Autofill compatibility (unchanged).** The fill heuristic needs one visible password field and a matching username field. Multi-step, SSO, wallet, CAPTCHA and code-based sign-ins may need manual completion.
6. **Verification boundary.** This audit did not rerun the extension in a browser. Browser checks remain necessary for:
   - Chrome or Edge on macOS or Windows;
   - the "Ask where to save each file" download dialog;
   - live sign-in on real websites.

## Checks performed

- `node --check` on `popup.js`, `background.js`, `i18n.js` and `theme-init.js`; JSON parse of `manifest.json` and the three `_locales` files.
- Static search: no `innerHTML`, `eval`, `new Function`, `fetch`, `XMLHttpRequest`, external messaging or `web_accessible_resources`.
- Translations: 202 keys present in Simplified Chinese, Traditional Chinese and English; every key used by the code is defined.
- All 77 popup element IDs referenced by JavaScript exist in the HTML.
- Focused synthetic storage test: a failed vault write restores the version marker, and a subsequent retry saves successfully.
- Focused synthetic import test: valid HTTPS data survives, while `javascript:`, HTTP, and non-object entries are rejected; HTML-like names remain literal text.
- The uncommitted audit draft reported broader Chrome for Testing checks and independent Python decryption, but did not include reproducible logs or fixtures. Those claims were not treated as verified results in this audit.

This is a source review with automated testing. It is not a penetration test or a formal cryptographic review.
