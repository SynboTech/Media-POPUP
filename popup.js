'use strict';

/* ================= 常量 ================= */
const $ = id => document.getElementById(id);
const enc = new TextEncoder();
const dec = new TextDecoder();

const KDF_ITERATIONS = 600000;
const KDF_MIN = 100000;
const KDF_MAX = 10000000;
const IDLE_LOCK_MS = 5 * 60 * 1000;

const PLATFORMS = [
  { id: 'X', mono: 'X', color: 'var(--ink)', url: 'https://x.com/i/flow/login' },
  { id: 'Instagram', mono: 'Ig', color: '#c13584', url: 'https://www.instagram.com/accounts/login/' },
  { id: 'Facebook', mono: 'f', color: '#1877f2', url: 'https://www.facebook.com/login/' },
  { id: 'TikTok', mono: 'Tk', color: 'var(--ink)', url: 'https://www.tiktok.com/login' },
  { id: 'YouTube / Google', label: 'YouTube', mono: 'G', color: '#e8453c', url: 'https://accounts.google.com/' },
  { id: 'LinkedIn', mono: 'in', color: '#0a66c2', url: 'https://www.linkedin.com/login' },
  { id: 'Reddit', mono: 'R', color: '#ff4500', url: 'https://www.reddit.com/login/' },
  { id: '微博', mono: '微', color: '#e6162d', url: 'https://passport.weibo.cn/signin/login' },
  { id: '小红书', mono: '红', color: '#ff2442', url: 'https://www.xiaohongshu.com/' },
  { id: '其他', mono: '', color: 'var(--ink-2)', url: '' }
];
const MCP = { id: 'MCP', mono: 'M', color: '#7462dc', url: '' };
const platformOf = id => id === 'MCP' ? MCP : (PLATFORMS.find(p => p.id === id) || PLATFORMS[PLATFORMS.length - 1]);
const isDefaultUrl = url => !url || PLATFORMS.some(p => p.url && p.url === url);

/* ================= 状态 ================= */
let vault = [];
let key = null;
let salt = null;
let editing = null;
let filter = 'all';
let form = { kind: 'site', platform: 'X', auth: 'bearer' };
let saving = Promise.resolve();
let idleTimer = null;

/* ================= 工具 ================= */
const b64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const svgIcon = name => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
};
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children.filter(Boolean));
  return node;
};
const hostOf = url => { try { return new URL(url).host; } catch { return url || ''; } };

let toastTimer;
function toast(text, type = 'ok') {
  const t = $('toast');
  t.classList.toggle('error', type === 'error');
  t.querySelector('use').setAttribute('href', type === 'error' ? '#i-alert' : '#i-check');
  t.querySelector('span').textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), type === 'error' ? 3200 : 2200);
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  btn.classList.toggle('loading', busy);
  if (label) btn.querySelector('span').textContent = label;
}

function strength(pw) {
  if (!pw) return { level: 0, text: '长度越长越安全，可混合大小写、数字和符号。' };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
  const unique = new Set(pw).size;
  if (pw.length < 9) return { level: 1, text: `还差 ${9 - pw.length} 个字符` };
  if (unique < 4) return { level: 1, text: '重复字符太多' };
  let level = 2;
  if (pw.length >= 12 && classes >= 2) level = 3;
  if ((pw.length >= 16 && classes >= 2) || (pw.length >= 12 && classes >= 3)) level = 4;
  return { level, text: ['', '太弱', '一般', '较强', '很强'][level] };
}
function bindMeter(input, meter, text) {
  input.addEventListener('input', () => {
    const s = strength(input.value);
    meter.dataset.level = s.level;
    if (text) text.textContent = s.text;
  });
}

function generatePassword(length = 20) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%^&*-_=+?'];
  const all = sets.join('');
  const limit = Math.floor(0x100000000 / all.length) * all.length;
  for (;;) {
    const out = [];
    while (out.length < length) {
      for (const n of crypto.getRandomValues(new Uint32Array(length))) {
        if (n < limit && out.length < length) out.push(all[n % all.length]);
      }
    }
    const pw = out.join('');
    if (sets.every(s => [...pw].some(c => s.includes(c)))) return pw;
  }
}

/* ================= 加密存储 ================= */
async function derive(password, saltBytes, iterations) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}
const aadFor = iterations => enc.encode(JSON.stringify({ v: 2, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations } }));

async function writeVault() {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(KDF_ITERATIONS) },
    key, enc.encode(JSON.stringify({ entries: vault }))
  );
  await chrome.storage.local.set({
    vault: {
      version: 2,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: KDF_ITERATIONS },
      salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data))
    }
  });
}
const save = () => (saving = saving.catch(() => {}).then(writeVault));

// 用主密码打开存储中的保险箱；兼容 1.2.0 的 v1 格式
async function openVault(password) {
  const { vault: stored } = await chrome.storage.local.get('vault');
  if (!stored) throw Error('missing');
  let iterations = KDF_ITERATIONS;
  let params = {};
  if (stored.version === 2) {
    const k = stored.kdf || {};
    if (k.name !== 'PBKDF2' || k.hash !== 'SHA-256' || !Number.isInteger(k.iterations) || k.iterations < KDF_MIN || k.iterations > KDF_MAX) throw Error('kdf');
    iterations = k.iterations;
    params = { additionalData: aadFor(iterations) };
  }
  const saltBytes = unb64(stored.salt);
  const derived = await derive(password, saltBytes, iterations);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(stored.iv), ...params }, derived, unb64(stored.data));
  const parsed = JSON.parse(dec.decode(plain));
  if (!Array.isArray(parsed.entries)) throw Error('format');
  return { entries: parsed.entries, key: derived, salt: saltBytes, needsUpgrade: stored.version !== 2 || iterations !== KDF_ITERATIONS };
}

/* ================= 视图 ================= */
const VIEWS = ['setupView', 'unlockView', 'vaultView', 'editorView', 'settingsView'];
function show(name) {
  VIEWS.forEach(id => $(id).classList.toggle('hidden', id !== name));
  document.body.dataset.view = name;
  const open = !!key;
  $('lockBtn').classList.toggle('hidden', !open);
  $('settingsBtn').classList.toggle('hidden', !open || name === 'settingsView');
  $('status').dataset.state = open ? 'open' : 'locked';
  $('statusText').textContent = open ? '已解锁 · 本机加密' : (name === 'setupView' ? '尚未创建' : '已锁定');
}

function lock(note) {
  key = null; salt = null; vault = []; editing = null;
  clearEditor();
  $('changeForm').reset();
  $('search').value = '';
  $('list').replaceChildren();
  clearTimeout(idleTimer);
  show('unlockView');
  $('master').focus();
  if (note) toast(note);
}
function touch() {
  if (!key) return;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => lock('闲置 5 分钟，已自动锁定'), IDLE_LOCK_MS);
}
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, touch, true));

function enterVault() {
  render();
  show('vaultView');
  touch();
  $('search').focus();
}

/* ================= 列表 ================= */
function highlight(text, q) {
  const frag = document.createDocumentFragment();
  if (!q) { frag.append(text); return frag; }
  const i = text.toLocaleLowerCase().indexOf(q);
  if (i < 0) { frag.append(text); return frag; }
  frag.append(text.slice(0, i), el('mark', { text: text.slice(i, i + q.length) }), text.slice(i + q.length));
  return frag;
}

function avatarFor(entry, cls = 'avatar') {
  const p = platformOf(entry.platform);
  const a = el('span', { class: cls, 'aria-hidden': 'true', text: p.mono || (entry.name || '?').trim().slice(0, 1).toUpperCase() });
  a.style.setProperty('--c', p.color);
  return a;
}

function visibleEntries() {
  const q = $('search').value.trim().toLocaleLowerCase();
  return vault.filter(e => {
    if (filter === 'mcp' && e.platform !== 'MCP') return false;
    if (filter === 'site' && e.platform === 'MCP') return false;
    return !q || `${e.platform} ${e.name} ${e.username || ''} ${e.notes || ''} ${hostOf(e.url)}`.toLocaleLowerCase().includes(q);
  });
}

function render() {
  const q = $('search').value.trim().toLocaleLowerCase();
  const mcpCount = vault.filter(e => e.platform === 'MCP').length;
  $('cAll').textContent = vault.length;
  $('cSite').textContent = vault.length - mcpCount;
  $('cMcp').textContent = mcpCount;

  const list = $('list');
  list.replaceChildren();
  const entries = visibleEntries();

  if (!entries.length) {
    const empty = !vault.length;
    list.append(el('div', { class: 'empty' },
      el('div', { class: 'gate-mark' }, svgIcon(empty ? 'shield' : 'search')),
      el('strong', { text: empty ? '保险箱还是空的' : '没有匹配的结果' }),
      el('p', { text: empty ? '添加第一个媒体账户或 MCP 服务。' : '换个关键词，或切换上方分类。' }),
      empty ? el('button', { class: 'btn primary', type: 'button', onclick: () => edit() }, svgIcon('plus'), el('span', { text: '添加账户' })) : null
    ));
    return;
  }

  const group = el('div', { class: 'group-list' });
  for (const entry of entries) group.append(renderItem(entry, q));
  list.append(group);
}

function renderItem(entry, q) {
  const isMcp = entry.platform === 'MCP';
  const p = platformOf(entry.platform);
  const sub = isMcp ? (entry.username ? `${entry.username} · ${hostOf(entry.url)}` : hostOf(entry.url)) : entry.username;

  const item = el('div', { class: 'item' });
  const detailsId = `d-${entry.id}`;
  const meta = el('button', { class: 'meta', type: 'button', 'aria-expanded': 'false', 'aria-controls': detailsId, title: '展开详情' },
    el('strong', {}, highlight(entry.name, q)),
    el('small', {}, highlight(`${isMcp ? 'MCP' : (p.label || p.id)} · ${sub}`, q))
  );
  meta.addEventListener('click', () => {
    const open = item.classList.toggle('open');
    meta.setAttribute('aria-expanded', String(open));
  });

  const iconBtn = (icon, label, fn) => {
    const b = el('button', { class: 'icon-btn', type: 'button', title: label, 'aria-label': label }, svgIcon(icon));
    b.addEventListener('click', async () => {
      if (await fn()) {
        b.classList.add('done');
        b.querySelector('use').setAttribute('href', '#i-check');
        setTimeout(() => { b.classList.remove('done'); b.querySelector('use').setAttribute('href', `#i-${icon}`); }, 1200);
      }
    });
    return b;
  };

  const actions = el('div', { class: 'row-actions' });
  if (isMcp) {
    actions.append(
      iconBtn('link', '复制服务地址', () => copy(entry.url, '服务地址')),
      iconBtn('key', '复制 API Key', () => copy(entry.password, 'API Key')),
      el('button', { class: 'pill', type: 'button', title: '复制 mcpServers JSON 配置', onclick: () => copyConfig(entry) }, '复制配置')
    );
  } else {
    const loginBtn = el('button', { class: 'pill', type: 'button', title: `打开 ${hostOf(entry.url)} 并自动填写` }, '登录');
    loginBtn.addEventListener('click', () => login(entry, loginBtn));
    actions.append(
      iconBtn('user', '复制账号', () => copy(entry.username, '账号')),
      iconBtn('key', '复制密码', () => copy(entry.password, '密码')),
      loginBtn
    );
  }

  const dl = el('dl');
  const add = (k, v, mono) => { if (v) dl.append(el('dt', { text: k }), el('dd', { text: v, class: mono ? 'mono' : null })); };
  add(isMcp ? '地址' : '登录页', entry.url, true);
  if (isMcp) add('认证', entry.authType === 'x-api-key' ? 'X-API-Key 请求头' : 'Authorization: Bearer');
  add('备注', entry.notes);
  const details = el('div', { class: 'details', id: detailsId }, dl,
    el('button', { class: 'link', type: 'button', style: 'margin-top:8px', onclick: () => edit(entry) }, '编辑此项 →'));

  item.append(el('div', { class: 'row' }, avatarFor(entry), meta, actions), details);
  item.dataset.id = entry.id;
  return item;
}

/* ================= 操作 ================= */
async function copy(value, label) {
  try {
    await navigator.clipboard.writeText(value || '');
    toast(`${label}已复制`);
    return true;
  } catch {
    toast('复制失败，请检查剪贴板权限', 'error');
    return false;
  }
}

function copyConfig(entry) {
  const name = entry.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'media-mcp';
  const headers = entry.authType === 'x-api-key' ? { 'X-API-Key': entry.password } : { Authorization: `Bearer ${entry.password}` };
  return copy(JSON.stringify({ mcpServers: { [name]: { url: entry.url, headers } } }, null, 2), 'AI 客户端配置');
}

function validUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw Error('网址格式不正确'); }
  if (url.protocol !== 'https:') throw Error('仅支持 https:// 开头的网址');
  if (url.username || url.password) throw Error('网址中不能包含用户名或密码');
  return url.href;
}

async function login(entry, btn) {
  let url, origin;
  try { url = validUrl(entry.url); origin = new URL(url).origin; } catch (e) { toast(e.message, 'error'); return; }
  // permissions.request 必须在用户点击的同一调用栈中发起，不能放在其他 await 之后
  let granted = false;
  try { granted = await chrome.permissions.request({ origins: [`${origin}/*`] }); } catch { granted = false; }
  if (!granted) { toast('未授权该网站，无法自动登录', 'error'); return; }
  btn.disabled = true;
  btn.textContent = '打开中…';
  try {
    const result = await chrome.runtime.sendMessage({ type: 'LOGIN', entry: { url, username: entry.username, password: entry.password } });
    if (!result?.ok) throw Error(result?.error || '无法打开登录页');
    toast(`已打开 ${new URL(url).host}，正在自动填写`);
  } catch (error) {
    toast(error.message || '自动登录失败', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '登录';
  }
}

/* ================= 编辑器 ================= */
function renderPlatformChips() {
  const wrap = $('platforms');
  wrap.replaceChildren();
  for (const p of PLATFORMS) {
    const dot = el('span', { class: 'dot', text: p.mono || '·' });
    dot.style.setProperty('--c', p.color);
    const label = p.label || p.id;
    const chip = el('button', { class: 'chip', type: 'button', role: 'radio', 'aria-checked': String(form.platform === p.id), 'data-platform': p.id }, p.mono === label ? null : dot, label);
    if (p.mono === label) chip.classList.add('plain');
    chip.addEventListener('click', () => selectPlatform(p.id));
    wrap.append(chip);
  }
}

function selectPlatform(id) {
  const prev = platformOf(form.platform);
  form.platform = id;
  const url = $('loginUrl').value.trim();
  if (!url || url === prev.url) $('loginUrl').value = platformOf(id).url;
  $('platforms').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', String(c.dataset.platform === id)));
}

function setKind(kind) {
  form.kind = kind;
  const mcp = kind === 'mcp';
  document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.kind === kind)));
  $('platformField').classList.toggle('hidden', mcp);
  $('authField').classList.toggle('hidden', !mcp);
  $('genBtn').classList.toggle('hidden', mcp);
  $('password').closest('.input-wrap').classList.toggle('two', !mcp);
  $('usernameLabel').textContent = mcp ? '服务标识（可选）' : '登录账号';
  $('passwordLabel').textContent = mcp ? 'API Key' : '密码';
  $('urlLabel').textContent = mcp ? 'MCP 服务地址' : '登录页网址';
  $('username').placeholder = mcp ? '例如：内容分析服务' : '邮箱、手机号或用户名';
  $('password').placeholder = mcp ? '服务的 API Key' : '网站账户密码';
  $('loginUrl').placeholder = mcp ? 'https://example.com/mcp' : 'https://example.com/login';
  $('accountName').placeholder = mcp ? '例如：内容分析 MCP' : '例如：品牌主账号';
  resetUrlHint();
  const url = $('loginUrl').value.trim();
  if (mcp && isDefaultUrl(url)) $('loginUrl').value = '';
  if (!mcp && !url) $('loginUrl').value = platformOf(form.platform).url;
}

function resetUrlHint() {
  const hint = $('urlHint');
  hint.classList.remove('error');
  hint.textContent = form.kind === 'mcp' ? '使用 HTTPS 地址；复制配置后粘贴到支持远程 MCP 的 AI 客户端。' : '仅支持 HTTPS。自动登录时会请求该网站的访问权限。';
}

function setAuth(auth) {
  form.auth = auth;
  document.querySelectorAll('[data-auth]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.auth === auth)));
}

function setReveal(input, visible) {
  input.type = visible ? 'text' : 'password';
  const btn = document.querySelector(`[data-reveal="${input.id}"]`);
  if (btn) {
    btn.querySelector('use').setAttribute('href', visible ? '#i-eye-off' : '#i-eye');
    btn.setAttribute('aria-label', visible ? '隐藏' : '显示');
  }
}

function clearEditor() {
  $('entryForm').reset();
  $('password').value = '';
  setReveal($('password'), false);
  $('entryForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  disarmDelete();
  editing = null;
}

function edit(entry = null) {
  clearEditor();
  editing = entry?.id ?? null;
  $('editorTitle').textContent = entry ? '编辑' : '添加账户';
  $('saveBtn').querySelector('span').textContent = entry ? '保存修改' : '加密保存';
  const isMcp = entry?.platform === 'MCP';
  form = { kind: isMcp ? 'mcp' : 'site', platform: isMcp ? 'X' : (entry?.platform ?? 'X'), auth: entry?.authType ?? 'bearer' };
  $('accountName').value = entry?.name ?? '';
  $('username').value = entry?.username ?? '';
  $('password').value = entry?.password ?? '';
  $('loginUrl').value = entry?.url ?? platformOf(form.platform).url;
  $('notes').value = entry?.notes ?? '';
  renderPlatformChips();
  setKind(form.kind);
  setAuth(form.auth);
  $('deleteBtn').classList.toggle('hidden', !entry);
  show('editorView');
  $('entryForm').scrollTop = 0;
  $('accountName').focus();
}

function backToVault() {
  clearEditor();
  render();
  show('vaultView');
  $('search').focus();
}

function invalid(input, msg) {
  input.setAttribute('aria-invalid', 'true');
  input.focus();
  toast(msg, 'error');
  return false;
}

async function submitEntry(event) {
  event.preventDefault();
  const f = $('entryForm');
  f.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  const mcp = form.kind === 'mcp';
  const name = $('accountName').value.trim();
  const username = $('username').value.trim();
  const password = $('password').value;
  if (!name) return invalid($('accountName'), '请填写名称');
  if (!mcp && !username) return invalid($('username'), '请填写登录账号');
  if (!password) return invalid($('password'), mcp ? '请填写 API Key' : '请填写密码');
  let url;
  try { url = validUrl($('loginUrl').value.trim()); } catch (e) { return invalid($('loginUrl'), e.message); }

  const entry = {
    id: editing ?? crypto.randomUUID(),
    platform: mcp ? 'MCP' : form.platform,
    name, username, password, url,
    notes: $('notes').value.trim(),
    authType: mcp ? form.auth : undefined
  };
  const before = vault;
  const i = vault.findIndex(e => e.id === entry.id);
  vault = i < 0 ? [...vault, entry] : vault.map(e => e.id === entry.id ? entry : e);
  const btn = $('saveBtn');
  setBusy(btn, true);
  try {
    await save();
    toast(i < 0 ? '已加密保存' : '修改已保存');
    backToVault();
  } catch {
    vault = before;
    toast('保存失败，请重试', 'error');
  } finally {
    setBusy(btn, false);
  }
}

let deleteTimer;
function disarmDelete() {
  clearTimeout(deleteTimer);
  const b = $('deleteBtn');
  b.classList.remove('armed');
  b.querySelector('span').textContent = '删除';
}
async function onDelete() {
  const b = $('deleteBtn');
  if (!editing) return;
  if (!b.classList.contains('armed')) {
    b.classList.add('armed');
    b.querySelector('span').textContent = '再点一次确认';
    deleteTimer = setTimeout(disarmDelete, 3000);
    return;
  }
  const before = vault;
  vault = vault.filter(e => e.id !== editing);
  try {
    await save();
    toast('已删除');
    backToVault();
  } catch {
    vault = before;
    toast('删除失败，请重试', 'error');
  }
}

/* ================= 设置 ================= */
async function renderOrigins() {
  const ul = $('originList');
  ul.replaceChildren();
  let origins = [];
  try { origins = ((await chrome.permissions.getAll()).origins || []).filter(o => o.startsWith('https://')); } catch {}
  $('revokeAllBtn').classList.toggle('hidden', origins.length < 2);
  if (!origins.length) { ul.append(el('li', {}, el('span', { class: 'none', text: '暂无已授权网站' }))); return; }
  for (const o of origins.sort()) {
    const btn = el('button', { class: 'link danger', type: 'button' }, '撤销');
    btn.addEventListener('click', async () => {
      try { await chrome.permissions.remove({ origins: [o] }); toast('已撤销'); } catch { toast('撤销失败', 'error'); }
      renderOrigins();
    });
    ul.append(el('li', {}, el('span', { text: o.replace(/\/\*$/, '') }), btn));
  }
}

function openSettings() {
  $('changeForm').reset();
  $('changeMeter').dataset.level = 0;
  show('settingsView');
  renderOrigins();
}

async function changeMaster(event) {
  event.preventDefault();
  const cur = $('curMaster'), next = $('nextMaster'), confirmEl = $('nextConfirm');
  [cur, next, confirmEl].forEach(i => i.removeAttribute('aria-invalid'));
  if (strength(next.value).level < 2) return invalid(next, '新主密码至少 9 个字符');
  if (next.value !== confirmEl.value) return invalid(confirmEl, '两次输入的新主密码不一致');
  const btn = $('changeBtn');
  setBusy(btn, true);
  try {
    try { await openVault(cur.value); } catch { return invalid(cur, '当前主密码不正确'); }
    const newSalt = crypto.getRandomValues(new Uint8Array(16));
    const newKey = await derive(next.value, newSalt, KDF_ITERATIONS);
    const oldKey = key, oldSalt = salt;
    key = newKey; salt = newSalt;
    try { await save(); } catch (e) { key = oldKey; salt = oldSalt; throw e; }
    $('changeForm').reset();
    $('changeMeter').dataset.level = 0;
    toast('主密码已更新');
  } catch {
    toast('更新失败，请重试', 'error');
  } finally {
    setBusy(btn, false);
  }
}

/* ================= 事件 ================= */
document.querySelectorAll('[data-reveal]').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = $(btn.dataset.reveal);
    setReveal(input, input.type === 'password');
    input.focus();
  });
});
bindMeter($('newMaster'), $('setupMeter'), $('setupMeterText'));
bindMeter($('nextMaster'), $('changeMeter'));

const checkConfirm = () => {
  const a = $('newMaster').value, b = $('confirmMaster').value, help = $('confirmHelp');
  help.className = 'help';
  if (!b) { help.textContent = ''; return; }
  const ok = a === b;
  help.textContent = ok ? '两次输入一致' : '两次输入不一致';
  help.classList.add(ok ? 'ok' : 'error');
};
$('newMaster').addEventListener('input', checkConfirm);
$('confirmMaster').addEventListener('input', checkConfirm);

$('setupForm').addEventListener('submit', async event => {
  event.preventDefault();
  const pw = $('newMaster').value;
  if (strength(pw).level < 2) return invalid($('newMaster'), '主密码至少 9 个字符，且不要全是重复字符');
  if (pw !== $('confirmMaster').value) return invalid($('confirmMaster'), '两次输入的主密码不一致');
  const btn = event.submitter || $('setupForm').querySelector('button[type="submit"]');
  setBusy(btn, true);
  try {
    // 防止在另一个窗口里已经创建过时被覆盖
    if ((await chrome.storage.local.get('vault')).vault) { show('unlockView'); toast('已存在保险箱，请解锁', 'error'); return; }
    salt = crypto.getRandomValues(new Uint8Array(16));
    key = await derive(pw, salt, KDF_ITERATIONS);
    vault = [];
    await save();
    $('setupForm').reset();
    enterVault();
    toast('保险箱已创建');
  } catch {
    key = null; salt = null;
    toast('创建失败，请重试', 'error');
  } finally {
    setBusy(btn, false);
  }
});

$('unlockForm').addEventListener('submit', async event => {
  event.preventDefault();
  const input = $('master');
  const btn = $('unlockBtn');
  $('unlockError').textContent = '';
  input.removeAttribute('aria-invalid');
  if (!input.value) { input.focus(); return; }
  setBusy(btn, true, '正在解锁');
  try {
    const opened = await openVault(input.value);
    vault = opened.entries; key = opened.key; salt = opened.salt;
    if (opened.needsUpgrade) await save().catch(() => {});
    input.value = '';
    setReveal(input, false);
    enterVault();
  } catch {
    key = null;
    input.setAttribute('aria-invalid', 'true');
    $('unlockError').textContent = '主密码不正确，或保险箱数据已损坏';
    input.select();
  } finally {
    setBusy(btn, false, '解锁');
  }
});

$('lockBtn').addEventListener('click', () => lock('已锁定'));
$('settingsBtn').addEventListener('click', openSettings);
$('settingsBackBtn').addEventListener('click', () => { render(); show('vaultView'); });
$('revokeAllBtn').addEventListener('click', async () => {
  try {
    const origins = ((await chrome.permissions.getAll()).origins || []).filter(o => o.startsWith('https://'));
    if (origins.length) await chrome.permissions.remove({ origins });
    toast('已撤销全部网站授权');
  } catch { toast('撤销失败', 'error'); }
  renderOrigins();
});
$('changeForm').addEventListener('submit', changeMaster);

$('addBtn').addEventListener('click', () => edit());
$('backBtn').addEventListener('click', backToVault);
$('search').addEventListener('input', render);
$('search').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const items = visibleEntries();
  if (items.length !== 1) return;
  const first = $('list').querySelector('.pill');
  if (first) first.click();
});
document.querySelectorAll('.tabs [data-filter]').forEach(tab => {
  tab.addEventListener('click', () => {
    filter = tab.dataset.filter;
    document.querySelectorAll('.tabs [data-filter]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    render();
  });
});
document.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));
document.querySelectorAll('[data-auth]').forEach(b => b.addEventListener('click', () => setAuth(b.dataset.auth)));
$('genBtn').addEventListener('click', () => {
  $('password').value = generatePassword();
  setReveal($('password'), true);
  toast('已生成 20 位随机密码');
});
$('loginUrl').addEventListener('blur', () => {
  const v = $('loginUrl').value.trim();
  const hint = $('urlHint');
  try { if (v) validUrl(v); $('loginUrl').removeAttribute('aria-invalid'); resetUrlHint(); }
  catch (e) { $('loginUrl').setAttribute('aria-invalid', 'true'); hint.textContent = e.message; hint.classList.add('error'); }
});
$('entryForm').addEventListener('submit', submitEntry);
$('deleteBtn').addEventListener('click', onDelete);

document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (e.key === '/' && !typing && !$('vaultView').classList.contains('hidden')) {
    e.preventDefault();
    $('search').focus();
  } else if (e.key === 'Escape') {
    if (!$('editorView').classList.contains('hidden')) { e.preventDefault(); backToVault(); }
    else if (!$('settingsView').classList.contains('hidden')) { e.preventDefault(); render(); show('vaultView'); }
    else if (document.activeElement === $('search') && $('search').value) { e.preventDefault(); $('search').value = ''; render(); }
  }
});

/* ================= 启动 ================= */
chrome.storage.local.get('vault').then(({ vault: stored }) => {
  show(stored ? 'unlockView' : 'setupView');
  (stored ? $('master') : $('newMaster')).focus();
});
