"""运行全部端到端测试，并按预期结果逐项判定。

用法：
  pip install playwright argon2-cffi cryptography && python -m playwright install chromium
  python tests/e2e/run_all.py            # 结果同时写入 tests/e2e/results.log
环境变量：CHROME_PATH（可选，指定 Chrome/Chromium）、MP_EXT（可选，扩展目录）。
注意：正式版 Google Chrome 137+ 不再支持 --load-extension，建议使用 Playwright 自带的 Chromium 或 Chrome for Testing。
"""
import os, re, subprocess, sys, tempfile, datetime, pathlib
HERE = pathlib.Path(__file__).resolve().parent
EXPECT = {
  'vault_crypto.py': [
    'REGRESSION migration used submitted password', 'REGRESSION unconfirmed password refused',
    r"A stored: 3 \{.*'name': 'argon2id'", r"A wrong pw -> unlockView", r"A right pw -> vaultView",
    r'B v1 -> view vaultView, toast "Upgraded to Argon2id encryption", stored v3 .* entries True',
    r'B v2 -> view vaultView, toast "Upgraded to Argon2id encryption", stored v3 .* entries True',
    r"D tamper m changed \(in bounds\) -> unlockView", r"D tamper t changed -> unlockView",
    r"D tamper m below bounds -> unlockView", r"D tamper name changed -> unlockView",
    r"E old pw -> unlockView", r"E new pw -> vaultView",
    r"F rollback -> view vaultView .* stored v 2", r"F next unlock \(argon ok\) -> vaultView v 3",
    r"console errors/warnings: \[\]"],
  'two_windows.py': ['REGRESSION one acknowledged writer and one conflict', r"after A saves: A = vaultView \| B = unlockView", r"after B changes master: A = unlockView", r"^errors \[\]"],
  'write_conflict.py': [r"CAS stale save -> rejected:conflict \| storage unchanged: True \| view: unlockView .* vault in memory: 0", r"^errors \[\]"],
  'keystore.py': [
    'REGRESSION lock cancelled edit', 'REGRESSION lock cancelled delete', 'REGRESSION merge preserved credential variants',
    'REGRESSION merge retained originals', 'REGRESSION partial replacement blocked',
    'REGRESSION long fields intact and unique IDs', 'REGRESSION isolated deletion and editor cleanup',
    r"EXPORT wrong pw -> invalid: true", r"EXPORT file: .* pattern ok: True", r"plaintext leak: False", r"EXPORT pw field cleared: True",
    r"IMPORT popup mode: tab note visible True \| form visible False", r"TAB after unlock -> importView",
    r"IMPORT same file merge: .*0 added, 2 skipped", r"other window after no-op merge: vaultView",
    r"IMPORT other wrong pw: .*Wrong keystore password", r"IMPORT other merge: .*1 added, 1 skipped", r"other window after real import: unlockView",
    r"REPLACE 1 click: Click again to replace all accounts \| n= 3", r"REPLACE 2 clicks: Vault replaced .* n= 2",
    r"BAD notjson: This isn’t a valid", r"BAD wrongformat: This isn’t a valid", r"BAD huge_m: .*Wrong keystore password",
    r"BAD badb64: This isn’t a valid", r"BAD badversion: This isn’t a valid", r"BAD big: The file is larger than 10 MB",
    r"SANITIZE toast: .*3 added.*ignored: 5", r"polluted\? False \| img rendered as element\? False", r"page errors: \[\]"],
  'verify_keystore.py': [r"VERIFY independent decrypt OK: \['Northwind — Main', 'Analytics MCP'\]"],
  'item_types.py': [
    r"CARD brand badge: VISA \| luhn help: This card number fails the checksum", r"CARD valid luhn help empty: True",
    r"CARD bad expiry -> \('editorView'", r"CARD expiry normalized: 12/28", r"CARD bad cvv -> \('editorView'", r"CARD bad pin -> \('editorView'",
    r"CARD save -> \('vaultView'", r"MEMBERSHIP cvv hidden: True \| pin visible: True", r"SERVER bad port -> \('editorView'",
    r"WIFI user hidden: True \| port hidden: True", r"WIFI no ssid -> \('editorView'", r"NOTE masked: True", r"NOTE empty -> \('editorView'",
    r"FULL number in list text\? False \| note content in list\? False", r"SEARCH 1111 -> \['Travel Visa'\]",
    r"SEARCH note content \(should be none\) -> \[\]", r"COPY card number: 4111111111111111", r"COPY ssh: ssh -p 2222 deploy@10\.0\.0\.5",
    r"COPY evil host -> .*only the address was copied", r"COPY evil user -> 'example\.com'", r"DETAILS card revealed has full: True",
    r"EDIT legacy: title Edit website account \| picker hidden True", r"NEW in system filter -> kind system", r"^errors \[\]"],
  'item_types_import.py': [
    r"8 added, 0 skipped as duplicates; invalid entries ignored: 4", r"'sysType': 'wifi'.*'port': '', 'username': ''",
    r"'cardType': 'other'.*'cvv': '', 'pin': ''", r"polluted\? False \| script/img elements in list: 0",
    r"re-import toast: .*0 added, 8 skipped", r"^errors \[\]"],
  'autofill.py': [
    *[f'AUTOFILL {case}: unsafe-form not-submitted' for case in 'hijlmnopqst'],
    r"AUTOFILL r: submitted submitted",
    r"AUTOFILL k: submitted submitted",
    r"AUTOFILL a: submitted submitted", r"AUTOFILL b: unsafe-form not-submitted", r"AUTOFILL c: submitted submitted",
    r"AUTOFILL d: no-username-field not-submitted", r"AUTOFILL e: multiple-password-fields not-submitted",
    r"AUTOFILL f: unsafe-form not-submitted", r"AUTOFILL g: submitted submitted", r"AUTOFILL origin check: origin-mismatch"],
  'hardening.py': [
    'REGRESSION search excludes notes',
    'REGRESSION MCP default URL preserved',
    'REGRESSION multiline credentials round trip',
    'REGRESSION explicit secret replacement',
    'REGRESSION subtype field protection',
    'REGRESSION edits reset deletion',
    'REGRESSION nine grapheme minimum',
    'REGRESSION indexed merge 5000',

    'REGRESSION settings protected draft', 'REGRESSION pending save froze editor',
    'REGRESSION lock cancelled pending permission', 'REGRESSION lock and navigation cancelled export',
    r'CLEAN import host: "evil\.examplerm -rf ~" \| user: "rootwhoami" \| notes: "line1\\nline2"',
    r'CLEAN import name: "gnp\.exe" \| site user: "user" \| note: "A-1\\nB-2"',
    r"DISPLAY no control/bidi chars outside notes: True", r'COPY cleaned user: "admin" \| address: "10\.0\.0\.1reboot"',
    r"REVEAL shows then auto-hides: True True", r"REVEAL hidden on collapse: True",
    r"UNSAVED clean editor closes at once: vaultView", r"UNSAVED first Esc -> editorView \| You have unsaved changes",
    r"UNSAVED second Esc -> vaultView", r"UNSAVED unchanged edit closes at once: vaultView",
    r"PAGINATION rows: 100 \| more: Show more \(4900 left\) \| after more: 200 \| search hits: 1",
    r"PERF fast: True", r"HIGHLIGHT special case rows: 1", r"^errors \[\]"],
}
LANG = os.getenv('MP_LANG', 'en')
if LANG == 'zh-CN':
    translations = {
        'Upgraded to Argon2id encryption':'已升级为 Argon2id 加密',
        'Wrong keystore password':'Keystore 主密码不正确',
        'Click again to replace all accounts':'再点一次，替换全部账户',
        'Vault replaced .*':r'已用文件中的 2 个账户替换 \|',
        'This isn’t a valid':'这不是有效的',
        'The file is larger than 10 MB':'文件超过 10 MB',
        '3 added.*ignored: 5':'已导入 3 个账户.*另有 5 个无效条目',
        '8 added, 0 skipped as duplicates; invalid entries ignored: 4':'已导入 8 个账户，跳过 0 个重复项；另有 4 个无效条目被忽略',
        'This card number fails the checksum':'卡号校验未通过',
        'only the address was copied':'只复制了地址',
        'Edit website account':'编辑网站账户',
        'You have unsaved changes':'有未保存的修改',
        r'Show more \(4900 left\)':'显示更多（还有 4900 个）',
    }
    for added, skipped in [(0,2),(1,1),(0,8)]:
        translations[f'{added} added, {skipped} skipped'] = f'已导入 {added} 个账户，跳过 {skipped} 个重复项'
    for patterns in EXPECT.values():
        for i, pattern in enumerate(patterns):
            for source, target in translations.items():
                pattern = pattern.replace(source, target)
            patterns[i] = pattern

def main():
    work = tempfile.mkdtemp(prefix='mp-e2e-')
    env = dict(os.environ, MP_WORK=work, PYTHONDONTWRITEBYTECODE='1')
    log, failed, total = [], 0, 0
    log.append(f'# Media POPUP e2e run — {datetime.datetime.now().isoformat(timespec="seconds")}')
    browser = os.environ.get('CHROME_PATH')
    try: ver = subprocess.run([browser, '--version'], capture_output=True, text=True).stdout.strip() if browser else "Playwright's bundled Chromium"
    except OSError: ver = browser
    log.append(f'# browser: {ver} · python {sys.version.split()[0]}')
    for script, patterns in EXPECT.items():
        r = subprocess.run([sys.executable, str(HERE / script)], env=env, capture_output=True, text=True, timeout=900)
        out = '\n'.join(l for l in (r.stdout + r.stderr).splitlines() if not l.startswith(('[agent-proxy]', '- accounts.google', 'If a host', 'Allowed domains', 'Use the Read tool')))
        log.append(f'\n## {script} (exit {r.returncode})\n{out}\n### checks')
        for pat in patterns:
            total += 1
            ok = r.returncode == 0 and re.search(pat, out, re.M) is not None
            failed += not ok
            log.append(f'{"PASS" if ok else "FAIL"}  {pat}')
    log.append(f'\n# {total - failed}/{total} checks passed')
    text = '\n'.join(log)
    (HERE / ('results.log' if LANG == 'en' else 'results-zh.log')).write_text(text + '\n')
    print(text.split('\n')[-1])
    sys.exit(1 if failed else 0)
main()
