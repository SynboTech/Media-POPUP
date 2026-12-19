# Security and functionality audit

Scope: Media POPUP 1.5.0 at commit `923fe2f` (source review, 2026-12-19).

## Result

No confirmed critical or high severity defect was found in the reviewed source. The vault uses Argon2id and AES-GCM with authenticated KDF settings; older PBKDF2 vaults are migrated on unlock. The popup builds account rows with DOM text nodes rather than injecting account content as HTML. Site permission is requested per HTTPS origin, and the login script checks the top-level page origin before filling. Secrets are absent from the committed source.

## Findings and limits

1. **Documentation corrected:** The previous README claimed the upgraded vault was verified *before* replacing the old vault. The implementation writes, reads back, and then attempts to restore the old value on failure. The README now describes that order accurately.
2. **Clipboard exposure (known behavior):** Copying a password, API key, or MCP configuration leaves the secret on the system clipboard until another application replaces it. The UI and README disclose the copy action; users should avoid pasting into untrusted applications.
3. **Concurrent windows (residual risk):** Storage change events lock a second open window after an external write, but two nearly simultaneous writes are not atomic. A last-write-wins collision remains possible. A storage transaction or a single-writer design would be needed to remove this risk.
4. **Autofill compatibility (residual risk):** The heuristic requires one visible password input and a matching username input. It can skip multi-step, wallet, SSO, CAPTCHA, and code-based sign-in. A site can also use JavaScript to handle a submit button independently of the form action. Users should check the saved HTTPS login URL before using the sign-in action.
5. **Verification boundary:** This audit did not use a real account, perform a live sign-in, or exercise migration and rollback against a browser profile. Those flows need a test profile with disposable credentials before claiming end-to-end acceptance.

## Checks performed

- `node --check` on `popup.js`, `background.js`, and `i18n.js`.
- JSON parse checks on `manifest.json` and all three `_locales/*/messages.json` files.
- Source cross-check of 62 referenced popup element IDs and 51 HTML translation keys; none missing.
- Translation key parity across Simplified Chinese, Traditional Chinese, and English; none missing.
- Git source search for known account identifiers and credentials; none found.

The audit is a source review and static validation, not a penetration test or formal cryptographic review.
