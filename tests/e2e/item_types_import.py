import asyncio, json, shutil
from playwright.async_api import async_playwright
import os, pathlib, tempfile
# 仓库根目录即扩展目录；可用 MP_EXT 覆盖。CHROME_PATH 未设置时使用 Playwright 自带的 Chromium。
EXT = os.environ.get('MP_EXT') or str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH') or None
WORK = os.environ.get('MP_WORK') or tempfile.mkdtemp(prefix='mp-e2e-')
os.makedirs(WORK, exist_ok=True)

CRAFT = """async ([pw, entries]) => {
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveArgon2(pw, salt, ARGON2_DEFAULT);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aadV3(ARGON2_DEFAULT)},key,new TextEncoder().encode(JSON.stringify({entries})));
  return {format:'media-popup-keystore',formatVersion:1,app:'Media POPUP',appVersion:'1.7.0',exportedAt:new Date().toISOString(),vaultId:'abcdef',
          vault:{version:3,kdf:argonKdf(ARGON2_DEFAULT),salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))}} }"""
ENTRIES=[
 {"id":"c1","kind":"card","cardType":"payment","name":"Visa","holder":"A","number":"4111111111111111","expiry":"12/28","cvv":"123","pin":"2468","issuer":"Bank"},
 {"id":"c2","kind":"card","cardType":"spaceship","name":"Odd type","number":"X-1","cvv":"999","pin":"1111"},
 {"id":"c3","kind":"card","cardType":"id","name":"Passport","number":"","holder":"A"},
 {"id":"s1","kind":"system","sysType":"server","name":"Srv","host":"10.0.0.5","port":22,"username":"root","password":"pw"},
 {"id":"s2","kind":"system","sysType":"server","name":"Bad port","host":"h","port":"22; rm","username":"u","password":"pw"},
 {"id":"s3","kind":"system","sysType":"wifi","name":"Wifi","host":"Office","port":99,"username":"should-drop","password":"pw"},
 {"id":"s4","kind":"system","sysType":"server","name":"No pw","host":"h","password":""},
 {"id":"n1","kind":"note","name":"Codes","content":"A-B"},
 {"id":"n2","kind":"note","name":"Huge","content":"x"*20000},
 {"id":"n3","kind":"note","name":"Obj content","content":{"evil":True}},
 {"id":"k1","kind":"weird","platform":"X","name":"Unknown kind -> site","username":"u","password":"p","url":"https://x.com/"},
 {"id":"sx","kind":"system","sysType":"server","name":"<script>alert(1)</script>","host":"<img src=x onerror=alert(1)>","username":"u","password":"pw","extra":"drop","__proto__":{"polluted":True}},
]
async def main():
  shutil.rmtree(os.path.join(WORK,'prof6'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof6'), executable_path=CHROME, headless=False,
        args=['--headless=new','--no-sandbox','--disable-features=DisableLoadExtensionCommandLineSwitch',f'--disable-extensions-except={EXT}',f'--load-extension={EXT}'])
    await ctx.add_init_script("if(location.protocol==='chrome-extension:') localStorage.setItem('mv.lang'," + json.dumps(os.getenv('MP_LANG','en')) + ")")
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
    url=f"chrome-extension://{sw.url.split('/')[2]}/popup.html?mode=tab#import"
    pg=await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    async def waitfor(js):
      for _ in range(200):
        if await pg.evaluate(js): return
        await pg.wait_for_timeout(100)
      raise Exception(js)
    await pg.goto(url); await pg.fill('#newMaster','correct horse battery'); await pg.fill('#confirmMaster','correct horse battery')
    await pg.click('#setupForm button[type=submit]'); await waitfor("currentView==='importView'")
    ks=await pg.evaluate(CRAFT, ['file pass 1', ENTRIES]); open(os.path.join(WORK,'kinds.json'),'w').write(json.dumps(ks))
    await pg.set_input_files('#ksFile',os.path.join(WORK,'kinds.json')); await pg.wait_for_timeout(300)
    await pg.fill('#importPw','file pass 1'); await pg.click('#importBtn'); await waitfor("currentView==='vaultView'"); await pg.wait_for_timeout(200)
    print('toast:', await pg.text_content('#toast span'))
    for e in await pg.evaluate("vault"): print('  ', {k:(v if not isinstance(v,str) or len(v)<40 else v[:20]+'…') for k,v in e.items()})
    print('polluted?', await pg.evaluate("({}).polluted===true"), '| script/img elements in list:', await pg.evaluate("document.querySelectorAll('#list script, #list img').length"))
    # 导出→再导入（合并）全部跳过
    await pg.evaluate("()=>openImport()"); await pg.set_input_files('#ksFile',os.path.join(WORK,'kinds.json')); await pg.wait_for_timeout(300)
    await pg.fill('#importPw','file pass 1'); await pg.click('#importBtn'); await pg.wait_for_timeout(1500)
    print('re-import toast:', await pg.text_content('#toast span'))
    print('errors', errs); await ctx.close()
asyncio.run(main())
