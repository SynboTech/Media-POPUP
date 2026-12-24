'use strict';

const POPUP_URL = chrome.runtime.getURL('popup.html');
const LOAD_TIMEOUT_MS = 20000;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  // 只接受本扩展自己的 popup 发来的消息
  if (sender.id !== chrome.runtime.id || !sender.url || !sender.url.startsWith(POPUP_URL)) return;
  if (message?.type !== 'LOGIN') return;
  startLogin(message.entry).then(
    () => reply({ ok: true }),
    error => reply({ ok: false, error: error.message || 'E_OPEN_FAILED' })
  );
  return true;
});

async function startLogin(entry) {
  const { url, username, password } = entry || {};
  if (typeof url !== 'string' || typeof username !== 'string' || typeof password !== 'string') throw Error('E_BAD_ENTRY');
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.username || target.password || !username || !password) throw Error('E_BAD_ENTRY');
  if (!await chrome.permissions.contains({ origins: [`${target.origin}/*`] })) throw Error('E_NOT_GRANTED');

  const tab = await chrome.tabs.create({ url: target.href, active: false });
  let done = false;

  const finish = async () => {
    chrome.tabs.onUpdated.removeListener(onUpdate);
    clearTimeout(timer);
    await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
  };

  async function onUpdate(tabId, change, updated) {
    if (done || tabId !== tab.id || change.status !== 'complete') return;
    done = true; // 防止监听器与下方的直接检查各触发一次，导致重复填写/提交
    try {
      // 没有 tabs 权限时，只有已授权网站的 URL 可见；跳到其他网站时 url 为空，直接放弃
      if (!updated.url || new URL(updated.url).origin !== target.origin) throw Error('登录页跳转至其他网站');
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'ISOLATED',
        func: fillLogin,
        args: [username, password, target.origin]
      });
      if (result?.result) console.info('自动填写：', result.result);
    } catch (error) {
      console.warn('自动填写未完成：', error.message);
    }
    await finish();
  }

  const timer = setTimeout(() => { done = true; finish(); }, LOAD_TIMEOUT_MS);
  chrome.tabs.onUpdated.addListener(onUpdate);
  const current = await chrome.tabs.get(tab.id).catch(() => null);
  if (current?.status === 'complete') await onUpdate(tab.id, { status: 'complete' }, current);
}

// 注入到登录页（隔离环境）执行；必须自包含
async function fillLogin(username, password, expectedOrigin) {
  const sameOrigin = () => location.origin === expectedOrigin;
  if (!sameOrigin()) return 'origin-mismatch';

  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length)
    && getComputedStyle(el).visibility !== 'hidden';
  const findPasswords = () => [...document.querySelectorAll('input[type="password"]')]
    .filter(el => visible(el) && !el.disabled && !el.readOnly);

  // 单页应用的登录框常常在 load 之后才渲染，最多等 8 秒
  let passwords = findPasswords();
  const deadline = Date.now() + 8000;
  while (passwords.length === 0 && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 250));
    if (!sameOrigin()) return 'origin-mismatch';
    passwords = findPasswords();
  }
  if (passwords.length !== 1) return passwords.length ? 'multiple-password-fields' : 'no-password-field';

  const pass = passwords[0];
  const form = pass.form;
  const skip = ['hidden', 'checkbox', 'radio', 'submit', 'button', 'password', 'search', 'file', 'image', 'reset', 'range', 'color'];
  const candidates = [...(form || document).querySelectorAll('input')]
    .filter(el => el.form === form && visible(el) && el !== pass && !el.disabled && !el.readOnly && !skip.includes(el.type));
  const hint = el => `${el.type} ${el.name} ${el.id} ${el.autocomplete} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`.toLowerCase();
  const userWords = ['email', 'username', 'user', 'login', 'account', 'phone', 'mobile', '账号', '邮箱', '手机', '用户名'];
  let user = candidates.find(el => userWords.some(w => hint(el).includes(w)));
  // 没有表单时不做宽泛匹配，避免把账号填进页面上无关的输入框
  if (!user && form) user = candidates.find(el => ['email', 'text', 'tel'].includes(el.type));
  if (!user) return 'no-username-field';

  if (!form) return 'unsafe-form';
  const submitters = () => [...form.elements].filter(el =>
    el.type === 'submit' && el.form === form && !el.disabled && visible(el));
  const [submit] = submitters();
  function isSignIn() {
    const fields = [...form.elements];
    if (fields.filter(el => el.type === 'password').length !== 1 ||
        fields.some(el => /\bnew-password\b/i.test(el.getAttribute('autocomplete') || ''))) return false;
    const buttons = submitters();
    if (buttons.length > 1 || buttons[0] !== submit) return false;
    const label = [submit?.textContent, submit?.value, submit?.getAttribute('aria-label')].join(' ');
    const paths = [location.pathname, form.getAttribute('action'), submit?.getAttribute('formaction')].join(' ');
    const negative = /sign[\s_-]*up|register|registration|create[\s_-]*(?:an[\s_-]*)?account|join[\s_-]*now|(?:forgot|recover|reset|change|new|update)[\s_-]*(?:password|passwd)|password[\s_/-]*(?:reset|change|recover)|注册|註冊|建立帳戶|创建账户|重置|找回|修改密码|變更密碼/i;
    if (negative.test([label, paths, form.id, pass.name, pass.id].join(' '))) return false;
    const login = /\b(?:log|sign)[\s_-]*in\b|登录|登陆|登入/i;
    return /\bcurrent-password\b/i.test(pass.autocomplete) || login.test(label) ||
      login.test(submit?.getAttribute('formaction') || form.getAttribute('action') || '');
  }
  function safeTarget() {
    if (!sameOrigin() || !pass.isConnected || !user.isConnected ||
        pass.form !== form || user.form !== form || pass.type !== 'password' || !isSignIn()) return false;
    const local = href => {
      try {
        const url = new URL(href);
        return url.protocol === 'https:' && url.origin === expectedOrigin;
      } catch { return false; }
    };
    return form.method === 'post' && local(form.action) &&
      (!submit?.hasAttribute('formaction') || local(submit.formAction)) &&
      (!submit?.hasAttribute('formmethod') || submit.formMethod === 'post');
  }

  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const set = (el, value) => {
    el.focus();
    if (!safeTarget()) return false;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  if (!safeTarget() || !set(user, username) || !set(pass, password)) return 'unsafe-form';
  if (!safeTarget()) return 'unsafe-form';
  HTMLFormElement.prototype.requestSubmit.call(form, submit);
  return 'submitted';
}
