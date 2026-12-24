import asyncio, json, shutil, re, os
from playwright.async_api import async_playwright
import os, pathlib, tempfile
# 仓库根目录即扩展目录；可用 MP_EXT 覆盖。CHROME_PATH 未设置时使用 Playwright 自带的 Chromium。
EXT = os.environ.get('MP_EXT') or str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH') or None
WORK = os.environ.get('MP_WORK') or tempfile.mkdtemp(prefix='mp-e2e-')
os.makedirs(WORK, exist_ok=True)

D=os.path.join(WORK,'kst'); os.makedirs(D, exist_ok=True)
ENTRIES=[{"id":"e1","platform":"X","name":"Northwind — Main","username":"social@northwind.studio","password":"Pw-1!","url":"https://x.com/i/flow/login","notes":"daily"},
         {"id":"e2","platform":"MCP","name":"Analytics MCP","username":"","password":"sk-live-123","url":"https://mcp.example.com/sse","authType":"bearer"}]
CRAFT = """async ([pw, entries, kdf]) => {
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const k = kdf || ARGON2_DEFAULT;
  const key=await deriveArgon2(pw, salt, ARGON2_DEFAULT);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aadV3(k)},key,new TextEncoder().encode(JSON.stringify({entries})));
  return {format:'media-popup-keystore',formatVersion:1,app:'Media POPUP',appVersion:'1.6.0',exportedAt:new Date().toISOString(),vaultId:'abcdef',
          vault:{version:3,kdf:argonKdf(k),salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))}} }"""
async def main():
  shutil.rmtree(os.path.join(WORK,'prof3'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof3'), executable_path=CHROME, headless=False, accept_downloads=True,
        args=['--headless=new','--no-sandbox','--disable-features=DisableLoadExtensionCommandLineSwitch',f'--disable-extensions-except={EXT}',f'--load-extension={EXT}'])
    await ctx.add_init_script("if(location.protocol==='chrome-extension:') localStorage.setItem('mv.lang'," + json.dumps(os.getenv('MP_LANG','en')) + ")")
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
    base=f"chrome-extension://{sw.url.split('/')[2]}/popup.html"
    errs=[]
    pg=await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    async def waitfor(page, js, timeout=25):
      for _ in range(int(timeout*10)):
        if await page.evaluate(js): return
        await page.wait_for_timeout(100)
      raise Exception('timeout '+js)
    async def idle(page, sel): await waitfor(page, f"!document.querySelector('{sel}').disabled")
    toast = lambda page: page.text_content('#toast span')
    await pg.goto(base)
    await pg.fill('#newMaster','correct horse battery'); await pg.fill('#confirmMaster','correct horse battery'); await pg.click('#setupForm button[type=submit]')
    await waitfor(pg,"currentView==='vaultView'")
    await pg.evaluate("e=>{vault=e; return save().then(render)}", ENTRIES)
    # ---- 导出
    await pg.click('#settingsBtn'); await pg.click('[data-go=exportView]'); await pg.wait_for_timeout(300)
    preview=await pg.text_content('#exportName'); print('EXPORT preview name:', preview, '| vaultId', await pg.text_content('#exportVaultId'), '|', await pg.text_content('#exportKdf'))
    await pg.fill('#exportPw','wrong'); await pg.click('#exportBtn'); await pg.wait_for_timeout(200); await idle(pg,'#exportBtn')
    print('EXPORT wrong pw -> invalid:', await pg.get_attribute('#exportPw','aria-invalid'), '|', await toast(pg))
    await pg.fill('#exportPw','correct horse battery')
    async with pg.expect_download() as dl: await pg.click('#exportBtn')
    d=await dl.value; path=f'{D}/{d.suggested_filename}'; await d.save_as(path)
    print('EXPORT file:', d.suggested_filename, '| pattern ok:', bool(re.fullmatch(r'MediaPOPUP-keystore_\d{4}-\d{2}-\d{2}_\d{4}_[0-9a-f]{6}\.json', d.suggested_filename)), '| toast:', await toast(pg))
    raw=open(path).read(); ks=json.loads(raw)
    print('EXPORT keys:', list(ks), '| vault keys:', list(ks['vault']), '| plaintext leak:', any(s in raw for s in ['northwind','sk-live','Pw-1','Analytics']))
    print('EXPORT pw field cleared:', await pg.input_value('#exportPw')=='' )
    # ---- 弹窗模式下导入页
    await pg.click('#exportView [data-back]'); await pg.click('[data-go=importView]')
    print('IMPORT popup mode: tab note visible', await pg.is_visible('#importTabNote'), '| form visible', await pg.is_visible('#importForm'))
    async with ctx.expect_page() as np: await pg.click('#openImportTab')
    tab=await np.value; tab.on('pageerror', lambda e: errs.append(str(e))); await tab.wait_for_load_state()
    print('TAB url:', tab.url.split('/')[-1], '| html mode:', await tab.evaluate("document.documentElement.dataset.mode"))
    await tab.fill('#master','correct horse battery'); await tab.click('#unlockBtn'); await waitfor(tab,"currentView==='importView'")
    print('TAB after unlock -> importView; form visible', await tab.is_visible('#importForm'), '| note hidden', not await tab.is_visible('#importTabNote'))
    # 打开第二个弹窗实例用于验证跨窗口锁定
    pop=await ctx.new_page(); await pop.goto(base); await pop.fill('#master','correct horse battery'); await pop.click('#unlockBtn'); await waitfor(pop,"currentView==='vaultView'")
    async def do_import(file, pw, mode='merge', clicks=1):
      await tab.set_input_files('#ksFile', file); await tab.wait_for_timeout(300)
      info=await tab.text_content('#fileInfo')
      if pw is None: return info, None
      if mode=='replace': await tab.click('[data-import-mode=replace]')
      await tab.fill('#importPw', pw)
      for _ in range(clicks): await tab.click('#importBtn'); await tab.wait_for_timeout(150)
      await idle(tab,'#importBtn'); await tab.wait_for_timeout(200)
      return info, await toast(tab)
    print('IMPORT same file merge:', await do_import(path,'correct horse battery'), '| n=', await tab.evaluate('vault.length'))
    print('  other window after no-op merge:', await pop.evaluate('currentView'))
    # 另一个保险箱的文件
    other=await tab.evaluate(CRAFT, ['other vault pass 9', ENTRIES[:1]+[{"id":"e9","platform":"Instagram","name":"IG","username":"ig.user","password":"p9","url":"https://www.instagram.com/accounts/login/"}], None])
    op=f'{D}/other.json'; json.dump(other, open(op,'w'))
    await tab.evaluate('()=>openImport()')
    print('IMPORT other wrong pw:', await do_import(op,'correct horse battery'), '| invalid', await tab.get_attribute('#importPw','aria-invalid'))
    await tab.evaluate('()=>openImport()')
    print('IMPORT other merge:', await do_import(op,'other vault pass 9'), '| n=', await tab.evaluate('vault.length'), '| view', await tab.evaluate('currentView'))
    print('  other window after real import:', await pop.evaluate('currentView'))
    # 替换：第一次点击只是确认
    await tab.evaluate('()=>openImport()')
    r=await do_import(op,'other vault pass 9','replace',1); print('REPLACE 1 click:', await tab.text_content('#importBtn span'), '| n=', await tab.evaluate('vault.length'))
    await tab.click('#importBtn'); await idle(tab,'#importBtn'); await tab.wait_for_timeout(200)
    print('REPLACE 2 clicks:', await toast(tab), '| n=', await tab.evaluate('vault.length'), [e['name'] for e in await tab.evaluate('vault')])
    # 恶意 / 异常文件
    bad={}
    bad['notjson']='{oops'
    bad['wrongformat']=json.dumps({"format":"something-else","formatVersion":1,"vault":other['vault']})
    v=json.loads(json.dumps(other)); v['vault']['kdf']['m']=1048576; bad['huge_m']=json.dumps(v)
    v=json.loads(json.dumps(other)); v['vault']['salt']='!!notb64'; bad['badb64']=json.dumps(v)
    v=json.loads(json.dumps(other)); v['vault']['version']=9; bad['badversion']=json.dumps(v)
    for n,c in bad.items(): open(f'{D}/{n}.json','w').write(c)
    open(f'{D}/big.json','w').write(' '*(10*1024*1024+10))
    await tab.evaluate('()=>openImport()')
    for n in list(bad)+['big']:
      info,_=await do_import(f'{D}/{n}.json',None)
      if n in ('huge_m','badb64'):
        await tab.fill('#importPw','other vault pass 9'); await tab.click('#importBtn'); await idle(tab,'#importBtn'); await tab.wait_for_timeout(150)
        info += ' -> ' + (await toast(tab) or '')
      print(f'BAD {n}:', info)
    # 条目清洗
    evil=[{"id":"x1","platform":"X","name":"ok","username":"u","password":"p","url":"https://x.com/"},
          {"id":"x2","platform":"X","name":"js","username":"u","password":"p","url":"javascript:alert(1)"},
          {"id":"x3","platform":"X","name":"http","username":"u","password":"p","url":"http://x.com/"},
          {"id":"<img src=x onerror=alert(1)>","platform":"<b>","name":"<img src=x onerror=alert(1)>","username":"u2","password":"p","url":"https://evil.example/","__proto__":{"polluted":True},"extra":"drop me"},
          {"id":"x5","platform":"X","name":"","username":"u","password":"p","url":"https://x.com/"},
          {"id":"x6","platform":"X","name":"N"*500,"username":"u6","password":"p","url":"https://x.com/","notes":"n"*5000},
          "string-entry", None]
    ef=await tab.evaluate(CRAFT, ['evil pass 99', evil, None]); json.dump(ef, open(f'{D}/evil.json','w'))
    info,msg=await do_import(f'{D}/evil.json','evil pass 99')
    got=await tab.evaluate("vault.filter(e=>['ok','N'.repeat(80)].includes(e.name)||e.name.startsWith('<img')).map(e=>({id:e.id,platform:e.platform,name:e.name.length>20?e.name.slice(0,20)+'…('+e.name.length+')':e.name,notes:(e.notes||'').length,keys:Object.keys(e)}))")
    print('SANITIZE toast:', msg); print('  kept:', got)
    print('  polluted?', await tab.evaluate("({}).polluted === true"), '| img rendered as element?', await tab.evaluate("!!document.querySelector('#list img')"))
    # Exercise the actual encrypted file input and re-open persisted data.
    async def select_backup(items):
      await tab.evaluate('openImport()')
      payload = await tab.evaluate(CRAFT, ['file password', items, None])
      await tab.set_input_files('#ksFile', {'name':'fixture.json', 'mimeType':'application/json',
                                           'buffer':json.dumps(payload).encode()})
      await waitfor(tab, '!!importFile')
      await tab.fill('#importPw', 'file password')

    async def replace(items):
      await select_backup(items)
      await tab.click('[data-import-mode=replace]')
      await tab.click('#importBtn')
      await tab.click('#importBtn')
      await idle(tab, '#importBtn')

    note = {'kind':'note', 'name':'first', 'content':'private test note', 'id':'same'}
    await select_backup([note])
    before = await tab.evaluate('vault.length')
    await tab.evaluate('''async () => {
      const pending = doImport(new Event('submit'));
      setImportMode('replace');
      await pending;
    }''')
    assert await tab.evaluate('vault.length') == before + 1
    print('REGRESSION merge retained originals')
    rev = await tab.evaluate('knownIv')
    for items in ([note, None], [dict(note, name='x'*81)], [note]*5001):
      await replace(items)
      assert await tab.evaluate("chrome.storage.local.get('vault').then(r=>r.vault.iv)") == rev
    print('REGRESSION partial replacement blocked')
    long = dict(ENTRIES[0], id='same', password='p'*4097, url='https://example.test/'+'x'*2050)
    await replace([note, long, dict(note, id=None, name='third')])
    stored = await tab.evaluate("openVault('correct horse battery').then(v=>v.entries)")
    assert len(stored) == 3 and len({item['id'] for item in stored}) == 3
    assert stored[1]['password'] == long['password'] and stored[1]['url'] == long['url']
    print('REGRESSION long fields intact and unique IDs')
    await tab.evaluate('edit(vault[0])')
    await tab.click('#deleteBtn')
    await tab.click('#deleteBtn')
    await waitfor(tab, "currentView==='vaultView'")
    assert await tab.evaluate('vault.length') == 2
    await tab.evaluate('edit(vault[0]); backToVault()')
    assert await tab.evaluate("editorSnapshot === ''")
    await tab.evaluate('edit(vault[1]); lock()')
    assert await tab.evaluate("!key && !editorSnapshot && !$('noteContent').value && !$('password').value")
    print('REGRESSION isolated deletion and editor cleanup')
    async def reopen():
      await tab.fill('#master','correct horse battery')
      await tab.click('#unlockBtn')
      await waitfor(tab, "currentView==='vaultView'")
    for operation in ('edit','delete'):
      await reopen()
      assert await tab.evaluate('''async operation => {
        const iv = knownIv;
        edit(vault[1]);
        if (operation==='delete') await onDelete();
        else $('noteContent').value='new note';
        const pending=operation==='delete' ? onDelete() : submitEntry(new Event('submit'));
        lock();
        await pending;
        return currentView==='unlockView' && !key && !vault.length && !editorSnapshot &&
          (await chrome.storage.local.get('vault')).vault.iv===iv;
      }''', operation)
      print('REGRESSION lock cancelled',operation)
    await reopen()
    system = dict(kind='system',sysType='server',host='example.test',username='demo',name='server',password='old',id='s')
    card = dict(kind='card',cardType='membership',number='ABC-42',issuer='A',pin='1234',name='member',id='c')
    await replace([system,card])
    await select_backup([dict(system,password='new'),dict(card,issuer='B',pin='4321'),
                         dict(system,id='another'),dict(card,id='another-card')])
    await tab.click('#importBtn')
    await waitfor(tab,"currentView==='vaultView'")
    saved = await tab.evaluate("openVault('correct horse battery').then(v=>v.entries)")
    assert len(saved)==len({e['id'] for e in saved})==4
    assert {e['password'] for e in saved if e['kind']=='system'}=={'old','new'}
    assert {(e['issuer'],e['pin']) for e in saved if e['kind']=='card'}=={('A','1234'),('B','4321')}
    print('REGRESSION merge preserved credential variants')
    print('page errors:', errs)
    await ctx.close()
asyncio.run(main())
