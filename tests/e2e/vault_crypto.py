import asyncio, json, shutil
from playwright.async_api import async_playwright
import os, pathlib, tempfile
# 仓库根目录即扩展目录；可用 MP_EXT 覆盖。CHROME_PATH 未设置时使用 Playwright 自带的 Chromium。
EXT = os.environ.get('MP_EXT') or str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH') or None
WORK = os.environ.get('MP_WORK') or tempfile.mkdtemp(prefix='mp-e2e-')
os.makedirs(WORK, exist_ok=True)

OLD=[{"id":"a1","platform":"X","name":"旧账号","username":"old@x.com","password":"p@ss","url":"https://x.com/i/flow/login","notes":"迁移测试"},
     {"id":"a2","platform":"MCP","name":"MCP","username":"","password":"sk-1","url":"https://mcp.example.com/sse","authType":"bearer"}]
MAKE_OLD = """async ([version, pw, entries]) => {
  const enc=new TextEncoder(); const b64=b=>btoa(String.fromCharCode(...b));
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const mat=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
  const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},mat,{name:'AES-GCM',length:256},false,['encrypt']);
  const p={name:'AES-GCM',iv}; let blob={version, salt:b64(salt), iv:b64(iv)};
  if(version===2){p.additionalData=enc.encode(JSON.stringify({v:2,kdf:{name:'PBKDF2',hash:'SHA-256',iterations:600000}})); blob.kdf={name:'PBKDF2',hash:'SHA-256',iterations:600000};}
  blob.data=b64(new Uint8Array(await crypto.subtle.encrypt(p,k,enc.encode(JSON.stringify({entries})))));
  await chrome.storage.local.set({vault:blob}); }"""
async def main():
  shutil.rmtree(os.path.join(WORK,'prof0'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof0'), executable_path=CHROME, headless=False,
        args=['--headless=new','--no-sandbox','--disable-features=DisableLoadExtensionCommandLineSwitch',f'--disable-extensions-except={EXT}',f'--load-extension={EXT}'])
    await ctx.add_init_script("if(location.protocol==='chrome-extension:') localStorage.setItem('mv.lang'," + json.dumps(os.getenv('MP_LANG','en')) + ")")
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
    eid = sw.url.split('/')[2]; print('extension loaded, id', eid)
    pg = await ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type in ('error','warning') and errs.append(m.text))
    url=f'chrome-extension://{eid}/popup.html'
    async def waitfor(js, timeout=20):
      for _ in range(int(timeout*10)):
        if await pg.evaluate(js): return
        await pg.wait_for_timeout(100)
      raise Exception('timeout '+js)
    async def fresh(): await pg.goto(url); await pg.wait_for_timeout(300)
    async def unlock(pw, mutate=False):
      await pg.fill('#master', pw)
      if mutate:
        await pg.evaluate("() => { $('unlockForm').requestSubmit(); $('master').value='changed while unlocking' }")
      else:
        await pg.click('#unlockBtn')
      await pg.wait_for_timeout(150)
      await waitfor("document.querySelector('#unlockBtn').disabled===false"); await pg.wait_for_timeout(200)
      return await pg.evaluate("currentView")
    store = lambda: pg.evaluate("chrome.storage.local.get('vault').then(r=>r.vault)")
    toast = lambda: pg.text_content('#toast span')

    # A 新建
    await fresh(); print('A title/lang:', await pg.title())
    await pg.fill('#newMaster','correct horse battery'); await pg.fill('#confirmMaster','correct horse battery')
    import time; t0=time.time(); await pg.click('#setupForm button[type=submit]')
    await waitfor("currentView==='vaultView'"); print('A setup ok in %.2fs'%(time.time()-t0))
    v=await store(); print('A stored:', v['version'], v['kdf'])
    await pg.evaluate("vault=[{id:'n1',platform:'X',name:'n',username:'u',password:'p',url:'https://x.com/'}]; save()"); await pg.wait_for_timeout(300)
    await fresh(); print('A wrong pw ->', await unlock('nope'), '|', await pg.text_content('#unlockError'))
    t0=time.time(); r=await unlock('correct horse battery'); print('A right pw ->', r, 'entries', await pg.evaluate('vault.length'), 'unlock %.2fs'%(time.time()-t0))
    await pg.click('#settingsBtn'); await pg.wait_for_timeout(200); print('A settings enc:', await pg.text_content('#encVal'))

    for ver in (1,2):
      await pg.evaluate(MAKE_OLD, [ver,'legacy pass 123',OLD]); await fresh()
      t0=time.time(); r=await unlock('legacy pass 123', mutate=True)
      v=await store(); print(f'B v{ver} -> view {r}, toast "{await toast()}", stored v{v["version"]} {v.get("kdf")}, entries {await pg.evaluate("JSON.stringify(vault)==="+json.dumps(json.dumps(OLD,ensure_ascii=False,separators=(",",":"))))}, %.2fs'%(time.time()-t0))
      await fresh(); r=await unlock('legacy pass 123'); print(f'   re-unlock -> {r}, toast "{await toast()}", n={await pg.evaluate("vault.length")}')

      assert r == 'vaultView'
    print('REGRESSION migration used submitted password')

    # D 篡改
    good=await store()
    for label,mut in [('m changed (in bounds)',{'m':32768}),('t changed',{'t':4}),('m below bounds',{'m':1024}),('name changed',{'name':'argon2i'})]:
      bad=json.loads(json.dumps(good)); bad['kdf'].update(mut)
      await pg.evaluate("b=>chrome.storage.local.set({vault:b})", bad); await fresh()
      print('D tamper', label, '->', await unlock('legacy pass 123'))
    await pg.evaluate("b=>chrome.storage.local.set({vault:b})", good)

    # E 改主密码
    await fresh(); await unlock('legacy pass 123'); await pg.click('#settingsBtn'); await pg.click('[data-go=changeView]')
    await pg.fill('#curMaster','legacy pass 123'); await pg.fill('#nextMaster','brand new phrase 42'); await pg.fill('#nextConfirm','brand new phrase 42')
    await pg.evaluate("() => { $('changeForm').requestSubmit(); $('nextMaster').value='x' }")
    await waitfor("currentView==='settingsView'")
    assert await pg.evaluate("openVault('x').then(()=>false,()=>true)")
    print('REGRESSION unconfirmed password refused')
    v=await store(); print('E changed: v', v['version'], '| toast', await toast())
    await fresh(); print('E old pw ->', await unlock('legacy pass 123')); await fresh(); print('E new pw ->', await unlock('brand new phrase 42'), await pg.evaluate('vault.length'))

    # F 迁移失败回滚
    await pg.evaluate(MAKE_OLD, [2,'legacy pass 123',OLD]); await fresh()
    await pg.evaluate("() => { hashwasm.argon2id = async () => { throw new Error('boom') }; }")
    r=await unlock('legacy pass 123'); v=await store(); print('F rollback -> view', r, '| toast', await toast(), '| stored v', v['version'])
    await pg.evaluate("vault=[...vault,{id:'z',platform:'X',name:'added',username:'u',password:'p',url:'https://x.com/'}]; save()"); await pg.wait_for_timeout(500)
    v=await store(); print('F save while on v2 -> stored v', v['version'])
    await fresh(); r=await unlock('legacy pass 123'); v=await store(); print('F next unlock (argon ok) ->', r, 'v', v['version'], 'n', await pg.evaluate('vault.length'), '|', await toast())

    print('console errors/warnings:', errs)
    await ctx.close()
asyncio.run(main())
