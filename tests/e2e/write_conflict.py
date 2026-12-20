import json
import asyncio, shutil
from playwright.async_api import async_playwright
import os, pathlib, tempfile
# 仓库根目录即扩展目录；可用 MP_EXT 覆盖。CHROME_PATH 未设置时使用 Playwright 自带的 Chromium。
EXT = os.environ.get('MP_EXT') or str(pathlib.Path(__file__).resolve().parents[2])
CHROME = os.environ.get('CHROME_PATH') or None
WORK = os.environ.get('MP_WORK') or tempfile.mkdtemp(prefix='mp-e2e-')
os.makedirs(WORK, exist_ok=True)

async def main():
  shutil.rmtree(os.path.join(WORK,'prof4'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof4'), executable_path=CHROME, headless=False,
        args=['--headless=new','--no-sandbox','--disable-features=DisableLoadExtensionCommandLineSwitch',f'--disable-extensions-except={EXT}',f'--load-extension={EXT}'])
    await ctx.add_init_script("if(location.protocol==='chrome-extension:') localStorage.setItem('mv.lang'," + json.dumps(os.getenv('MP_LANG','en')) + ")")
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
    url=f"chrome-extension://{sw.url.split('/')[2]}/popup.html"
    a=await ctx.new_page(); errs=[]; a.on('pageerror', lambda e: errs.append(str(e)))
    async def waitfor(pg, js):
      for _ in range(200):
        if await pg.evaluate(js): return
        await pg.wait_for_timeout(100)
      raise Exception(js)
    await a.goto(url); await a.fill('#newMaster','correct horse battery'); await a.fill('#confirmMaster','correct horse battery')
    await a.click('#setupForm button[type=submit]'); await waitfor(a,"currentView==='vaultView'")
    await a.evaluate("() => { vault=[{id:'1',platform:'X',name:'mine',username:'u',password:'p',url:'https://x.com/'}]; return save(); }")
    # 模拟“另一个窗口刚刚写入、本窗口尚未收到通知”的竞态：把存储换成别人的数据，同时屏蔽本窗口的变更通知
    other = await a.evaluate("() => chrome.storage.local.get('vault').then(r => ({...r.vault, iv: 'AAAAAAAAAAAAAAAA', data: 'other-window-data'}))")
    await a.evaluate("o => { knownIv = knownIv; window.__other = o; }", other)
    await a.evaluate("() => { const real = chrome.storage.onChanged; } ")
    await a.evaluate("o => chrome.storage.local.set({vault:o}).then(()=>{ knownIv = knownIv; })", other)
    # 上面的写入会触发 onChanged 并锁定；为测试 CAS 本身，重新解锁前直接伪造状态
    await a.wait_for_timeout(200); print('after foreign write (onChanged path):', await a.evaluate('currentView'))
    # 直接测试写入前检查：在已解锁状态下把 knownIv 设成过期值再保存
    await a.evaluate("o => chrome.storage.local.set({vault:o})", other)
    await a.goto(url)
    # 恢复一个可解锁的保险箱
    await a.evaluate("() => chrome.storage.local.clear()"); await a.goto(url)
    await a.fill('#newMaster','correct horse battery'); await a.fill('#confirmMaster','correct horse battery'); await a.click('#setupForm button[type=submit]'); await waitfor(a,"currentView==='vaultView'")
    await a.evaluate("() => { vault=[{id:'1',platform:'X',name:'mine',username:'u',password:'p',url:'https://x.com/'}]; return save(); }")
    before = await a.evaluate("() => chrome.storage.local.get('vault').then(r=>r.vault.iv)")
    await a.evaluate("() => { knownIv = 'stale-version'; }")
    r = await a.evaluate("() => { vault=[...vault,{id:'2',platform:'X',name:'should-not-write',username:'u',password:'p',url:'https://x.com/'}]; return save().then(()=> 'written', e => 'rejected:' + e.message); }")
    await a.wait_for_timeout(200)
    after = await a.evaluate("() => chrome.storage.local.get('vault').then(r=>r.vault.iv)")
    print('CAS stale save ->', r, '| storage unchanged:', before == after, '| view:', await a.evaluate('currentView'), '| toast:', await a.text_content('#toast span'), '| vault in memory:', await a.evaluate('vault.length'))
    print('errors', errs); await ctx.close()
asyncio.run(main())
