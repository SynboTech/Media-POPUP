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
  shutil.rmtree(os.path.join(WORK,'prof2'), ignore_errors=True)
  async with async_playwright() as p:
    ctx=await p.chromium.launch_persistent_context(os.path.join(WORK,'prof2'), executable_path=CHROME, headless=False,
        args=['--headless=new','--no-sandbox','--disable-features=DisableLoadExtensionCommandLineSwitch',f'--disable-extensions-except={EXT}',f'--load-extension={EXT}'])
    await ctx.add_init_script("if(location.protocol==='chrome-extension:') localStorage.setItem('mv.lang'," + json.dumps(os.getenv('MP_LANG','en')) + ")")
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker')
    url=f"chrome-extension://{sw.url.split('/')[2]}/popup.html"
    a=await ctx.new_page(); b=await ctx.new_page(); errs=[]
    for pg in (a,b): pg.on('pageerror', lambda e: errs.append(str(e)))
    async def waitfor(pg, js):
      for _ in range(200):
        if await pg.evaluate(js): return
        await pg.wait_for_timeout(100)
      raise Exception(js)
    await a.goto(url); await a.fill('#newMaster','correct horse battery'); await a.fill('#confirmMaster','correct horse battery')
    await a.click('#setupForm button[type=submit]'); await waitfor(a,"currentView==='vaultView'")
    await b.goto(url); await b.fill('#master','correct horse battery'); await b.click('#unlockBtn'); await waitfor(b,"currentView==='vaultView'")
    # A 自己保存：A 不应被锁
    await a.evaluate("() => { vault=[{id:'1',platform:'X',name:'a',username:'u',password:'p',url:'https://x.com/'}]; return save(); }"); await a.wait_for_timeout(300)
    print('after A saves: A =', await a.evaluate('currentView'), '| B =', await b.evaluate('currentView'), '| B toast:', await b.text_content('#toast span'))
    # B 重新解锁后看到 A 的数据
    await b.fill('#master','correct horse battery'); await b.click('#unlockBtn'); await waitfor(b,"currentView==='vaultView'")
    print('B sees entries:', await b.evaluate('vault.length'), '| A still:', await a.evaluate('currentView'))
    # B 改主密码 → A 应被锁
    await b.click('#settingsBtn'); await b.click('[data-go=changeView]')
    await b.fill('#curMaster','correct horse battery'); await b.fill('#nextMaster','brand new phrase 42'); await b.fill('#nextConfirm','brand new phrase 42'); await b.click('#changeBtn')
    await waitfor(b,"currentView==='settingsView'"); await a.wait_for_timeout(300)
    print('after B changes master: A =', await a.evaluate('currentView'), '| B =', await b.evaluate('currentView'))
    print('errors', errs); await ctx.close()
asyncio.run(main())
