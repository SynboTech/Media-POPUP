"""1.7.1 加固：导入与显示时的字符清理、复制清理、显示自动遮住、未保存提示、分页渲染与性能。"""
import asyncio, json, shutil
from playwright.async_api import async_playwright
import os, pathlib, tempfile
EXT = os.environ.get('MP_EXT') or str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH') or None
WORK = os.environ.get('MP_WORK') or tempfile.mkdtemp(prefix='mp-e2e-')
os.makedirs(WORK, exist_ok=True)
CRAFT = """async ([pw, entries]) => {
  const salt=crypto.getRandomValues(new Uint8Array(16)), iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await deriveArgon2(pw, salt, ARGON2_DEFAULT);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aadV3(ARGON2_DEFAULT)},key,new TextEncoder().encode(JSON.stringify({entries})));
  return {format:'media-popup-keystore',formatVersion:1,app:'Media POPUP',appVersion:'1.7.1',exportedAt:new Date().toISOString(),vaultId:'abcdef',
          vault:{version:3,kdf:argonKdf(ARGON2_DEFAULT),salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(data))}} }"""
HOSTILE = [
  {"id":"h1","kind":"system","sysType":"server","name":"Jump host","host":"evil.example\nrm -rf ~","port":22,"username":"root\r\nwhoami","password":"pw","notes":"line1\nline2\u0007"},
  {"id":"h2","kind":"site","platform":"X","name":"\u202egnp.exe","username":"u\u0000ser","password":"p","url":"https://x.com/"},
  {"id":"h3","kind":"note","name":"Codes","content":"A-1\nB-2\u202e\u0008"},
]
async def main():
  shutil.rmtree(os.path.join(WORK,'prof8'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof8'), executable_path=CHROME, headless=False,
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
    await pg.goto(url); await pg.evaluate("() => { navigator.clipboard.writeText = async v => { window.__clip = v; }; }")
    await pg.fill('#newMaster','correct horse battery'); await pg.fill('#confirmMaster','correct horse battery')
    await pg.click('#setupForm button[type=submit]'); await waitfor("currentView==='importView'")
    # ---- 导入时清理
    ks=await pg.evaluate(CRAFT, ['file pass 1', HOSTILE]); f=os.path.join(WORK,'hostile.json'); open(f,'w').write(json.dumps(ks))
    await pg.set_input_files('#ksFile', f); await pg.wait_for_timeout(300)
    await pg.fill('#importPw','file pass 1'); await pg.click('#importBtn'); await waitfor("currentView==='vaultView'")
    got = await pg.evaluate("Object.fromEntries(vault.map(e=>[e.id,{name:e.name,host:e.host,username:e.username,notes:e.notes,content:e.content}]))")
    print('CLEAN import host:', json.dumps(got['h1']['host']), '| user:', json.dumps(got['h1']['username']), '| notes:', json.dumps(got['h1']['notes']))
    print('CLEAN import name:', json.dumps(got['h2']['name']), '| site user:', json.dumps(got['h2']['username']), '| note:', json.dumps(got['h3']['content']))
    # ---- 旧数据中已有的控制字符：显示与复制时清理
    await pg.evaluate("""()=>{vault=[...vault,{id:'old',kind:'system',sysType:'device',name:'Old\\u202eevil',host:'10.0.0.1\\nreboot',port:'',username:'adm\\nin',password:'x'}]; return save().then(render)}""")
    shown = await pg.evaluate("[...document.querySelectorAll('#list .meta strong, #list .meta small, #list .details dd')].filter(n => !n.closest('dd') || n.previousElementSibling?.textContent !== 'Notes' && n.previousElementSibling?.textContent !== '备注').map(n => n.textContent)")
    print('DISPLAY no control/bidi chars outside notes:', not any(ch in x for x in shown for ch in ['\u202e', '\n', '\r', '\u0000']))
    r = await pg.query_selector(".item[data-id='old']")
    await (await r.query_selector('[aria-label="Copy login"],[aria-label="复制账号"]')).click(); await pg.wait_for_timeout(150); c1 = await pg.evaluate('window.__clip')
    await (await r.query_selector('.pill')).click(); await pg.wait_for_timeout(150); c2 = await pg.evaluate('window.__clip')
    print('COPY cleaned user:', json.dumps(c1), '| address:', json.dumps(c2))
    # ---- 显示后自动遮住、收起时遮住
    await pg.evaluate("()=>{ REVEAL_MS = 400; }")
    r = await pg.query_selector(".item[data-id='h3']"); await (await r.query_selector('.meta')).click()
    body = await r.query_selector('.note-body'); await (await r.query_selector('.reveal-link')).click()
    shown = await body.text_content(); await pg.wait_for_timeout(700); after = await body.text_content()
    print('REVEAL shows then auto-hides:', shown.startswith('A-1'), after == '••••••••')
    await (await r.query_selector('.reveal-link')).click(); await (await r.query_selector('.meta')).click()
    print('REVEAL hidden on collapse:', await body.text_content() == '••••••••')
    # ---- 未保存的修改
    await pg.click('#addBtn'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    print('UNSAVED clean editor closes at once:', await pg.evaluate('currentView'))
    await pg.click('#addBtn'); await pg.fill('#accountName','draft'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    print('UNSAVED first Esc ->', await pg.evaluate('currentView'), '|', await pg.text_content('#toast span'))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
    print('UNSAVED second Esc ->', await pg.evaluate('currentView'))
    r = await pg.query_selector(".item[data-id='h2']"); await (await r.query_selector('.meta')).click(); await (await r.query_selector('.details .link:not(.reveal-link)')).click()
    await pg.click('[data-back]:visible'); await pg.wait_for_timeout(100)
    print('UNSAVED unchanged edit closes at once:', await pg.evaluate('currentView'))
    await pg.click('#addBtn')
    await pg.fill('#accountName','draft')
    await pg.click('#settingsBtn')
    assert await pg.input_value('#accountName') == 'draft' and await pg.is_visible('#editorView')
    await pg.fill('#accountName','revised')
    await pg.click('#settingsBtn')
    assert await pg.input_value('#accountName') == 'revised'
    await pg.click('#settingsBtn')
    assert await pg.is_visible('#settingsView')
    await pg.click('#settingsView [data-back]')
    print('REGRESSION settings protected draft')

    await pg.click('#addBtn')
    await pg.click('[data-kind=note]')
    await pg.fill('#accountName','pending')
    await pg.fill('#noteContent','first')
    await pg.evaluate("""() => {
      window.hold = navigator.locks.request('media-popup-vault', () => new Promise(r => window.release = r));
    }""")
    await waitfor('!!window.release')
    await pg.click('#saveBtn')
    await waitfor('navigator.locks.query().then(s=>s.pending.length>0)')
    await pg.evaluate("document.getElementById('noteContent').focus()")
    await pg.keyboard.type('second')
    await pg.click('#settingsBtn')
    assert await pg.is_visible('#editorView') and await pg.input_value('#noteContent') == 'first'
    await pg.evaluate('release()')
    await waitfor("currentView==='vaultView'")
    assert await pg.evaluate("openVault('correct horse battery').then(v=>v.entries.at(-1).content==='first')")
    print('REGRESSION pending save froze editor')

    async def reopen():
      await pg.fill('#master','correct horse battery')
      await pg.click('#unlockBtn')
      await waitfor("currentView==='vaultView'")

    assert await pg.evaluate("""async () => {
      const entry=vault.find(e=>e.id==='h2'), button=document.createElement('button');
      let sent=0, grant;
      chrome.runtime.sendMessage=async msg=>{if(msg.type==='LOGIN') sent++;return {ok:true}};
      chrome.permissions.request=async()=>true;
      await login(entry,button);
      if(sent!==1) return false;
      chrome.permissions.request=()=>new Promise(resolve=>{grant=resolve});
      const pending=login(entry,button);
      lock();grant(true);await pending;
      return sent===1 && currentView==='unlockView';
    }""")
    print('REGRESSION lock cancelled pending permission')
    await reopen()
    for action in ['leave','lock']:
      await pg.evaluate('openExport()')
      await pg.fill('#exportPw','correct horse battery')
      assert await pg.evaluate("""async action => {
        let clicked=false, proceed, started;
        const ready=new Promise(resolve=>started=resolve);
        const original=decryptBlob;
        decryptBlob=async (...args)=>{
          await new Promise(resolve=>{proceed=resolve;started()});
          return original(...args);
        };
        HTMLAnchorElement.prototype.click=()=>{clicked=true};
        const pending=doExport(new Event('submit'));
        await ready;
        if(action==='lock') lock(); else goBack();
        proceed();await pending;decryptBlob=original;
        return !clicked;
      }""",action)
    print('REGRESSION lock and navigation cancelled export')
    await reopen()
    # Exercise an actual replace import, followed by ordinary metadata edits.
    await pg.evaluate("openImport()")
    sample = dict(name="Demo", username="demo", password="a\r\nb\nc", notes="private-marker")
    items = [
      dict(sample, id="site", kind="site", platform="X", url="https://example.org/"),
      dict(sample, id="mcp", kind="mcp", platform="MCP", url="https://x.com/i/flow/login", authType="bearer"),
      dict(sample, id="server", kind="system", sysType="server", host="demo.example", port=22),
      dict(id="card", kind="card", name="Sample", cardType="payment", number="4242424242424242", cvv="123", pin="1234"),
    ]
    backup = await pg.evaluate(CRAFT, ["file pass 1", items])
    await pg.set_input_files('#ksFile', dict(name='test.json', mimeType='application/json', buffer=json.dumps(backup).encode()))
    await waitfor('!!importFile')
    await pg.fill('#importPw','file pass 1')
    await pg.click('[data-import-mode=replace]')
    await pg.click('#importBtn')
    await pg.click('#importBtn')
    await waitfor("currentView==='vaultView'")
    assert await pg.evaluate("""()=> {
      $('search').value='private-marker';
      const hidden=visibleEntries().length===0;
      $('search').value='demo.example';
      const found=visibleEntries().length===1;
      $('search').value='';
      return hidden && found;
    }""")
    print('REGRESSION search excludes notes')
    for item in items[:3]:
      await pg.evaluate("id=>edit(vault.find(e=>e.id===id))", item['id'])
      if item['id']=='mcp':
        assert await pg.input_value('#loginUrl')==item['url']
        print('REGRESSION MCP default URL preserved')
      await pg.fill('#accountName',item['id']+' renamed')
      await pg.click('#saveBtn')
      await waitfor("currentView==='vaultView'")
    assert await pg.evaluate("""async secret => {
      const {entries}=await openVault('correct horse battery');
      return entries.length===4 && entries.slice(0,3).every(e=>e.password===secret && e.name===e.id+' renamed');
    }""",sample['password'])
    print('REGRESSION multiline credentials round trip')
    assert await pg.evaluate("""async()=>{
      edit(vault[0]);
      $('password').value='replacement';
      await submitEntry(new Event('submit'));
      return (await openVault('correct horse battery')).entries[0].password==='replacement';
    }""")
    print('REGRESSION explicit secret replacement')
    assert await pg.evaluate("""async()=>{
      edit(vault[2]); setSysType('wifi');
      if(form.sysType!=='server')return false;
      await submitEntry(new Event('submit'));
      edit(vault[3]); setCardType('other');
      if(form.cardType!=='payment')return false;
      await submitEntry(new Event('submit'));
      const {entries}=await openVault('correct horse battery');
      const [, ,server,card]=entries;
      if(server.port!==22 || server.username!=='demo'||card.cvv!=='123'||card.pin!=='1234')return false;
      edit(card); $('cardCvv').value='';setCardType('other');
      if(form.cardType!=='payment')return false;
      $('cardPin').value='';setCardType('other');
      if(form.cardType!=='other')return false;
      edit(server); $('sysPort').value='';setSysType('wifi');
      if(form.sysType!=='server')return false;
      $('sysUser').value='';setSysType('wifi');
      return form.sysType==='wifi';
    }""")
    print('REGRESSION subtype field protection')
    await pg.evaluate("edit(vault[0])")
    await pg.click('#deleteBtn')
    assert await pg.evaluate("$('deleteBtn').classList.contains('armed')")
    await pg.fill('#accountName','Revised')
    assert not await pg.evaluate("$('deleteBtn').classList.contains('armed')")
    await pg.click('#deleteBtn')
    assert await pg.evaluate("currentView==='editorView' && $('deleteBtn').classList.contains('armed') && vault.length===4")
    await pg.click('#deleteBtn')
    await waitfor("currentView==='vaultView' && vault.length===3")
    print('REGRESSION edits reset deletion')
    assert await pg.evaluate("""()=>strength('abcabcabc').level>=2 && strength('aaaaaaaaa').level>=2
      && strength('12345678').level===1 && strength('😀😁😂😃😄').params.n===4
      && strength('👩‍💻'.repeat(8)).level===1 && strength('👩‍💻'.repeat(9)).level>=2""")
    print('REGRESSION nine grapheme minimum')
    elapsed=await pg.evaluate("""()=>{
      const old=Array.from({length:5000},(_,i)=>({id:'n'+i,kind:'note',name:'Item '+i,content:'demo'}));
      const incoming=old.map(e=>({...e})).reverse();
      const start=performance.now();
      const result=mergeEntries(old,incoming);
      const ms=performance.now()-start;
      const change={...old[0],content:'changed'};
      const mixed=mergeEntries(old.slice(0,2),[change,{...change,id:'new'},old[1]]);
      if(result.length!==5000 || mixed.length!==3 || new Set(mixed.map(e=>e.id)).size!==3 ||
         mixed[2].content!=='changed' || mixed[0].content!=='demo')throw Error('merge');
      return Math.round(ms);
    }""")
    print('REGRESSION indexed merge 5000', elapsed, 'ms')
    # ---- 分页与性能
    perf = await pg.evaluate("""() => {
      const v=[]; for (let i=0;i<5000;i++) v.push({id:'p'+i,kind:'system',sysType:'server',name:'Server '+i,host:'10.0.'+(i%255)+'.1',port:22,username:'root',password:'x'});
      vault=v; infoCache=new WeakMap(); renderLimit=PAGE_SIZE;
      const t0=performance.now(); render(); const t1=performance.now();
      const rows=document.querySelectorAll('#list .item').length, more=document.querySelector('#list .more')?.textContent;
      document.querySelector('#list .more').click(); const rows2=document.querySelectorAll('#list .item').length;
      const s=document.getElementById('search'); s.value='server 4999'; renderLimit=PAGE_SIZE;
      const t2=performance.now(); render(); const t3=performance.now();
      const hits=document.querySelectorAll('#list .item').length; s.value=''; render();
      return {rows, more, rows2, hits, render_ms: Math.round(t1-t0), search_ms: Math.round(t3-t2), nodes: document.querySelectorAll('#list *').length};
    }""")
    print('PAGINATION rows:', perf['rows'], '| more:', perf['more'], '| after more:', perf['rows2'], '| search hits:', perf['hits'])
    print(f"PERF 5000 entries: render {perf['render_ms']} ms, search {perf['search_ms']} ms, list nodes {perf['nodes']}")
    print('PERF fast:', perf['render_ms'] < 120 and perf['search_ms'] < 120)
    # 大小写变化导致长度变化的字符不报错
    await pg.evaluate("()=>{vault=[{id:'i1',kind:'note',name:'İstanbul office',content:'x'}]; render(); document.getElementById('search').value='i'; render();}")
    print('HIGHLIGHT special case rows:', await pg.evaluate("document.querySelectorAll('#list .item').length"))
    print('errors', errs); await ctx.close()
asyncio.run(main())
