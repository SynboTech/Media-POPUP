# Security and functionality audit

Media POPUP 1.7.5 builds on `ddd69cc`. The review used synthetic data in Chrome for Testing 148 on macOS.

## Changes in 1.7.5

- Editing an imported site, MCP or system record preserves a multiline secret byte-for-byte when the replacement field is empty. The single-line editor offers an explicit replacement.
- Card and system type changes stop if the new type would hide a populated field. Editing the form cancels pending deletion.
- The editor distinguishes suggested login URLs from stored and manually entered URLs. Search excludes account notes across all entry types.
- Creation and password changes require nine grapheme clusters. Repetition triggers advice only. Existing vaults still unlock with their original password.
- Merge indexes IDs and ordered field values in separate sets. Exact duplicates are skipped even within the incoming batch. Reused IDs with different contents receive a fresh ID. Indexes stay local to one merge operation.

## Changes in 1.7.4

- The login script requires a sign-in signal and rejects new-password markers, recognized registration or reset controls, and ambiguous forms. It rechecks the form after input events. This is a heuristic. An authorized website controls its own scripts and can read data entered on its pages.
- Login and export capture the current session, view and vault revision. Locking or navigating away while waiting prevents subsequent credential dispatch or download initiation. This does not recall an action already dispatched.
- The editor becomes inert during pending writes. Settings and Back share a discard guard. Each action requires its own confirmation, and further edits reset confirmation.
- Regression tests use offline HTTPS fixtures, an actual Web Lock to delay saving, simulated permission results and a download click interceptor. They also verify the normal login dispatch path with a simulated recipient.

## Changes in 1.7.3

- Legacy vault upgrades and password changes use the password captured at submission. The extension verifies the proposed ciphertext in memory before it replaces the stored vault.
- All vault writers use one exclusive Web Lock to compare the expected revision and write the new ciphertext. A second writer starting from the same revision must retry after unlocking.
- Editing or deleting an item stages a new list. A failed or cancelled write cannot restore old plaintext after locking.
- Merge skips entries only when their type and all stored fields except internal IDs match. Different credentials and card details survive as separate entries.

## Changes in 1.7.2

A follow-up review identified five issues outside the original 1.7.1 tests.

| Finding | Fix | Regression coverage |
|---|---|---|
| Relative actions could resolve to another origin. GET could put credentials in URLs. | Check resolved form and button destinations and methods before filling and submission. Require same-origin HTTPS POST for forms. | Cross-origin base, GET, button overrides, changed method and form ownership |
| Switching modes during decryption could turn a merge into a replacement. | Bind each import to its file, mode and unlocked session. Disable mode and file controls while busy. | Change mode during decryption and verify that original records survive |
| A partial restore could overwrite a complete vault. | Preserve long credentials and URLs. Reject lossy replacements and oversized imports before writing. | Verify unchanged stored IV after invalid, truncated or excessive input. Read back long fields after replacement |
| Duplicate IDs could affect several records in one operation. | Assign unique string IDs on import and unlock. | Reopen saved records and delete one of two entries with the same source ID |
| Editor snapshots retained plaintext after locking. | Clear the snapshot and form on exit or lock. | Check the snapshot and secret fields after navigating away and locking |

## Earlier changes in 1.7.1

The following table describes the earlier changes. The stricter 1.7.2 rules above supersede the older autofill behavior.

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Medium | Import cleanup capped lengths but kept control characters, including line breaks, in single-line fields such as host, username and name. A crafted keystore could put `host\nrm -rf ~` into an entry, and copying that address into a terminal would run the second line. Unicode direction overrides (U+202E and similar) could also make a name display as something else. | Single-line fields lose all C0/C1 control characters and direction overrides on import, on save, when displayed and when copied. Multi-line fields (notes) keep line breaks and tabs but lose the other control characters and the overrides. Passwords are left as they are. |
| 2 | Low | Auto-submit checked the form's `action` but not a submit button's `formaction`, which overrides it. A same-site page could still send the filled form to another site. | The chosen submit button's `formaction` must also resolve to the expected origin; otherwise the form is filled but not submitted. |
| 3 | Low | A card number or note revealed with **Show** stayed visible until the list re-rendered. | Revealed values are masked again after 30 seconds, and immediately when the entry is collapsed. |
| 4 | Low (performance) | Every keystroke in search re-rendered the whole list. At 5,000 entries (the import limit) that took about 400 ms of script time and built about 108,000 DOM nodes. | The list renders 100 entries at a time with **Show more**. Display text is cached per entry, and search is debounced for vaults over 300 entries. Measured at 5,000 entries: about 10 ms per render and 2,502 list nodes. |
| 5 | UX | Back or Esc in the editor discarded unsaved changes without warning. | If the form has changed, the first Back only warns; a second Back within 3 seconds discards. Auto-lock still discards without asking, because locking takes priority. |
| 6 | Cosmetic | Search highlighting used indexes from the lower-cased text, which are wrong for the few characters whose lower-case form has a different length (such as `İ`). | Highlighting is skipped when the lengths differ. |
| 7 | Housekeeping | Four unused translation keys and the old `.tabs` styles remained. | Removed. 289 keys remain in each language, all used. |

## Changes reviewed in 1.7.0

- **New entry types.** Entries now carry a `kind`: `site`, `mcp`, `card`, `system` or `note`. Entries from 1.6.0 and earlier have no `kind` and are read as `site` or `mcp` from their `platform`, so no migration runs.
  - **Card:** bank card, membership card, ID document or other. Fields are holder, number, expiry, security code (bank cards), PIN (bank and membership cards), issuer and notes. Bank card numbers must be 12–19 digits. A failed Luhn checksum shows a warning but does not block saving. Expiry must be `MM/YY`, the security code 3–4 digits and the PIN 4–12 digits.
  - **System account:** computer, server, database, Wi-Fi, router or device, or other. Fields are host or SSID, port (1–65535, not used for computers or Wi-Fi), username (not used for Wi-Fi), password and notes.
  - **Secure note:** a title and up to 10,000 characters of content. The content is masked in the editor with `-webkit-text-security`.
- **Exposure in the list.**
  - Card numbers appear as `•••• 1234`; notes show only their length.
  - The full number and the note content appear only after **Show** inside an expanded entry, and are masked again on the next render or lock.
  - Search covers names, issuers, hosts, usernames and notes, plus only the last four digits of card numbers. It never covers passwords, security codes, PINs or note content.
- **SSH command.** **SSH** builds `ssh [-p PORT] [user@]host` only when the host matches `^[A-Za-z0-9[][A-Za-z0-9._:[\]-]*$` and the username matches `^[A-Za-z0-9_][A-Za-z0-9._-]*$`. A leading `-` (option injection such as `-oProxyCommand=…`) and shell metacharacters are refused. In that case only the plain address is copied and the user is told why.
- **Keystore import cleanup** now covers every type:
  - unknown card or system types become "Other";
  - security codes and PINs are kept only for the card types that use them;
  - ports must be integers from 1 to 65535 and are cleared for computers and Wi-Fi;
  - Wi-Fi usernames are dropped;
  - note content must be text of at most 10,000 characters;
  - entries missing a required field are dropped and counted;
  - an unknown `kind` is treated as a website account and must pass the existing HTTPS checks.

  Version 1.7.3 replaces the earlier identity-based duplicate rules.

## Findings and limits

1. **Clipboard exposure (unchanged, known behavior).** Copied card numbers, security codes, PINs, passwords, note contents and MCP configurations stay on the system clipboard until something replaces them.
2. **Card security codes (by design).** Storing a CVV is what a personal password manager does for its owner, but card issuers and the PCI DSS forbid merchants from storing it. The code is encrypted with the rest of the vault and is never shown in the list. Users who prefer not to keep it can leave the field empty.
3. **Revealed details (reduced in 1.7.1).** After **Show**, a card number or note is visible for up to 30 seconds, or until the entry is collapsed, the popup closes or the vault locks.
4. **Note masking is visual only.** `-webkit-text-security` hides note content on screen. The text is still in the page's DOM like any other field, and screen readers can read it.
5. **Hostile addresses (reduced in 1.7.1).** Control characters are stripped before anything single-line is copied. When the SSH command is refused, the copied address can still contain shell metacharacters such as `;` or `|`, so addresses from untrusted imports should not be pasted into a terminal unchecked.
6. **Older versions and new keystores.** 1.6.0 accepts a 1.7.0 keystore but drops card, system and note entries as invalid (counted in the import message). It never misreads them.
7. **Concurrent windows.** Coordination covers extension writers sharing the same Web Lock. Direct changes to browser storage outside this protocol are not transactional.
8. **Keystore files and untrusted imports (unchanged).** A leaked keystore allows offline guessing of the master password that was in use at export time. An imported entry can add sign-in targets, so review entries from untrusted files before using **Sign in**.
9. **Autofill compatibility (unchanged).** Autofill applies only to website accounts. Multi-step, SSO, wallet, CAPTCHA and code-based sign-ins may need manual completion.
10. **Verification boundary.** The run used synthetic data in Chrome for Testing on macOS. It did not cover regular Chrome or Edge profiles, the "Ask where to save each file" download dialog, real clipboard permissions, or sign-in on live websites.

## Checks performed

- `node --check` on all scripts, and JSON parse of `manifest.json` and the three `_locales` files.
- Static search: no `innerHTML`, `eval`, `new Function`, `fetch`, `XMLHttpRequest`, external messaging or `web_accessible_resources`.
- Translations: 293 matching keys in Simplified Chinese, Traditional Chinese and English.
- `python tests/e2e/run_all.py`: See `tests/e2e/results.log` and `tests/e2e/results-zh.log` for the English and Simplified Chinese results. The scripts cover:
  - **Vault encryption** (`vault_crypto.py`): creation, wrong and correct passwords, v1 and v2 migration, tampering with each of the four KDF settings, master password change, and preservation of the original after forced migration failure.
  - **Windows and conflicts:** cross-window locking (`two_windows.py`) and refusal of a stale write (`write_conflict.py`).
  - **Keystore** (`keystore.py`): export, import, merge, replace, and six hostile files.
  - **Independent decryption** of an exported keystore with `argon2-cffi` and `cryptography` (`verify_keystore.py`).
  - **Entry types** (`item_types.py`): creating all five types, validation, list masking, search scope, copy actions, refused SSH commands for hostile hosts and usernames, details reveal, and editing a pre-1.7 entry.
  - **Import cleanup for the new types** (`item_types_import.py`).
  - **Autofill rules** (`autofill.py`): same-origin submit, no submit to a cross-origin form or a cross-origin `formaction`, a delayed login form, no guessing without a form, sign-up forms, and the origin check.
  - **1.7.5 regressions** (`hardening.py`) cover the editor, search, master password length, and a 5,000-entry merge with a separate ID conflict check.
  - **1.7.1 hardening** (`hardening.py`): control-character and direction-override cleanup on import, display and copy; auto-hide and hide-on-collapse; the unsaved-changes guard; pagination; and timing at 5,000 entries.

This is a source review with automated testing. It is not a penetration test or a formal cryptographic review.
