'use strict';
/* global hashwasm, t, applyI18n, setLangPref, langPref, systemLang, LANGS, currentLang */

/* ================= 常量 ================= */
const $ = id => document.getElementById(id);
const enc = new TextEncoder();
const dec = new TextDecoder();

const AUTOLOCK_OPTIONS = [1, 5, 15, 30];

const PLATFORMS = [
  { id: 'X', mono: 'X', color: 'var(--ink)', url: 'https://x.com/i/flow/login' },
  { id: 'Instagram', mono: 'Ig', color: '#c13584', url: 'https://www.instagram.com/accounts/login/' },
  { id: 'Facebook', mono: 'f', color: '#1877f2', url: 'https://www.facebook.com/login/' },
  { id: 'TikTok', mono: 'Tk', color: 'var(--ink)', url: 'https://www.tiktok.com/login' },
  { id: 'YouTube / Google', label: 'YouTube', mono: 'G', color: '#e8453c', url: 'https://accounts.google.com/' },
  { id: 'LinkedIn', mono: 'in', color: '#0a66c2', url: 'https://www.linkedin.com/login' },
  { id: 'Reddit', mono: 'R', color: '#ff4500', url: 'https://www.reddit.com/login/' },
  { id: '微博', labelKey: 'pWeibo', mono: '微', color: '#e6162d', url: 'https://passport.weibo.cn/signin/login' },
  { id: '小红书', labelKey: 'pRed', mono: '红', color: '#ff2442', url: 'https://www.xiaohongshu.com/' },
  { id: '其他', labelKey: 'platformOther', mono: '', color: 'var(--ink-2)', url: '' }
];
const MCP = { id: 'MCP', mono: 'M', color: '#7462dc', url: '' };
const platformOf = id => id === 'MCP' ? MCP : (PLATFORMS.find(p => p.id === id) || PLATFORMS[PLATFORMS.length - 1]);
const platformLabel = p => p.labelKey ? t(p.labelKey) : (p.label || p.id);
const isDefaultUrl = url => !url || PLATFORMS.some(p => p.url && p.url === url);

/* ================= 偏好（不含敏感数据，存 localStorage） ================= */
const prefs = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
};
const autoLockMinutes = () => {
  const n = Number(prefs.get('mv.autolock', 5));
  return AUTOLOCK_OPTIONS.includes(n) ? n : 5;
};
const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

/* ================= 状态 ================= */
let vault = [];
let key = null;
let salt = null;
let editing = null;
let filter = 'all';
let form = { kind: 'site', platform: 'X', auth: 'bearer' };
let saving = Promise.resolve();
let idleTimer = null;
let currentView = null;
let choiceKind = null;

/* ================= 工具 ================= */
const b64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const svgIcon = (name, cls) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  svg.setAttribute('aria-hidden', 'true');
  if (cls) svg.setAttribute('class', cls);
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
  const tEl = $('toast');
  tEl.classList.toggle('error', type === 'error');
  tEl.querySelector('use').setAttribute('href', type === 'error' ? '#i-alert' : '#i-check');
  tEl.querySelector('span').textContent = text;
  tEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => tEl.classList.remove('show'), type === 'error' ? 3200 : 2200);
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  btn.classList.toggle('loading', busy);
  if (label) btn.querySelector('span').textContent = label;
}

// 以 key 记住动态文案，切换语言时可重新翻译
function setMsg(node, keyName, params) {
  if (!keyName) { delete node.dataset.msg; node.textContent = ''; return; }
  node.dataset.msg = keyName;
  node.dataset.msgParams = params ? JSON.stringify(params) : '';
  node.textContent = t(keyName, params);
}
function refreshMsgs() {
  document.querySelectorAll('[data-msg]').forEach(n => {
    n.textContent = t(n.dataset.msg, n.dataset.msgParams ? JSON.parse(n.dataset.msgParams) : undefined);
  });
}

function strength(pw) {
  if (!pw) return { level: 0, key: 'meterHint' };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
  if (pw.length < 9) return { level: 1, key: 'meterShort', params: { n: 9 - pw.length } };
  if (new Set(pw).size < 4) return { level: 1, key: 'meterRepeat' };
  let level = 2;
  if (pw.length >= 12 && classes >= 2) level = 3;
  if ((pw.length >= 16 && classes >= 2) || (pw.length >= 12 && classes >= 3)) level = 4;
  return { level, key: `meter${level}` };
}
function bindMeter(input, meter, text) {
  const update = () => {
    const s = strength(input.value);
    meter.dataset.level = s.level;
    setMsg(text, s.key, s.params);
  };
  input.addEventListener('input', update);
  return update;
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

/* ================= 加密存储 =================
 * v3（当前）：Argon2id 派生 256 位密钥 → AES-256-GCM；KDF 参数作为 AAD 参与认证，篡改即解密失败
 * v2（1.3.x）：PBKDF2-SHA-256 60 万次 + AES-256-GCM（含 AAD）
 * v1（1.2.0）：PBKDF2-SHA-256 60 万次 + AES-256-GCM（无 AAD）
 * v1/v2 在成功解锁后自动迁移到 v3，并回读校验，失败则回滚。 */
const ARGON2_DEFAULT = Object.freeze({ name: 'argon2id', m: 65536, t: 3, p: 4 }); // 64 MiB、3 轮、4 通道
const ARGON2_BOUNDS = { m: [19456, 262144], t: [1, 10], p: [1, 8] }; // 上限 256 MiB，防止恶意文件耗尽内存
const PBKDF2_ITERATIONS = 600000;
const PBKDF2_BOUNDS = [100000, 10000000];
let keyInfo = null; // 当前内存中的密钥对应的格式：{ version: 3, kdf } 或 { version: 2, iterations }
let knownIv = null; // 本窗口最后读到或写入的数据版本（IV），用来发现其他窗口的修改

async function deriveArgon2(password, saltBytes, kdf) {
  const raw = await hashwasm.argon2id({
    password: enc.encode(password), salt: saltBytes,
    iterations: kdf.t, memorySize: kdf.m, parallelism: kdf.p,
    hashLength: 32, outputType: 'binary'
  });
  try {
    return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  } finally {
    raw.fill(0);
  }
}
async function derivePbkdf2(password, saltBytes, iterations) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}
const argonKdf = k => ({ name: 'argon2id', m: k.m, t: k.t, p: k.p });
const aadV3 = kdf => enc.encode(JSON.stringify({ v: 3, kdf: argonKdf(kdf) }));
const aadV2 = iterations => enc.encode(JSON.stringify({ v: 2, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations } }));
const inRange = (n, [lo, hi]) => Number.isInteger(n) && n >= lo && n <= hi;

// 新建主密钥（创建保险箱、改主密码、迁移时使用）
async function newMasterKey(password) {
  const s = crypto.getRandomValues(new Uint8Array(16));
  return { key: await deriveArgon2(password, s, ARGON2_DEFAULT), salt: s, keyInfo: { version: 3, kdf: argonKdf(ARGON2_DEFAULT) } };
}

async function writeVault() {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const v3 = keyInfo.version === 3;
  const aad = v3 ? aadV3(keyInfo.kdf) : aadV2(keyInfo.iterations);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, enc.encode(JSON.stringify({ entries: vault })));
  // 写入前确认存储仍是本窗口最后看到的版本；否则说明其他窗口已修改，放弃写入并锁定，避免覆盖对方的数据
  const { vault: current } = await chrome.storage.local.get('vault');
  if ((current?.iv ?? null) !== knownIv) {
    setTimeout(() => lock('changedElsewhere'), 0);
    throw Object.assign(Error('conflict'), { conflict: true });
  }
  const previousIv = knownIv;
  knownIv = b64(iv); // 必须在 set 前设置，以识别本窗口触发的 onChanged
  try {
    await chrome.storage.local.set({
      vault: {
        version: v3 ? 3 : 2,
        kdf: v3 ? argonKdf(keyInfo.kdf) : { name: 'PBKDF2', hash: 'SHA-256', iterations: keyInfo.iterations },
        salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data))
      }
    });
  } catch (error) {
    knownIv = previousIv;
    throw error;
  }
}
const save = () => (saving = saving.catch(() => {}).then(writeVault));

// 校验并解密一个保险箱数据块（本机存储或导入的 Keystore 共用），兼容 v1 / v2 / v3
async function decryptBlob(stored, password) {
  if (!stored || typeof stored !== 'object') throw Error('format');
  for (const f of ['salt', 'iv', 'data']) if (typeof stored[f] !== 'string') throw Error('format');
  const saltBytes = unb64(stored.salt);
  const ivBytes = unb64(stored.iv);
  if (saltBytes.length < 16 || saltBytes.length > 64 || ivBytes.length !== 12) throw Error('format');
  let derived, info, aad;
  if (stored.version === 3) {
    const k = stored.kdf || {};
    if (k.name !== 'argon2id' || !inRange(k.m, ARGON2_BOUNDS.m) || !inRange(k.t, ARGON2_BOUNDS.t) || !inRange(k.p, ARGON2_BOUNDS.p)) throw Error('kdf');
    info = { version: 3, kdf: argonKdf(k) };
    aad = aadV3(k);
    derived = await deriveArgon2(password, saltBytes, k);
  } else if (stored.version === 2) {
    const k = stored.kdf || {};
    if (k.name !== 'PBKDF2' || k.hash !== 'SHA-256' || !inRange(k.iterations, PBKDF2_BOUNDS)) throw Error('kdf');
    info = { version: 2, iterations: k.iterations };
    aad = aadV2(k.iterations);
    derived = await derivePbkdf2(password, saltBytes, k.iterations);
  } else if (stored.version === 1 || stored.version === undefined) {
    info = { version: 2, iterations: PBKDF2_ITERATIONS }; // v1 用同一把密钥，回写时补上 AAD
    derived = await derivePbkdf2(password, saltBytes, PBKDF2_ITERATIONS);
  } else {
    throw Error('version');
  }
  const params = { name: 'AES-GCM', iv: ivBytes };
  if (aad) params.additionalData = aad;
  const plain = await crypto.subtle.decrypt(params, derived, unb64(stored.data));
  const parsed = JSON.parse(dec.decode(plain));
  if (!parsed || !Array.isArray(parsed.entries)) throw Error('format');
  const weaker = info.version !== 3 || info.kdf.m * info.kdf.t < ARGON2_DEFAULT.m * ARGON2_DEFAULT.t;
  return { entries: parsed.entries, key: derived, salt: saltBytes, keyInfo: info, needsUpgrade: weaker, iv: stored.iv };
}

async function openVault(password) {
  const { vault: stored } = await chrome.storage.local.get('vault');
  if (!stored) throw Error('missing');
  return decryptBlob(stored, password);
}

// 迁移到 Argon2id：写入新格式 → 用主密码完整回读校验 → 失败则恢复原数据
async function upgradeVault(password) {
  const { vault: original } = await chrome.storage.local.get('vault');
  const prev = { key, salt, keyInfo };
  try {
    ({ key, salt, keyInfo } = await newMasterKey(password));
    await save();
    const check = await openVault(password);
    if (check.keyInfo.version !== 3 || JSON.stringify(check.entries) !== JSON.stringify(vault)) throw Error('verify');
    return true;
  } catch (error) {
    ({ key, salt, keyInfo } = prev);
    if (error?.conflict) return false; // 其他窗口已写入新数据，不能用旧数据覆盖
    const { vault: current } = await chrome.storage.local.get('vault');
    if ((current?.iv ?? null) !== knownIv) {
      setTimeout(() => lock('changedElsewhere'), 0);
      return false; // 回读时若其他窗口已写入，不可用旧数据回滚
    }
    const attemptedIv = knownIv;
    knownIv = original?.iv ?? null;
    try { await chrome.storage.local.set({ vault: original }); }
    catch (restoreError) { knownIv = attemptedIv; throw restoreError; }
    return false;
  }
}

/* ================= 视图与导航 ================= */
const VIEWS = ['setupView', 'unlockView', 'vaultView', 'editorView', 'settingsView', 'changeView', 'sitesView', 'choiceView', 'exportView', 'importView'];

function updateStatus() {
  const open = !!key;
  $('status').dataset.state = open ? 'open' : 'locked';
  $('statusText').textContent = t(open ? 'statusOpen' : (currentView === 'setupView' ? 'statusNew' : 'statusLocked'));
}

function show(name) {
  currentView = name;
  VIEWS.forEach(id => $(id).classList.toggle('hidden', id !== name));
  document.body.dataset.view = name;
  const open = !!key;
  const inSettings = ['settingsView', 'changeView', 'sitesView', 'choiceView', 'exportView', 'importView'].includes(name);
  $('lockBtn').classList.toggle('hidden', !open);
  $('settingsBtn').classList.toggle('hidden', !open || inSettings);
  $('topDivider').classList.toggle('hidden', !open);
  updateStatus();
}

function goBack() {
  const parent = $(currentView)?.dataset.parent;
  if (!parent) return false;
  if (currentView === 'editorView') backToVault();
  else if (parent === 'settingsView') openSettings();
  else { render(); show('vaultView'); }
  return true;
}

function lock(noteKey, params) {
  key = null; salt = null; keyInfo = null; knownIv = null; vault = []; editing = null;
  importFile = null; $('exportPw').value = ''; $('importPw').value = '';
  clearEditor();
  $('changeForm').reset();
  $('search').value = '';
  $('list').replaceChildren();
  clearTimeout(idleTimer);
  show('unlockView');
  $('master').focus();
  if (noteKey) toast(t(noteKey, params));
}
function touch() {
  if (!key) return;
  clearTimeout(idleTimer);
  const n = autoLockMinutes();
  idleTimer = setTimeout(() => lock('idleLocked', { n }), n * 60 * 1000);
}
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, touch, true));

// 同一保险箱可能同时在 popup 和标签页中打开：其他窗口写入后立即锁定本窗口，避免互相覆盖
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.vault || !key) return;
  if (changes.vault.newValue?.iv === knownIv) return;
  lock('changedElsewhere');
});

function enterVault() {
  render();
  touch();
  if (pendingRoute === 'import') { pendingRoute = null; openImport(); return; }
  show('vaultView');
  $('search').focus();
}

/* ================= 列表 ================= */
function highlight(text, q) {
  const frag = document.createDocumentFragment();
  const i = q ? text.toLocaleLowerCase().indexOf(q) : -1;
  if (i < 0) { frag.append(text); return frag; }
  frag.append(text.slice(0, i), el('mark', { text: text.slice(i, i + q.length) }), text.slice(i + q.length));
  return frag;
}

function avatarFor(entry) {
  const p = platformOf(entry.platform);
  const a = el('span', { class: 'avatar', 'aria-hidden': 'true', text: p.mono || (entry.name || '?').trim().slice(0, 1).toUpperCase() });
  a.style.setProperty('--c', p.color);
  return a;
}

function visibleEntries() {
  const q = $('search').value.trim().toLocaleLowerCase();
  return vault.filter(e => {
    if (filter === 'mcp' && e.platform !== 'MCP') return false;
    if (filter === 'site' && e.platform === 'MCP') return false;
    return !q || `${e.platform} ${platformLabel(platformOf(e.platform))} ${e.name} ${e.username || ''} ${e.notes || ''} ${hostOf(e.url)}`.toLocaleLowerCase().includes(q);
  });
}

function render() {
  const q = $('search').value.trim().toLocaleLowerCase();
  const mcpCount = vault.filter(e => e.platform === 'MCP').length;
  $('cAll').textContent = vault.length;
  $('cSite').textContent = vault.length - mcpCount;
  $('cMcp').textContent = mcpCount;

  const list = $('list');
  const openIds = new Set([...list.querySelectorAll('.item.open')].map(n => n.dataset.id));
  list.replaceChildren();
  const entries = visibleEntries();

  if (!entries.length) {
    const empty = !vault.length;
    list.append(el('div', { class: 'empty' },
      el('div', { class: 'gate-mark' }, svgIcon(empty ? 'shield' : 'search')),
      el('strong', { text: t(empty ? 'emptyTitle' : 'noMatch') }),
      el('p', { text: t(empty ? 'emptySub' : 'noMatchSub') }),
      empty ? el('button', { class: 'btn primary', type: 'button', onclick: () => edit() }, svgIcon('plus'), el('span', { text: t('addAccount') })) : null
    ));
    return;
  }
  const group = el('div', { class: 'group-list' });
  for (const entry of entries) group.append(renderItem(entry, q, openIds.has(entry.id)));
  list.append(group);
}

function renderItem(entry, q, open) {
  const isMcp = entry.platform === 'MCP';
  const p = platformOf(entry.platform);
  const sub = isMcp ? (entry.username ? `${entry.username} · ${hostOf(entry.url)}` : hostOf(entry.url)) : entry.username;
  const item = el('div', { class: open ? 'item open' : 'item' });
  item.dataset.id = entry.id;
  const detailsId = `d-${entry.id}`;
  const meta = el('button', { class: 'meta', type: 'button', 'aria-expanded': String(!!open), 'aria-controls': detailsId, title: t('showDetails') },
    el('strong', {}, highlight(entry.name, q)),
    el('small', {}, highlight(`${isMcp ? 'MCP' : platformLabel(p)} · ${sub}`, q))
  );
  meta.addEventListener('click', () => meta.setAttribute('aria-expanded', String(item.classList.toggle('open'))));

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
      iconBtn('link', t('copyUrl'), () => copy(entry.url, 'lblUrl')),
      iconBtn('key', t('copyKey'), () => copy(entry.password, 'lblKey')),
      el('button', { class: 'pill', type: 'button', title: t('copyConfigTitle'), onclick: () => copyConfig(entry) }, t('copyConfig'))
    );
  } else {
    const loginBtn = el('button', { class: 'pill', type: 'button', title: t('signInTitle', { host: hostOf(entry.url) }) }, t('signIn'));
    loginBtn.addEventListener('click', () => login(entry, loginBtn));
    actions.append(
      iconBtn('user', t('copyUser'), () => copy(entry.username, 'lblLogin')),
      iconBtn('key', t('copyPass'), () => copy(entry.password, 'lblPassword')),
      loginBtn
    );
  }

  const dl = el('dl');
  const add = (k, v, mono) => { if (v) dl.append(el('dt', { text: t(k) }), el('dd', { text: v, class: mono ? 'mono' : null })); };
  add(isMcp ? 'dAddress' : 'dLoginPage', entry.url, true);
  if (isMcp) add('dAuth', entry.authType === 'x-api-key' ? t('authXKeyHeader') : 'Authorization: Bearer');
  add('dNotes', entry.notes);
  const details = el('div', { class: 'details', id: detailsId }, dl,
    el('button', { class: 'link', type: 'button', style: 'margin-top:8px', onclick: () => edit(entry) }, t('editThis')));

  item.append(el('div', { class: 'row' }, avatarFor(entry), meta, actions), details);
  return item;
}

/* ================= 操作 ================= */
async function copy(value, labelKey) {
  try {
    await navigator.clipboard.writeText(value || '');
    toast(t('copied', { label: t(labelKey) }));
    return true;
  } catch {
    toast(t('copyFailed'), 'error');
    return false;
  }
}

function copyConfig(entry) {
  const name = entry.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'media-mcp';
  const headers = entry.authType === 'x-api-key' ? { 'X-API-Key': entry.password } : { Authorization: `Bearer ${entry.password}` };
  return copy(JSON.stringify({ mcpServers: { [name]: { url: entry.url, headers } } }, null, 2), 'lblConfig');
}

function validUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw Error(t('urlInvalid')); }
  if (url.protocol !== 'https:') throw Error(t('urlHttps'));
  if (url.username || url.password) throw Error(t('urlCreds'));
  return url.href;
}

const BG_ERRORS = { E_BAD_ENTRY: 'badEntry', E_NOT_GRANTED: 'notGranted' };
async function login(entry, btn) {
  let url, origin;
  try { url = validUrl(entry.url); origin = new URL(url).origin; } catch (e) { toast(e.message, 'error'); return; }
  // permissions.request 必须是点击后的第一个异步调用
  let granted = false;
  try { granted = await chrome.permissions.request({ origins: [`${origin}/*`] }); } catch { granted = false; }
  if (!granted) { toast(t('notGranted'), 'error'); return; }
  btn.disabled = true;
  btn.textContent = t('opening');
  try {
    const result = await chrome.runtime.sendMessage({ type: 'LOGIN', entry: { url, username: entry.username, password: entry.password } });
    if (!result?.ok) throw Error(t(BG_ERRORS[result?.error] || 'openFailed'));
    toast(t('loginOpened', { host: new URL(url).host }));
  } catch (error) {
    toast(error.message || t('loginFailed'), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = t('signIn');
  }
}

/* ================= 编辑器（二级） ================= */
function renderPlatformChips() {
  const wrap = $('platforms');
  wrap.replaceChildren();
  for (const p of PLATFORMS) {
    const label = platformLabel(p);
    const plain = p.mono === label;
    const dot = el('span', { class: 'dot', text: p.mono || '·' });
    dot.style.setProperty('--c', p.color);
    const chip = el('button', { class: plain ? 'chip plain' : 'chip', type: 'button', role: 'radio', 'aria-checked': String(form.platform === p.id), 'data-platform': p.id }, plain ? null : dot, label);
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

function applyKindLabels() {
  const mcp = form.kind === 'mcp';
  $('usernameLabel').textContent = t(mcp ? 'usernameMcp' : 'username');
  $('passwordLabel').textContent = t(mcp ? 'apiKey' : 'password');
  $('urlLabel').textContent = t(mcp ? 'mcpUrl' : 'loginUrl');
  $('username').placeholder = t(mcp ? 'usernamePhMcp' : 'usernamePh');
  $('password').placeholder = t(mcp ? 'apiKeyPh' : 'passwordPh');
  $('loginUrl').placeholder = mcp ? 'https://example.com/mcp' : 'https://example.com/login';
  $('accountName').placeholder = t(mcp ? 'namePhMcp' : 'namePhSite');
  $('editorTitle').textContent = t(editing ? 'editorEdit' : 'editorAdd');
  $('saveBtn').querySelector('span').textContent = t(editing ? 'saveEdit' : 'saveNew');
  if (!$('urlHint').classList.contains('error')) resetUrlHint();
}

function setKind(kind) {
  form.kind = kind;
  const mcp = kind === 'mcp';
  document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.kind === kind)));
  $('platformField').classList.toggle('hidden', mcp);
  $('authField').classList.toggle('hidden', !mcp);
  $('genBtn').classList.toggle('hidden', mcp);
  $('password').closest('.input-wrap').classList.toggle('two', !mcp);
  const url = $('loginUrl').value.trim();
  if (mcp && isDefaultUrl(url)) $('loginUrl').value = '';
  if (!mcp && !url) $('loginUrl').value = platformOf(form.platform).url;
  resetUrlHint();
  applyKindLabels();
}

function resetUrlHint() {
  const hint = $('urlHint');
  hint.classList.remove('error');
  setMsg(hint, form.kind === 'mcp' ? 'urlHintMcp' : 'urlHintSite');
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
    btn.dataset.i18nAria = visible ? 'hide' : 'show';
    btn.setAttribute('aria-label', t(btn.dataset.i18nAria));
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

function invalid(input, msgKey) {
  input.setAttribute('aria-invalid', 'true');
  input.focus();
  toast(msgKey.startsWith('!') ? msgKey.slice(1) : t(msgKey), 'error');
  return false;
}

async function submitEntry(event) {
  event.preventDefault();
  $('entryForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  const mcp = form.kind === 'mcp';
  const name = $('accountName').value.trim();
  const username = $('username').value.trim();
  const password = $('password').value;
  if (!name) return invalid($('accountName'), 'errName');
  if (!mcp && !username) return invalid($('username'), 'errUser');
  if (!password) return invalid($('password'), mcp ? 'errKey' : 'errPass');
  let url;
  try { url = validUrl($('loginUrl').value.trim()); } catch (e) { return invalid($('loginUrl'), '!' + e.message); }

  const entry = {
    id: editing ?? crypto.randomUUID(),
    platform: mcp ? 'MCP' : form.platform,
    name, username, password, url,
    notes: $('notes').value.trim(),
    authType: mcp ? form.auth : undefined
  };
  const before = vault;
  const isNew = !vault.some(e => e.id === entry.id);
  vault = isNew ? [...vault, entry] : vault.map(e => e.id === entry.id ? entry : e);
  const btn = $('saveBtn');
  setBusy(btn, true);
  try {
    await save();
    toast(t(isNew ? 'saved' : 'updated'));
    backToVault();
  } catch {
    vault = before;
    toast(t('saveFailed'), 'error');
  } finally {
    setBusy(btn, false);
  }
}

let deleteTimer;
function disarmDelete() {
  clearTimeout(deleteTimer);
  const b = $('deleteBtn');
  b.classList.remove('armed');
  b.querySelector('span').dataset.i18n = 'delete';
  b.querySelector('span').textContent = t('delete');
}
async function onDelete() {
  const b = $('deleteBtn');
  if (!editing) return;
  if (!b.classList.contains('armed')) {
    b.classList.add('armed');
    b.querySelector('span').dataset.i18n = 'deleteConfirm';
    b.querySelector('span').textContent = t('deleteConfirm');
    deleteTimer = setTimeout(disarmDelete, 3000);
    return;
  }
  const before = vault;
  vault = vault.filter(e => e.id !== editing);
  try {
    await save();
    toast(t('deleted'));
    backToVault();
  } catch {
    vault = before;
    toast(t('deleteFailed'), 'error');
  }
}

/* ================= 设置（二级菜单） ================= */
async function grantedOrigins() {
  try { return ((await chrome.permissions.getAll()).origins || []).filter(o => o.startsWith('https://')).sort(); }
  catch { return []; }
}

async function refreshSettingValues() {
  const pref = langPref();
  $('langVal').textContent = pref === 'auto' ? t('followSystem') : LANGS.find(l => l.id === pref).native;
  $('themeVal').textContent = t(currentTheme() === 'dark' ? 'themeDark' : 'themeLight');
  $('autoLockVal').textContent = t('minutes', { n: autoLockMinutes() });
  $('versionVal').textContent = chrome.runtime.getManifest?.().version ?? '';
  $('encVal').textContent = keyInfo?.version === 3 ? 'Argon2id · AES-256' : 'PBKDF2 · AES-256';
  const n = (await grantedOrigins()).length;
  $('sitesVal').textContent = n ? t('sitesCount', { n }) : '';
}

function openSettings() {
  show('settingsView');
  refreshSettingValues();
}

/* ================= 三级：更改主密码 ================= */
let updateChangeMeter;
function openChange() {
  $('changeForm').reset();
  ['curMaster', 'nextMaster'].forEach(id => setReveal($(id), false));
  $('changeForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  updateChangeMeter();
  show('changeView');
  $('curMaster').focus();
}

async function changeMaster(event) {
  event.preventDefault();
  const cur = $('curMaster'), next = $('nextMaster'), confirmEl = $('nextConfirm');
  [cur, next, confirmEl].forEach(i => i.removeAttribute('aria-invalid'));
  if (strength(next.value).level < 2) return invalid(next, 'errNewWeak');
  if (next.value !== confirmEl.value) return invalid(confirmEl, 'errNewMismatch');
  const btn = $('changeBtn');
  setBusy(btn, true);
  try {
    try { await openVault(cur.value); } catch { return invalid(cur, 'errCurWrong'); }
    const prev = { key, salt, keyInfo };
    ({ key, salt, keyInfo } = await newMasterKey(next.value));
    try { await save(); } catch (e) { ({ key, salt, keyInfo } = prev); throw e; }
    toast(t('masterUpdated'));
    openSettings();
  } catch {
    toast(t('updateFailed'), 'error');
  } finally {
    setBusy(btn, false);
  }
}

/* ================= 三级：已授权网站 ================= */
async function renderOrigins() {
  const ul = $('originList');
  const origins = await grantedOrigins();
  ul.replaceChildren();
  $('revokeAllBtn').classList.toggle('hidden', origins.length < 2);
  if (!origins.length) { ul.append(el('li', {}, el('span', { class: 'none', text: t('noSites') }))); return; }
  for (const o of origins) {
    const btn = el('button', { class: 'link danger', type: 'button' }, t('revoke'));
    btn.addEventListener('click', async () => {
      try { await chrome.permissions.remove({ origins: [o] }); toast(t('revoked')); } catch { toast(t('revokeFailed'), 'error'); }
      renderOrigins();
    });
    ul.append(el('li', {}, el('span', { text: o.replace(/\/\*$/, '') }), btn));
  }
}
function openSites() {
  show('sitesView');
  renderOrigins();
}

/* ================= 三级：单选页（语言 / 外观 / 自动锁定） ================= */
function choiceConfig(kind) {
  if (kind === 'language') {
    const sys = LANGS.find(l => l.id === systemLang());
    return {
      title: 'language', hint: 'languageHint', current: langPref(),
      options: [{ value: 'auto', label: t('followSystem'), desc: sys?.native }, ...LANGS.map(l => ({ value: l.id, label: l.native }))],
      apply: v => applyLanguage(v)
    };
  }
  if (kind === 'theme') {
    return {
      title: 'theme', hint: 'themeHint', current: currentTheme(),
      options: [
        { value: 'light', label: t('themeLight'), desc: t('themeLightDesc'), swatch: 'light' },
        { value: 'dark', label: t('themeDark'), desc: t('themeDarkDesc'), swatch: 'dark' }
      ],
      apply: v => applyTheme(v, true)
    };
  }
  return {
    title: 'autoLock', hint: 'autoLockHint', current: String(autoLockMinutes()),
    options: AUTOLOCK_OPTIONS.map(n => ({ value: String(n), label: t('minutes', { n }) })),
    apply: v => { prefs.set('mv.autolock', v); touch(); }
  };
}

function renderChoice() {
  const cfg = choiceConfig(choiceKind);
  $('choiceTitle').textContent = t(cfg.title);
  $('choiceHint').textContent = t(cfg.hint);
  const list = $('choiceList');
  list.replaceChildren();
  for (const opt of cfg.options) {
    const label = el('span', { class: 'set-label' }, opt.label, opt.desc ? el('small', { text: opt.desc }) : null);
    const row = el('button', { class: 'set-row', type: 'button', role: 'radio', 'aria-checked': String(opt.value === cfg.current) },
      opt.swatch ? el('span', { class: `swatch ${opt.swatch}` }) : null, label, svgIcon('check', 'tick'));
    row.addEventListener('click', () => { cfg.apply(opt.value); renderChoice(); });
    list.append(row);
  }
}
function openChoice(kind) {
  choiceKind = kind;
  renderChoice();
  show('choiceView');
}

/* ================= 三级：Keystore 导出 / 导入 =================
 * 文件格式（JSON）：
 *   { format: "media-popup-keystore", formatVersion: 1, app, appVersion, exportedAt, vaultId, vault: { version, kdf, salt, iv, data } }
 * vault 与本机存储格式相同，仍由导出时的主密码加密；文件中不含任何明文账户信息。 */
const KS_FORMAT = 'media-popup-keystore';
const KS_FORMAT_VERSION = 1;
const KS_MAX_BYTES = 10 * 1024 * 1024;
const KS_MAX_ENTRIES = 5000;
const IS_TAB = new URLSearchParams(location.search).get('mode') === 'tab';
let pendingRoute = IS_TAB && location.hash === '#import' ? 'import' : null;
let importFile = null; // { blob, meta }
let importMode = 'merge';

async function vaultIdOf(saltB64) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', unb64(saltB64)));
  return [...digest.slice(0, 3)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const pad2 = n => String(n).padStart(2, '0');
function keystoreFileName(date, vaultId) {
  const d = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  const t = `${pad2(date.getHours())}${pad2(date.getMinutes())}`;
  return `MediaPOPUP-keystore_${d}_${t}_${vaultId}.json`;
}
function kdfLabel(blob) {
  return blob?.version === 3 ? 'Argon2id · AES-256' : 'PBKDF2 · AES-256';
}

async function openExport() {
  $('exportForm').reset();
  setReveal($('exportPw'), false);
  $('exportPw').removeAttribute('aria-invalid');
  show('exportView');
  await saving.catch(() => {});
  const { vault: stored } = await chrome.storage.local.get('vault');
  if (stored) {
    const id = await vaultIdOf(stored.salt);
    $('exportName').textContent = keystoreFileName(new Date(), id);
    $('exportVaultId').textContent = id;
    $('exportKdf').textContent = kdfLabel(stored);
  }
  $('exportPw').focus();
}

async function doExport(event) {
  event.preventDefault();
  const pw = $('exportPw');
  pw.removeAttribute('aria-invalid');
  if (!pw.value) return invalid(pw, 'errPass');
  const btn = $('exportBtn');
  setBusy(btn, true);
  try {
    await saving.catch(() => {});
    let verified;
    try { verified = await openVault(pw.value); } catch { return invalid(pw, 'errCurWrong'); }
    const { vault: stored } = await chrome.storage.local.get('vault');
    if (stored?.iv !== verified.iv) throw Error('vault-changed');
    const now = new Date();
    const vaultId = await vaultIdOf(stored.salt);
    const payload = {
      format: KS_FORMAT,
      formatVersion: KS_FORMAT_VERSION,
      app: 'Media POPUP',
      appVersion: chrome.runtime.getManifest?.().version ?? '',
      exportedAt: now.toISOString(),
      vaultId,
      vault: { version: stored.version, kdf: stored.kdf, salt: stored.salt, iv: stored.iv, data: stored.data }
    };
    const name = keystoreFileName(now, vaultId);
    // 用 data: URL 而非 blob: URL，弹窗在“另存为”对话框出现时关闭也不会让下载失效
    const a = el('a', { href: 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2)), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    pw.value = '';
    toast(t('exported', { file: name }));
  } catch {
    toast(t('exportFailed'), 'error');
  } finally {
    setBusy(btn, false);
  }
}

function resetImport() {
  importFile = null;
  $('importForm').reset();
  $('ksFile').value = '';
  setReveal($('importPw'), false);
  $('importForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  setMsg($('fileName'), 'noFile');
  setMsg($('fileInfo'), null);
  $('fileInfo').classList.remove('error');
  setImportMode('merge');
  disarmImport();
}

function openImport() {
  resetImport();
  $('importTabNote').classList.toggle('hidden', IS_TAB);
  $('importForm').classList.toggle('hidden', !IS_TAB);
  show('importView');
}

function openImportTab() {
  chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?mode=tab#import') });
  window.close();
}

function setImportMode(mode) {
  importMode = mode;
  document.querySelectorAll('[data-import-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.importMode === mode)));
  setMsg($('importModeHelp'), mode === 'replace' ? 'replaceHelp' : 'mergeHelp');
  disarmImport();
}

function fileError(key) {
  importFile = null;
  setMsg($('fileInfo'), key);
  $('fileInfo').classList.add('error');
}

// 读取并校验 Keystore 文件的外层结构（尚未解密）
async function onFileChosen() {
  const file = $('ksFile').files[0];
  $('fileInfo').classList.remove('error');
  if (!file) { resetImport(); return; }
  $('fileName').textContent = file.name;
  delete $('fileName').dataset.msg;
  if (file.size > KS_MAX_BYTES) return fileError('errTooLarge');
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { return fileError('errBadFile'); }
  const v = obj?.vault;
  if (obj?.format !== KS_FORMAT || obj.formatVersion !== KS_FORMAT_VERSION || !v || typeof v !== 'object' ||
      ![1, 2, 3].includes(v.version) || !['salt', 'iv', 'data'].every(f => typeof v[f] === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(v[f]))) {
    return fileError('errBadFile');
  }
  const when = new Date(obj.exportedAt);
  const date = isNaN(when) ? '?' : when.toLocaleString(currentLang, { dateStyle: 'medium', timeStyle: 'short' });
  const app = `Media POPUP ${typeof obj.appVersion === 'string' ? obj.appVersion.slice(0, 20) : ''}`.trim();
  importFile = { blob: { version: v.version, kdf: v.kdf, salt: v.salt, iv: v.iv, data: v.data } };
  setMsg($('fileInfo'), 'fileInfo', { date, app, kdf: kdfLabel(v) });
  $('importPw').focus();
}

// 清洗导入的条目：只保留已知字段，限制长度，丢弃不合格条目
const KNOWN_PLATFORMS = new Set([...PLATFORMS.map(p => p.id), 'MCP']);
function sanitizeEntries(list) {
  const out = [];
  let invalidCount = 0;
  for (const e of list.slice(0, KS_MAX_ENTRIES)) {
    const str = (v, max) => (typeof v === 'string' ? v : '').slice(0, max);
    if (!e || typeof e !== 'object') { invalidCount++; continue; }
    const platform = KNOWN_PLATFORMS.has(e.platform) ? e.platform : '其他';
    const entry = {
      id: /^[\w-]{1,64}$/.test(e.id) ? e.id : crypto.randomUUID(),
      platform,
      name: str(e.name, 80).trim(),
      username: str(e.username, 200).trim(),
      password: typeof e.password === 'string' && e.password.length <= 4096 ? e.password : '',
      url: '',
      notes: str(e.notes, 500).trim(),
      authType: platform === 'MCP' ? (e.authType === 'x-api-key' ? 'x-api-key' : 'bearer') : undefined
    };
    try { entry.url = validUrl(str(e.url, 2048)); } catch { invalidCount++; continue; }
    if (!entry.name || !entry.password || (platform !== 'MCP' && !entry.username)) { invalidCount++; continue; }
    out.push(entry);
  }
  invalidCount += Math.max(0, list.length - KS_MAX_ENTRIES);
  return { entries: out, invalidCount };
}

const sameEntry = (a, b) => ['platform', 'name', 'username', 'password', 'url', 'notes', 'authType'].every(k => (a[k] ?? '') === (b[k] ?? ''));
const sameAccount = (a, b) => a.platform === b.platform && a.username === b.username && a.url === b.url && a.password === b.password;

let importArmTimer;
function disarmImport() {
  clearTimeout(importArmTimer);
  const b = $('importBtn');
  b.classList.remove('armed', 'danger');
  b.querySelector('span').dataset.i18n = 'importBtn';
  b.querySelector('span').textContent = t('importBtn');
}

async function doImport(event) {
  event.preventDefault();
  const pw = $('importPw');
  pw.removeAttribute('aria-invalid');
  if (!importFile) { toast(t('errNoFile'), 'error'); return; }
  if (!pw.value) return invalid(pw, 'errPass');
  const btn = $('importBtn');
  if (importMode === 'replace' && !btn.classList.contains('armed')) {
    btn.classList.add('armed', 'danger');
    btn.querySelector('span').dataset.i18n = 'replaceConfirm';
    btn.querySelector('span').textContent = t('replaceConfirm');
    importArmTimer = setTimeout(disarmImport, 4000);
    return;
  }
  clearTimeout(importArmTimer);
  setBusy(btn, true);
  try {
    let opened;
    try { opened = await decryptBlob(importFile.blob, pw.value); } catch { return invalid(pw, 'errKsPassword'); }
    const { entries, invalidCount } = sanitizeEntries(opened.entries);
    if (!entries.length) { toast(t('errEmpty'), 'error'); return; }
    const before = vault;
    let added = 0, skipped = 0;
    if (importMode === 'replace') {
      vault = entries;
      added = entries.length;
    } else {
      const next = [...vault];
      for (const e of entries) {
        const byId = next.find(x => x.id === e.id);
        if ((byId && sameEntry(byId, e)) || next.some(x => sameAccount(x, e))) { skipped++; continue; }
        next.push(byId ? { ...e, id: crypto.randomUUID() } : e);
        added++;
      }
      vault = next;
    }
    if (added > 0) {
      try { await save(); } catch { vault = before; toast(t('importFailed'), 'error'); return; }
    }
    pw.value = '';
    importFile = null;
    let msg = importMode === 'replace' ? t('importReplaced', { n: added }) : t('importDone', { added, skipped });
    if (invalidCount) msg += t('importInvalid', { n: invalidCount });
    filter = 'all';
    document.querySelectorAll('.tabs [data-filter]').forEach(x => x.setAttribute('aria-selected', String(x.dataset.filter === 'all')));
    $('search').value = '';
    render();
    show('vaultView');
    toast(msg);
  } finally {
    setBusy(btn, false);
    disarmImport();
  }
}

/* ================= 语言与主题 ================= */
function renderLangMenu() {
  const menu = $('langMenu');
  menu.replaceChildren();
  const pref = langPref();
  const sys = LANGS.find(l => l.id === systemLang());
  const item = (value, label, small) => {
    const b = el('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(pref === value) },
      svgIcon('check'), el('span', { text: label }), small ? el('small', { text: small }) : null);
    b.addEventListener('click', () => { closeLangMenu(); applyLanguage(value, true); });
    return b;
  };
  menu.append(item('auto', t('followSystem'), sys?.native), el('hr'));
  for (const l of LANGS) menu.append(item(l.id, l.native));
}
function openLangMenu() {
  renderLangMenu();
  $('langMenu').classList.remove('hidden');
  $('langBtn').setAttribute('aria-expanded', 'true');
  $('langMenu').querySelector('[aria-checked="true"]')?.focus();
}
function closeLangMenu() {
  $('langMenu').classList.add('hidden');
  $('langBtn').setAttribute('aria-expanded', 'false');
}

function applyLanguage(value, announce) {
  const before = currentLang;
  setLangPref(value);
  refreshI18n();
  if (announce && currentLang !== before) toast(t('langChanged'));
}

function applyTheme(theme, announce, persist = true) {
  document.documentElement.dataset.theme = theme;
  if (persist) prefs.set('mv.theme', theme);
  $('themeIcon').setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
  if (currentView === 'settingsView') refreshSettingValues();
  if (announce) toast(t('themeChanged', { name: t(theme === 'dark' ? 'themeDark' : 'themeLight') }));
}

// 切换语言后重绘所有动态文案
function refreshI18n() {
  applyI18n();
  refreshMsgs();
  $('langCode').textContent = LANGS.find(l => l.id === currentLang)?.short ?? '';
  updateStatus();
  if (key) render();
  if (currentView === 'editorView') { renderPlatformChips(); applyKindLabels(); }
  if (currentView === 'settingsView') refreshSettingValues();
  if (currentView === 'sitesView') renderOrigins();
  if (currentView === 'choiceView') renderChoice();
  if (!$('langMenu').classList.contains('hidden')) renderLangMenu();
  checkConfirm();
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
updateChangeMeter = bindMeter($('nextMaster'), $('changeMeter'), $('changeMeterText'));

function checkConfirm() {
  const a = $('newMaster').value, b = $('confirmMaster').value, help = $('confirmHelp');
  help.className = 'help';
  if (!b) { setMsg(help, null); return; }
  const ok = a === b;
  setMsg(help, ok ? 'match' : 'mismatch');
  help.classList.add(ok ? 'ok' : 'error');
}
$('newMaster').addEventListener('input', checkConfirm);
$('confirmMaster').addEventListener('input', checkConfirm);

$('setupForm').addEventListener('submit', async event => {
  event.preventDefault();
  const pw = $('newMaster').value;
  if (strength(pw).level < 2) return invalid($('newMaster'), 'errMasterWeak');
  if (pw !== $('confirmMaster').value) return invalid($('confirmMaster'), 'errMismatch');
  const btn = $('setupForm').querySelector('button[type="submit"]');
  setBusy(btn, true);
  try {
    if ((await chrome.storage.local.get('vault')).vault) { show('unlockView'); toast(t('vaultExists'), 'error'); return; }
    ({ key, salt, keyInfo } = await newMasterKey(pw));
    knownIv = null;
    vault = [];
    await save();
    $('setupForm').reset();
    checkConfirm();
    enterVault();
    toast(t('vaultCreated'));
  } catch {
    key = null; salt = null; keyInfo = null;
    toast(t('createFailed'), 'error');
  } finally {
    setBusy(btn, false);
  }
});

$('unlockForm').addEventListener('submit', async event => {
  event.preventDefault();
  const input = $('master');
  const btn = $('unlockBtn');
  const label = btn.querySelector('span');
  setMsg($('unlockError'), null);
  input.removeAttribute('aria-invalid');
  if (!input.value) { input.focus(); return; }
  label.dataset.i18n = 'unlocking';
  setBusy(btn, true, t('unlocking'));
  try {
    const opened = await openVault(input.value);
    vault = opened.entries; key = opened.key; salt = opened.salt; keyInfo = opened.keyInfo; knownIv = opened.iv;
    let upgraded = null;
    if (opened.needsUpgrade) {
      label.dataset.i18n = 'upgrading';
      label.textContent = t('upgrading');
      upgraded = await upgradeVault(input.value);
    }
    input.value = '';
    setReveal(input, false);
    enterVault();
    if (upgraded === true) toast(t('upgraded'));
    else if (upgraded === false) toast(t('upgradeFailed'), 'error');
  } catch {
    key = null; keyInfo = null;
    input.setAttribute('aria-invalid', 'true');
    setMsg($('unlockError'), 'unlockError');
    input.select();
  } finally {
    label.dataset.i18n = 'unlock';
    setBusy(btn, false, t('unlock'));
  }
});

$('lockBtn').addEventListener('click', () => lock('locked'));
$('settingsBtn').addEventListener('click', openSettings);
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', goBack));
document.querySelectorAll('[data-go="changeView"]').forEach(b => b.addEventListener('click', openChange));
document.querySelectorAll('[data-go="sitesView"]').forEach(b => b.addEventListener('click', openSites));
document.querySelectorAll('[data-go="exportView"]').forEach(b => b.addEventListener('click', openExport));
document.querySelectorAll('[data-go="importView"]').forEach(b => b.addEventListener('click', openImport));
$('exportForm').addEventListener('submit', doExport);
$('importForm').addEventListener('submit', doImport);
$('openImportTab').addEventListener('click', openImportTab);
$('ksFile').addEventListener('change', onFileChosen);
document.querySelectorAll('[data-import-mode]').forEach(b => b.addEventListener('click', () => setImportMode(b.dataset.importMode)));
document.querySelectorAll('[data-choice]').forEach(b => b.addEventListener('click', () => openChoice(b.dataset.choice)));
$('revokeAllBtn').addEventListener('click', async () => {
  try {
    const origins = await grantedOrigins();
    if (origins.length) await chrome.permissions.remove({ origins });
    toast(t('revokedAll'));
  } catch { toast(t('revokeFailed'), 'error'); }
  renderOrigins();
});
$('changeForm').addEventListener('submit', changeMaster);

$('langBtn').addEventListener('click', e => {
  e.stopPropagation();
  $('langMenu').classList.contains('hidden') ? openLangMenu() : closeLangMenu();
});
document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) closeLangMenu(); });
$('themeBtn').addEventListener('click', () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'));

$('addBtn').addEventListener('click', () => edit());
$('search').addEventListener('input', render);
$('search').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || visibleEntries().length !== 1) return;
  $('list').querySelector('.pill')?.click();
});
document.querySelectorAll('.tabs [data-filter]').forEach(tab => {
  tab.addEventListener('click', () => {
    filter = tab.dataset.filter;
    document.querySelectorAll('.tabs [data-filter]').forEach(x => x.setAttribute('aria-selected', String(x === tab)));
    render();
  });
});
document.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));
document.querySelectorAll('[data-auth]').forEach(b => b.addEventListener('click', () => setAuth(b.dataset.auth)));
$('genBtn').addEventListener('click', () => {
  $('password').value = generatePassword();
  setReveal($('password'), true);
  toast(t('generated'));
});
$('loginUrl').addEventListener('blur', () => {
  const v = $('loginUrl').value.trim();
  const hint = $('urlHint');
  try { if (v) validUrl(v); $('loginUrl').removeAttribute('aria-invalid'); resetUrlHint(); }
  catch (e) { $('loginUrl').setAttribute('aria-invalid', 'true'); setMsg(hint, null); hint.textContent = e.message; hint.classList.add('error'); }
});
$('entryForm').addEventListener('submit', submitEntry);
$('deleteBtn').addEventListener('click', onDelete);

document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (e.key === '/' && !typing && currentView === 'vaultView') {
    e.preventDefault();
    $('search').focus();
  } else if (e.key === 'Escape') {
    if (!$('langMenu').classList.contains('hidden')) { e.preventDefault(); closeLangMenu(); $('langBtn').focus(); }
    else if (currentView === 'vaultView' && document.activeElement === $('search') && $('search').value) { e.preventDefault(); $('search').value = ''; render(); }
    else if (goBack()) e.preventDefault();
  }
});

/* ================= 启动 ================= */
applyTheme(currentTheme(), false, false);
refreshI18n();
chrome.storage.local.get('vault').then(({ vault: stored }) => {
  show(stored ? 'unlockView' : 'setupView');
  (stored ? $('master') : $('newMaster')).focus();
});
