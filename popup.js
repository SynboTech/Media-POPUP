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
let suggestedUrl = false;

/* ================= 条目类型 =================
 * 每个条目都有 kind：site（网站账户）| mcp | card（卡片）| system（系统账号）| note（安全笔记）。
 * 1.6.0 及更早的条目没有 kind，按 platform 推断，无需迁移。 */
const KINDS = ['site', 'mcp', 'card', 'system', 'note'];
const kindOf = e => KINDS.includes(e?.kind) ? e.kind : (e?.platform === 'MCP' ? 'mcp' : 'site');
const CARD_TYPES = [
  { id: 'payment', key: 'ctPayment', icon: 'card', color: '#a8864f' },
  { id: 'membership', key: 'ctMembership', icon: 'ticket', color: '#c2410c' },
  { id: 'id', key: 'ctId', icon: 'idcard', color: '#2563eb' },
  { id: 'other', key: 'ctOther', icon: 'card', color: 'var(--ink-2)' }
];
const SYS_TYPES = [
  { id: 'computer', key: 'stComputer', icon: 'monitor', color: '#64748b' },
  { id: 'server', key: 'stServer', icon: 'terminal', color: '#0f766e' },
  { id: 'database', key: 'stDatabase', icon: 'database', color: '#7c3aed' },
  { id: 'wifi', key: 'stWifi', icon: 'wifi', color: '#0284c7' },
  { id: 'device', key: 'stDevice', icon: 'router', color: '#b45309' },
  { id: 'other', key: 'stOther', icon: 'box', color: 'var(--ink-2)' }
];
const cardTypeOf = id => CARD_TYPES.find(c => c.id === id) || CARD_TYPES[3];
const sysTypeOf = id => SYS_TYPES.find(s => s.id === id) || SYS_TYPES[5];
const CARD_BRANDS = [
  { name: 'Visa', mono: 'VISA', color: '#3b5bdb', re: /^4/ },
  { name: 'Mastercard', mono: 'MC', color: '#eb001b', re: /^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/ },
  { name: 'American Express', mono: 'AMEX', color: '#2e77bb', re: /^3[47]/ },
  { name: 'UnionPay', mono: 'UP', color: '#d10429', re: /^62/ },
  { name: 'JCB', mono: 'JCB', color: '#0b7a3e', re: /^35(2[89]|[3-8])/ },
  { name: 'Discover', mono: 'DISC', color: '#f76f20', re: /^(6011|65|64[4-9])/ },
  { name: 'Diners Club', mono: 'DC', color: '#0079be', re: /^3(0[0-5]|[689])/ }
];
// 单行字段去掉控制字符（含换行：粘贴到终端会被当作回车执行）；所有字段去掉双向文本覆盖字符（可让名称显示成别的样子）
const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/g;
const cleanLine = s => (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(BIDI_CONTROLS, '');
const cleanText = s => (typeof s === 'string' ? s : '').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').replace(BIDI_CONTROLS, '');
const digitsOf = s => (s || '').replace(/[\s-]/g, '');
const cardBrand = num => { const d = digitsOf(num); return /^\d{4,}$/.test(d) ? CARD_BRANDS.find(b => b.re.test(d)) || null : null; };
function luhnOk(d) {
  let sum = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; }
  return sum % 10 === 0;
}
const maskNumber = num => num ? `•••• ${(num || '').replace(/\s/g, '').slice(-4)}` : '';
const groupDigits = d => d.replace(/(.{4})(?=.)/g, '$1 ');
const sysAddress = e => e.host ? (e.port ? `${e.host}:${e.port}` : e.host) : '';
// 只在主机名和用户名都是安全字符时生成 SSH 命令，防止导入的数据把额外命令带进终端
function sshCommand(e) {
  const host = (e.host || '').trim(), user = (e.username || '').trim();
  if (!/^[A-Za-z0-9\[][A-Za-z0-9._:\[\]-]*$/.test(host)) return null;
  if (user && !/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(user)) return null;
  const port = e.port && Number(e.port) !== 22 ? `-p ${Number(e.port)} ` : '';
  return `ssh ${port}${user ? user + '@' : ''}${host}`;
}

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
let form = { kind: 'site', platform: 'X', auth: 'bearer', cardType: 'payment', sysType: 'server' };
let saving = Promise.resolve();
let idleTimer = null;
let currentView = null;
let viewRevision = 0;
let choiceKind = null;
const PAGE_SIZE = 100;          // 列表每次渲染的条目数，避免大保险箱卡顿
let renderLimit = PAGE_SIZE;
let infoCache = new WeakMap();   // 条目 → 显示文字与搜索文本（切换语言时清空）
let REVEAL_MS = 30000;           // “显示”的卡号、笔记在 30 秒后自动重新遮住
let editorSnapshot = '';         // 打开编辑器时的表单状态，用于提示未保存的修改
let discardArmed = false;
let discardTimer;
let searchTimer = null;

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

const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
function strength(pw) {
  let length = 0;
  for (const _ of characters.segment(pw)) if (++length === 16) break;
  if (!pw) return { level: 0, key: 'meterHint' };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
  if (length < 9) return { level: 1, key: 'meterShort', params: { n: 9 - length } };
  if (new Set(pw).size < 4) return { level: 2, key: 'meterRepeat' };
  let level = 2;
  if (length >= 12 && classes >= 2) level = 3;
  if ((length >= 16 && classes >= 2) || (length >= 12 && classes >= 3)) level = 4;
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
 * v1/v2 在成功解锁后自动迁移到 v3，先验证新密文再替换旧数据。 */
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

// Capture the key and revision when the request is made, before waiting for another writer.
function save(entries = vault, active = () => true, replacement = null, verifyPassword) {
  const session = key, expectedIv = knownIv;
  const material = replacement || { key, salt, keyInfo };
  const valid = () => session && key === session && active();
  const write = async () => {
    if (!valid()) throw Error('cancelled');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const info = material.keyInfo;
    const v3 = info.version === 3;
    const aad = v3 ? aadV3(info.kdf) : aadV2(info.iterations);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad },
      material.key, enc.encode(JSON.stringify({ entries })));
    const blob = {
      version: info.version,
      kdf: v3 ? argonKdf(info.kdf) : { name: 'PBKDF2', hash: 'SHA-256', iterations: info.iterations },
      salt: b64(material.salt), iv: b64(iv), data: b64(new Uint8Array(data))
    };
    if (replacement) {
      const check = await decryptBlob(blob, verifyPassword);
      if (JSON.stringify(check.entries) !== JSON.stringify(entries)) throw Error('verify');
    }
    // All extension windows share this lock. Keep the revision check and set together.
    await navigator.locks.request('media-popup-vault', async () => {
      const { vault: current } = await chrome.storage.local.get('vault');
      if (!valid()) throw Error('cancelled');
      if ((current?.iv ?? null) !== expectedIv || knownIv !== expectedIv) {
        lock('changedElsewhere');
        throw Error('conflict');
      }
      knownIv = blob.iv;
      try {
        await chrome.storage.local.set({ vault: blob });
      } catch (error) {
        if (key === session) knownIv = expectedIv;
        throw error;
      }
      if (!valid()) {
        if (key === session) lock('changedElsewhere');
        throw Error('cancelled');
      }
      if (replacement) ({ key, salt, keyInfo } = replacement);
      vault = entries;
    });
  };
  saving = saving.catch(() => {}).then(write);
  return saving;
}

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

async function upgradeVault(password) {
  const session = key;
  try {
    const replacement = await newMasterKey(password);
    if (key !== session) throw Error('cancelled');
    await save(vault, () => key === session, replacement, password);
    return true;
  } catch (error) {
    if (key !== session) throw error;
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
  viewRevision++;
  if (currentView === 'editorView' && name !== currentView) clearEditor();
  if (currentView === 'importView' && name !== currentView) resetImport();
  if (currentView === 'changeView' && name !== currentView) $('changeForm').reset();
  if (currentView === 'exportView' && name !== currentView) $('exportForm').reset();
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

function canLeaveEditor(destination) {
  if (currentView !== 'editorView') return true;
  if ($('saveBtn').disabled) return false;
  if (discardArmed === destination || editorState() === editorSnapshot) return true;
  discardArmed = destination;
  clearTimeout(discardTimer);
  discardTimer = setTimeout(() => { discardArmed = false; }, 3000);
  toast(t('unsavedChanges'), 'error');
  return false;
}

function goBack() {
  const parent = $(currentView)?.dataset.parent;
  if (!parent) return false;
  if (currentView === 'editorView') {
    if (!canLeaveEditor(parent)) return true;
    backToVault();
  } else if (parent === 'settingsView') openSettings();
  else { render(); show('vaultView'); }
  return true;
}

function lock(noteKey, params) {
  $('master').value = '';
  key = null; salt = null; keyInfo = null; knownIv = null; vault = []; editing = null;
  importFile = null; $('exportPw').value = ''; $('importPw').value = '';
  if (currentView !== 'editorView') clearEditor();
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
  renderLimit = PAGE_SIZE;
  render();
  touch();
  if (pendingRoute === 'import') { pendingRoute = null; openImport(); return; }
  show('vaultView');
  $('search').focus();
}

/* ================= 列表 ================= */
function highlight(text, q) {
  const frag = document.createDocumentFragment();
  text = cleanLine(text);
  const lower = text.toLocaleLowerCase();
  // 个别字符小写后长度会变，此时下标对不上，宁可不高亮
  const i = q && lower.length === text.length ? lower.indexOf(q) : -1;
  if (i < 0) { frag.append(text); return frag; }
  frag.append(text.slice(0, i), el('mark', { text: text.slice(i, i + q.length) }), text.slice(i + q.length));
  return frag;
}

// 列表行的说明文字与可搜索内容；卡号只露后四位，笔记只显示长度
function itemInfo(e) {
  const k = kindOf(e);
  if (k === 'mcp') {
    const host = hostOf(e.url);
    return { small: ['MCP', e.username, host].filter(Boolean).join(' · '), hay: [e.name, e.username, host, 'mcp'] };
  }
  if (k === 'card') {
    const ct = cardTypeOf(e.cardType);
    const brand = e.cardType === 'payment' ? cardBrand(e.number) : null;
    const parts = [brand ? brand.name : t(ct.key), e.cardType === 'payment' ? null : e.issuer, maskNumber(e.number), e.cardType === 'payment' ? e.expiry : null];
    return { small: parts.filter(Boolean).join(' · '), hay: [e.name, e.issuer, e.holder, t(ct.key), brand?.name, digitsOf(e.number).slice(-4)] };
  }
  if (k === 'system') {
    const st = sysTypeOf(e.sysType);
    const where = e.sysType === 'wifi' ? e.host : (e.username ? `${e.username}@${sysAddress(e)}` : sysAddress(e));
    return { small: [t(st.key), where].filter(Boolean).join(' · '), hay: [e.name, e.host, e.username, t(st.key)] };
  }
  if (k === 'note') {
    return { small: `${t('noteSub')} · ${t('noteMeta', { n: (e.content || '').length })}`, hay: [e.name, t('noteSub')] };
  }
  const p = platformOf(e.platform);
  return { small: `${platformLabel(p)} · ${e.username}`, hay: [e.platform, platformLabel(p), e.name, e.username, hostOf(e.url)] };
}

function avatarFor(e) {
  const k = kindOf(e);
  let color, text = '', icon = null, tiny = false;
  if (k === 'site' || k === 'mcp') {
    const p = platformOf(k === 'mcp' ? 'MCP' : e.platform);
    color = p.color;
    text = p.mono || (e.name || '?').trim().slice(0, 1).toUpperCase();
  } else if (k === 'card') {
    const brand = e.cardType === 'payment' ? cardBrand(e.number) : null;
    if (brand) { color = brand.color; text = brand.mono; tiny = brand.mono.length > 2; }
    else { const ct = cardTypeOf(e.cardType); color = ct.color; icon = ct.icon; }
  } else if (k === 'system') {
    const st = sysTypeOf(e.sysType); color = st.color; icon = st.icon;
  } else {
    color = 'var(--accent)'; icon = 'note';
  }
  const a = el('span', { class: tiny ? 'avatar tiny' : 'avatar', 'aria-hidden': 'true' }, icon ? svgIcon(icon) : text);
  a.style.setProperty('--c', color);
  return a;
}

function infoOf(e) {
  let info = infoCache.get(e);
  if (!info) {
    info = itemInfo(e);
    info.hayText = info.hay.filter(Boolean).join(' ').toLocaleLowerCase();
    infoCache.set(e, info);
  }
  return info;
}

const FILTERS = [['all', 'tabAll'], ['site', 'tabSite'], ['mcp', 'tabMcp'], ['card', 'tabCard'], ['system', 'tabSystem'], ['note', 'tabNote']];
function renderFilters() {
  const counts = { all: vault.length };
  for (const e of vault) { const k = kindOf(e); counts[k] = (counts[k] || 0) + 1; }
  if (filter !== 'all' && !counts[filter]) filter = 'all';
  const wrap = $('filters');
  wrap.replaceChildren();
  wrap.classList.toggle('hidden', !vault.length);
  for (const [id, labelKey] of FILTERS) {
    if (id !== 'all' && !counts[id]) continue;
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(filter === id), 'data-filter': id }, t(labelKey), el('b', { text: String(counts[id] || 0) }));
    b.addEventListener('click', () => { filter = id; renderLimit = PAGE_SIZE; render(); });
    wrap.append(b);
  }
}

function visibleEntries() {
  const q = $('search').value.trim().toLocaleLowerCase();
  return vault.filter(e => {
    if (filter !== 'all' && kindOf(e) !== filter) return false;
    return !q || infoOf(e).hayText.includes(q);
  });
}

function render() {
  const q = $('search').value.trim().toLocaleLowerCase();
  renderFilters();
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
  const shown = entries.slice(0, renderLimit);
  for (const entry of shown) group.append(renderItem(entry, q, openIds.has(entry.id)));
  list.append(group);
  if (entries.length > shown.length) {
    list.append(el('button', { class: 'more', type: 'button', onclick: () => { renderLimit += PAGE_SIZE; render(); } }, t('showMore', { n: entries.length - shown.length })));
  }
}

function renderItem(entry, q, open) {
  const k = kindOf(entry);
  const item = el('div', { class: open ? 'item open' : 'item' });
  item.dataset.id = entry.id;
  const detailsId = `d-${entry.id}`;
  const meta = el('button', { class: 'meta', type: 'button', 'aria-expanded': String(!!open), 'aria-controls': detailsId, title: t('showDetails') },
    el('strong', {}, highlight(entry.name, q)),
    el('small', {}, highlight(infoOf(entry).small, q))
  );
  const hiders = [];
  meta.addEventListener('click', () => {
    const open = item.classList.toggle('open');
    meta.setAttribute('aria-expanded', String(open));
    if (!open) hiders.forEach(h => h());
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
  const pill = (label, title, fn) => {
    const b = el('button', { class: 'pill', type: 'button', title }, label);
    b.addEventListener('click', () => fn(b));
    return b;
  };

  const actions = el('div', { class: 'row-actions' });
  if (k === 'mcp') {
    actions.append(
      iconBtn('link', t('copyUrl'), () => copy(entry.url, 'lblUrl')),
      iconBtn('key', t('copyKey'), () => copy(entry.password, 'lblKey')),
      pill(t('copyConfig'), t('copyConfigTitle'), () => copyConfig(entry))
    );
  } else if (k === 'site') {
    actions.append(
      iconBtn('user', t('copyUser'), () => copy(entry.username, 'lblLogin')),
      iconBtn('key', t('copyPass'), () => copy(entry.password, 'lblPassword')),
      pill(t('signIn'), t('signInTitle', { host: hostOf(entry.url) }), b => login(entry, b))
    );
  } else if (k === 'card') {
    const pay = entry.cardType === 'payment';
    if (pay && entry.cvv) actions.append(iconBtn('key', t('copyCvv'), () => copy(entry.cvv, 'lblCvv')));
    if (entry.pin) actions.append(iconBtn('lock', t('copyPin'), () => copy(entry.pin, 'lblPin')));
    actions.append(pill(t(pay ? 'copyCardNumber' : 'copyNumber'), t(pay ? 'copyCardNumber' : 'copyNumber'), () => copy(pay ? digitsOf(entry.number) : entry.number, 'lblNumber')));
  } else if (k === 'system') {
    if (entry.username) actions.append(iconBtn('user', t('copyUser'), () => copy(entry.username, 'lblLogin')));
    actions.append(iconBtn('key', t('copyPass'), () => copy(entry.password, 'lblPassword')));
    if (entry.sysType === 'server') {
      actions.append(pill(t('copySsh'), t('copySshTitle'), async () => {
        const cmd = sshCommand(entry);
        if (cmd) return copy(cmd, 'lblSsh');
        if (await copy(sysAddress(entry), 'lblAddress')) toast(t('sshUnsafe'));
      }));
    } else if (entry.sysType === 'wifi') {
      actions.append(pill(t('copySsid'), t('copySsid'), () => copy(entry.host, 'lblSsid')));
    } else {
      actions.append(pill(t('copyAddress'), t('copyAddress'), () => copy(sysAddress(entry), 'lblAddress')));
    }
  } else {
    actions.append(pill(t('copyContent'), t('copyContent'), () => copy(entry.content, 'lblContent')));
  }

  const dl = el('dl');
  // 只有备注按多行显示，其余字段一律按单行清理
  const add = (labelKey, v, mono, multiline) => { if (v) dl.append(el('dt', { text: t(labelKey) }), el('dd', { text: (multiline ? cleanText : cleanLine)(String(v)), class: mono ? 'mono' : null })); };
  // 敏感内容默认遮住，点“显示”才展开
  const addSecret = (labelKey, masked, full, block) => {
    if (!full) return;
    const val = el(block ? 'div' : 'span', { text: masked, class: block ? 'note-body' : 'mono' });
    const btn = el('button', { class: 'link reveal-link', type: 'button', text: t('show') });
    let on = false, timer = null;
    const setOn = next => {
      on = next;
      clearTimeout(timer);
      val.textContent = on ? full : masked;
      btn.textContent = t(on ? 'hide' : 'show');
      if (on) timer = setTimeout(() => setOn(false), REVEAL_MS);
    };
    btn.addEventListener('click', () => setOn(!on));
    hiders.push(() => setOn(false));
    dl.append(el('dt', { text: t(labelKey) }), el('dd', {}, val, btn));
  };
  if (k === 'site' || k === 'mcp') {
    add(k === 'mcp' ? 'dAddress' : 'dLoginPage', entry.url, true);
    if (k === 'mcp') add('dAuth', entry.authType === 'x-api-key' ? t('authXKeyHeader') : 'Authorization: Bearer');
  } else if (k === 'card') {
    const brand = entry.cardType === 'payment' ? cardBrand(entry.number) : null;
    add('dType', [t(cardTypeOf(entry.cardType).key), brand?.name].filter(Boolean).join(' · '));
    add(entry.cardType === 'id' ? 'idName' : 'cardHolder', entry.holder);
    addSecret('dNumber', maskNumber(entry.number), entry.cardType === 'payment' ? groupDigits(digitsOf(entry.number)) : entry.number);
    add('expiry', entry.expiry, true);
    add('dIssuer', entry.issuer);
  } else if (k === 'system') {
    add('dType', t(sysTypeOf(entry.sysType).key));
    add(entry.sysType === 'wifi' ? 'lblSsid' : 'dAddress', sysAddress(entry), true);
    add('dUser', entry.username, true);
  } else {
    addSecret('dContent', '••••••••', entry.content, true);
  }
  if (k !== 'note') add('dNotes', entry.notes, false, true);
  const details = el('div', { class: 'details', id: detailsId }, dl,
    el('button', { class: 'link', type: 'button', style: 'margin-top:8px', onclick: () => edit(entry) }, t('editThis')));

  item.append(el('div', { class: 'row' }, avatarFor(entry), meta, actions), details);
  return item;
}

/* ================= 操作 ================= */
const SINGLE_LINE_COPIES = new Set(['lblLogin', 'lblUrl', 'lblSsid', 'lblAddress', 'lblSsh', 'lblNumber']);
async function copy(value, labelKey) {
  try {
    // 账号、地址、号码等单行内容复制前去掉控制字符；密码和笔记原样复制
    await navigator.clipboard.writeText(SINGLE_LINE_COPIES.has(labelKey) ? cleanLine(value) : (value || ''));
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
// Pending actions belong to one unlocked view and one vault revision.
function actionGuard() {
  const session = key, revision = viewRevision, iv = knownIv;
  return () => !!session && key === session && revision === viewRevision && iv === knownIv;
}

async function login(entry, btn) {
  const active = actionGuard();
  if (!active() || btn.disabled || !vault.includes(entry)) return;
  let url, origin;
  try { url = validUrl(entry.url); origin = new URL(url).origin; } catch (e) { toast(e.message, 'error'); return; }
  btn.disabled = true;
  btn.textContent = t('opening');
  try {
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] }).catch(() => false);
    if (!active() || !vault.includes(entry)) return;
    if (!granted) { toast(t('notGranted'), 'error'); return; }
    const result = await chrome.runtime.sendMessage({ type: 'LOGIN', entry: { url, username: entry.username, password: entry.password } });
    if (!active()) return;
    if (!result?.ok) throw Error(t(BG_ERRORS[result?.error] || 'openFailed'));
    toast(t('loginOpened', { host: new URL(url).host }));
  } catch (error) {
    if (active()) toast(error.message || t('loginFailed'), 'error');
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

function renderTypeChips() {
  const make = (wrapId, types, current, pick) => {
    const wrap = $(wrapId);
    wrap.replaceChildren();
    for (const ty of types) {
      const chip = el('button', { class: 'chip', type: 'button', role: 'radio', 'aria-checked': String(current === ty.id), 'data-type': ty.id }, svgIcon(ty.icon), t(ty.key));
      chip.addEventListener('click', () => pick(ty.id));
      wrap.append(chip);
    }
  };
  make('cardTypes', CARD_TYPES, form.cardType, setCardType);
  make('sysTypes', SYS_TYPES, form.sysType, setSysType);
}

function selectPlatform(id) {
  form.platform = id;
  const url = $('loginUrl').value.trim();
  if (!url || suggestedUrl) {
    $('loginUrl').value = platformOf(id).url;
    suggestedUrl = true;
  }
  $('platforms').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', String(c.dataset.platform === id)));
}

// A type change must never silently discard fields it would hide.
function canSwitchType(attribute, id) {
  for (const group of $('entryForm').querySelectorAll('[' + attribute + ']')) {
    if (group.getAttribute(attribute).split(' ').includes(id)) continue;
    const input = group.querySelector('input');
    if (input?.value) {
      input.focus();
      toast(t('clearBeforeSwitch', { field: input.labels[0].textContent.trim() }), 'error');
      return false;
    }
  }
  return true;
}

function setCardType(id) {
  if (!canSwitchType('data-card-for', id)) return;
  form.cardType = id;
  $('cardTypes').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', String(c.dataset.type === id)));
  applyVisibility();
  applyKindLabels();
  updateCardBrand();
}

function setSysType(id) {
  if (!canSwitchType('data-sys-for', id)) return;
  form.sysType = id;
  $('sysTypes').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-checked', String(c.dataset.type === id)));
  applyVisibility();
  applyKindLabels();
}

// 按类型 / 卡片类型 / 系统类型显示对应字段
function applyVisibility() {
  document.querySelectorAll('#entryForm [data-for], #entryForm [data-card-for], #entryForm [data-sys-for]').forEach(n => {
    const ok = (!n.dataset.for || n.dataset.for.split(' ').includes(form.kind))
      && (!n.dataset.cardFor || n.dataset.cardFor.split(' ').includes(form.cardType))
      && (!n.dataset.sysFor || n.dataset.sysFor.split(' ').includes(form.sysType));
    n.classList.toggle('hidden', !ok);
  });
}

const EDIT_TITLES = { site: 'editSite', mcp: 'editMcp', card: 'editCard', system: 'editSystem', note: 'editNote' };
function applyKindLabels() {
  const k = form.kind;
  const mcp = k === 'mcp';
  $('usernameLabel').textContent = t(mcp ? 'usernameMcp' : 'username');
  $('passwordLabel').textContent = t(mcp ? 'apiKey' : 'password');
  $('urlLabel').textContent = t(mcp ? 'mcpUrl' : 'loginUrl');
  $('username').placeholder = t(mcp ? 'usernamePhMcp' : 'usernamePh');
  $('password').placeholder = t(mcp ? 'apiKeyPh' : 'passwordPh');
  $('sysPass').placeholder = '';
  if (originalMultilineSecret()) $(k === 'system' ? 'sysPass' : 'password').placeholder = t('keepMultiline');
  $('loginUrl').placeholder = mcp ? 'https://example.com/mcp' : 'https://example.com/login';
  $('accountName').placeholder = t({ site: 'namePhSite', mcp: 'namePhMcp', card: 'namePhCard', system: 'namePhSystem', note: 'namePhNote' }[k]);

  const ct = form.cardType;
  $('cardHolderLabel').textContent = t(ct === 'id' ? 'idName' : 'cardHolder');
  $('cardNumberLabel').textContent = t({ payment: 'numPayment', membership: 'numMembership', id: 'numId', other: 'numOther' }[ct]);
  $('cardIssuerLabel').textContent = t({ payment: 'issuerPayment', membership: 'issuerMembership', id: 'issuerId', other: 'issuerOther' }[ct]);
  $('cardExpiry').placeholder = ct === 'payment' ? 'MM/YY' : t('expiryPhDate');
  $('cardNumber').inputMode = ct === 'payment' ? 'numeric' : 'text';

  const st = form.sysType;
  $('sysHostLabel').textContent = t({ computer: 'hostComputer', server: 'hostServer', database: 'hostServer', wifi: 'hostWifi', device: 'hostDevice', other: 'hostOther' }[st]);
  $('sysHost').placeholder = t({ computer: 'phHostComputer', server: 'phHostServer', database: 'phHostServer', wifi: 'phHostWifi', device: 'phHostDevice', other: 'phHostServer' }[st]);
  $('sysPort').placeholder = { server: '22', database: '5432', device: '80' }[st] || '';

  $('editorTitle').textContent = t(editing ? EDIT_TITLES[k] : 'editorAdd');
  $('saveBtn').querySelector('span').textContent = t(editing ? 'saveEdit' : 'saveNew');
  if (!$('urlHint').classList.contains('error')) resetUrlHint();
}

function setKind(kind) {
  form.kind = kind;
  document.querySelectorAll('#kindPicker [data-kind]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.kind === kind)));
  if (kind === 'site' || kind === 'mcp') {
    const url = $('loginUrl').value.trim();
    if (kind === 'mcp' && suggestedUrl) $('loginUrl').value = '';
    if (kind === 'site' && !url && !editing) {
      $('loginUrl').value = platformOf(form.platform).url;
      suggestedUrl = true;
    }
  }
  applyVisibility();
  resetUrlHint();
  applyKindLabels();
  updateCardBrand();
}

// 银行卡：识别卡组织，校验位不通过时提醒（不阻止保存）
function updateCardBrand() {
  const badge = $('cardBrand'), help = $('cardNumberHelp');
  help.classList.remove('warn');
  setMsg(help, null);
  if (form.kind !== 'card' || form.cardType !== 'payment') { badge.classList.add('hidden'); return; }
  const d = digitsOf($('cardNumber').value);
  const brand = cardBrand(d);
  badge.textContent = brand ? brand.mono : '';
  badge.classList.toggle('hidden', !brand);
  if (/^\d{12,19}$/.test(d) && !luhnOk(d)) { setMsg(help, 'warnLuhn'); help.classList.add('warn'); }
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

function isRevealed(input) {
  return input.tagName === 'TEXTAREA' ? !input.classList.contains('masked') : input.type !== 'password';
}
function setReveal(input, visible) {
  if (input.tagName === 'TEXTAREA') input.classList.toggle('masked', !visible);
  else input.type = visible ? 'text' : 'password';
  const btn = document.querySelector(`[data-reveal="${input.id}"]`);
  if (btn) {
    btn.querySelector('use').setAttribute('href', visible ? '#i-eye-off' : '#i-eye');
    btn.dataset.i18nAria = visible ? 'hide' : 'show';
    btn.setAttribute('aria-label', t(btn.dataset.i18nAria));
  }
}

const SECRET_INPUTS = ['password', 'cardCvv', 'cardPin', 'sysPass', 'noteContent'];
function clearEditor() {
  editorSnapshot = '';
  discardArmed = false;
  $('entryForm').reset();
  SECRET_INPUTS.forEach(id => { $(id).value = ''; setReveal($(id), false); });
  $('entryForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  setMsg($('cardNumberHelp'), null);
  $('cardBrand').classList.add('hidden');
  disarmDelete();
  editing = null;
}

// Single-line inputs strip CR/LF. Keep an imported multiline secret until replaced.
function originalMultilineSecret() {
  if (!editing) return '';
  const value = vault.find(e => e.id === editing)?.password;
  return /[\r\n]/.test(value) ? value : '';
}

function edit(entry = null) {
  clearEditor();
  editing = entry?.id ?? null;
  const kind = entry ? kindOf(entry) : (KINDS.includes(filter) ? filter : 'site');
  form = {
    kind,
    platform: kind === 'site' && entry ? (entry.platform ?? 'X') : 'X',
    auth: entry?.authType ?? 'bearer',
    cardType: CARD_TYPES.some(c => c.id === entry?.cardType) ? entry.cardType : 'payment',
    sysType: SYS_TYPES.some(s => s.id === entry?.sysType) ? entry.sysType : 'server'
  };
  const v = (field, fallback = '') => (entry && entry[field] != null ? String(entry[field]) : fallback);
  $('accountName').value = v('name');
  $('notes').value = v('notes');
  if (kind === 'site' || kind === 'mcp') {
    $('username').value = v('username');
    $('password').value = originalMultilineSecret() ? '' : v('password');
  }
  suggestedUrl = !entry && kind === 'site';
  $('loginUrl').value = (kind === 'site' || kind === 'mcp') && entry ? v('url') : (kind === 'site' ? platformOf(form.platform).url : '');
  if (kind === 'card') {
    $('cardHolder').value = v('holder');
    $('cardNumber').value = form.cardType === 'payment' ? groupDigits(digitsOf(v('number'))) : v('number');
    $('cardExpiry').value = v('expiry');
    $('cardCvv').value = v('cvv');
    $('cardPin').value = v('pin');
    $('cardIssuer').value = v('issuer');
  }
  if (kind === 'system') {
    $('sysHost').value = v('host');
    $('sysPort').value = v('port');
    $('sysUser').value = v('username');
    $('sysPass').value = originalMultilineSecret() ? '' : v('password');
  }
  if (kind === 'note') $('noteContent').value = v('content');
  renderPlatformChips();
  renderTypeChips();
  setKind(kind);
  setAuth(form.auth);
  $('kindPicker').classList.toggle('hidden', !!entry);
  $('deleteBtn').classList.toggle('hidden', !entry);
  show('editorView');
  $('entryForm').scrollTop = 0;
  $('accountName').focus();
  discardArmed = false;
  editorSnapshot = editorState();
}

function editorState() {
  return JSON.stringify([form, ...[...$('entryForm').querySelectorAll('input, textarea')].map(i => i.value)]);
}

function backToVault() {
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

// 按类型读取并校验表单；返回条目，或在出错时返回 null
function readEntry() {
  const k = form.kind;
  const line = id => cleanLine($(id).value).trim();
  const name = line('accountName');
  if (!name) return invalid($('accountName'), 'errName') && null;
  const entry = { id: editing ?? crypto.randomUUID(), kind: k, name };
  const notes = cleanText($('notes').value).trim();

  if (k === 'site' || k === 'mcp') {
    const mcp = k === 'mcp';
    const username = line('username');
    const password = $('password').value || originalMultilineSecret();
    if (!mcp && !username) return invalid($('username'), 'errUser') && null;
    if (!password) return invalid($('password'), mcp ? 'errKey' : 'errPass') && null;
    let url;
    try { url = validUrl($('loginUrl').value.trim()); } catch (e) { return invalid($('loginUrl'), '!' + e.message) && null; }
    return Object.assign(entry, { platform: mcp ? 'MCP' : form.platform, username, password, url, notes, authType: mcp ? form.auth : undefined });
  }

  if (k === 'card') {
    const ct = form.cardType;
    let number = line('cardNumber');
    if (!number) return invalid($('cardNumber'), 'errNumber') && null;
    if (ct === 'payment') {
      number = digitsOf(number);
      if (!/^\d{12,19}$/.test(number)) return invalid($('cardNumber'), 'errCardNumber') && null;
    }
    const expiry = line('cardExpiry');
    if (ct === 'payment' && expiry && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) return invalid($('cardExpiry'), 'errExpiry') && null;
    const cvv = ct === 'payment' ? $('cardCvv').value.trim() : '';
    if (cvv && !/^\d{3,4}$/.test(cvv)) return invalid($('cardCvv'), 'errCvv') && null;
    const pin = ct === 'payment' || ct === 'membership' ? $('cardPin').value.trim() : '';
    if (pin && !/^\d{4,12}$/.test(pin)) return invalid($('cardPin'), 'errPin') && null;
    return Object.assign(entry, { cardType: ct, holder: line('cardHolder'), number, expiry, cvv, pin, issuer: line('cardIssuer'), notes });
  }

  if (k === 'system') {
    const st = form.sysType;
    const host = line('sysHost');
    if (!host) return invalid($('sysHost'), st === 'wifi' ? 'errSsid' : 'errHost') && null;
    let port = '';
    if (!['computer', 'wifi'].includes(st) && $('sysPort').value.trim()) {
      port = Number($('sysPort').value.trim());
      if (!Number.isInteger(port) || port < 1 || port > 65535) return invalid($('sysPort'), 'errPort') && null;
    }
    const password = $('sysPass').value || originalMultilineSecret();
    if (!password) return invalid($('sysPass'), 'errPass') && null;
    return Object.assign(entry, { sysType: st, host, port, username: st === 'wifi' ? '' : line('sysUser'), password, notes });
  }

  const content = cleanText($('noteContent').value);
  if (!content.trim()) return invalid($('noteContent'), 'errContent') && null;
  return Object.assign(entry, { content });
}

async function submitEntry(event) {
  event.preventDefault();
  $('entryForm').querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  const entry = readEntry();
  if (!entry) return;
  if (!editing && vault.length >= KS_MAX_ENTRIES) return toast(t('tooMany'), 'error');
  const isNew = !vault.some(e => e.id === entry.id);
  const next = isNew ? [...vault, entry] : vault.map(e => e.id === entry.id ? entry : e);
  await saveEditor(next, isNew ? 'saved' : 'updated', 'saveFailed');
}

async function saveEditor(next, message, failure) {
  const btn = $('saveBtn');
  if (!key || btn.disabled) return;
  const revision = viewRevision;
  const active = () => revision === viewRevision && currentView === 'editorView';
  setBusy(btn, true);
  $('deleteBtn').disabled = true;
  $('entryForm').inert = true;
  try {
    await save(next, active);
    if (!active()) return;
    toast(t(message));
    backToVault();
  } catch {
    if (active()) toast(t(failure), 'error');
  } finally {
    setBusy(btn, false);
    $('entryForm').inert = false;
    $('deleteBtn').disabled = false;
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
  disarmDelete();
  await saveEditor(vault.filter(e => e.id !== editing), 'deleted', 'deleteFailed');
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
  const btn = $('changeBtn');
  if (btn.disabled || !key) return;
  const password = next.value, previous = cur.value;
  if (strength(password).level < 2) return invalid(next, 'errNewWeak');
  if (password !== confirmEl.value) return invalid(confirmEl, 'errNewMismatch');
  const session = key, revision = viewRevision;
  const active = () => viewRevision === revision && currentView === 'changeView';
  const fields = [cur, next, confirmEl];
  fields.forEach(field => { field.readOnly = true; });
  setBusy(btn, true);
  try {
    try { await openVault(previous); } catch { if (active()) invalid(cur, 'errCurWrong'); return; }
    if (!active() || key !== session) return;
    const replacement = await newMasterKey(password);
    if (!active() || key !== session) return;
    await save(vault, active, replacement, password);
    if (!active()) return;
    toast(t('masterUpdated'));
    openSettings();
  } catch {
    if (active()) toast(t('updateFailed'), 'error');
  } finally {
    fields.forEach(field => { field.readOnly = false; });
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
  const active = actionGuard();
  if (!active() || btn.disabled || currentView !== 'exportView') return;
  const password = pw.value;
  setBusy(btn, true);
  try {
    await saving.catch(() => {});
    if (!active()) return;
    const { vault: stored } = await chrome.storage.local.get('vault');
    if (!active()) return;
    if (stored?.iv !== knownIv) return lock('changedElsewhere');
    let verified;
    try { verified = await decryptBlob(stored, password); }
    catch { if (active()) invalid(pw, 'errCurWrong'); return; }
    if (!active()) return;
    const now = new Date();
    const vaultId = await vaultIdOf(stored.salt);
    if (!active()) return;
    const payload = {
      format: KS_FORMAT,
      formatVersion: KS_FORMAT_VERSION,
      app: 'Media POPUP',
      appVersion: chrome.runtime.getManifest?.().version ?? '',
      exportedAt: now.toISOString(),
      vaultId,
      vault: { version: stored.version, kdf: stored.kdf, salt: stored.salt, iv: stored.iv, data: stored.data }
    };
    const json = JSON.stringify(payload);
    if (verified.entries.length > KS_MAX_ENTRIES) return toast(t('tooMany'), 'error');
    if (enc.encode(json).length > KS_MAX_BYTES) return toast(t('errTooLarge'), 'error');
    const name = keystoreFileName(now, vaultId);
    // 用 data: URL 而非 blob: URL，弹窗在“另存为”对话框出现时关闭也不会让下载失效
    const a = el('a', { href: 'data:application/json;charset=utf-8,' + encodeURIComponent(json), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    pw.value = '';
    toast(t('exported', { file: name }));
  } catch {
    if (active()) toast(t('exportFailed'), 'error');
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
  if ($('importBtn').disabled && importFile) return;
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
  importFile = null;
  disarmImport();
  setMsg($('fileInfo'), null);
  const file = $('ksFile').files[0];
  $('fileInfo').classList.remove('error');
  if (!file) { resetImport(); return; }
  $('fileName').textContent = file.name;
  delete $('fileName').dataset.msg;
  if (file.size > KS_MAX_BYTES) return fileError('errTooLarge');
  let obj;
  const selected = () => currentView === 'importView' && $('ksFile').files[0] === file;
  try { obj = JSON.parse(await file.text()); } catch { if (selected()) fileError('errBadFile'); return; }
  if (!selected()) return;
  const v = obj?.vault;
  if (obj?.format !== KS_FORMAT || obj.formatVersion !== KS_FORMAT_VERSION || !v || typeof v !== 'object' ||
      ![1, 2, 3].includes(v.version) || !['salt', 'iv', 'data'].every(f => typeof v[f] === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(v[f]))) {
    return fileError('errBadFile');
  }
  const when = new Date(typeof obj.exportedAt === 'string' ? obj.exportedAt : NaN);
  const date = isNaN(when) ? '?' : when.toLocaleString(currentLang, { dateStyle: 'medium', timeStyle: 'short' });
  const app = `Media POPUP ${typeof obj.appVersion === 'string' ? obj.appVersion.slice(0, 20) : ''}`.trim();
  importFile = { blob: { version: v.version, kdf: v.kdf, salt: v.salt, iv: v.iv, data: v.data } };
  setMsg($('fileInfo'), 'fileInfo', { date, app, kdf: kdfLabel(v) });
  $('importPw').focus();
}

// 清洗导入的条目：按类型只保留已知字段，限制长度，丢弃不合格条目
const KNOWN_PLATFORMS = new Set(PLATFORMS.map(p => p.id));
function uniqueIds(entries) {
  const seen = new Set();
  return entries.map(entry => {
    let id = entry.id;
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || seen.has(id)) {
      do { id = crypto.randomUUID(); } while (seen.has(id));
    }
    seen.add(id);
    return id === entry.id ? entry : { ...entry, id };
  });
}

function sanitizeEntries(list) {
  const out = [];
  let invalidCount = 0;
  const str = (v, max) => cleanLine(v).slice(0, max);
  const multi = (v, max) => cleanText(v).slice(0, max).trim();
  const secret = (v, max) => (typeof v === 'string' && v.length <= max ? v : '');
  for (const e of list.slice(0, KS_MAX_ENTRIES)) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) { invalidCount++; continue; }
    const kind = kindOf(e);
    const base = { id: e.id, kind, name: str(e.name, 80).trim() };
    let entry = null;
    try {
      if (kind === 'site' || kind === 'mcp') {
        entry = {
          ...base,
          platform: kind === 'mcp' ? 'MCP' : (KNOWN_PLATFORMS.has(e.platform) ? e.platform : '其他'),
          username: str(e.username, 200).trim(),
          password: secret(e.password, KS_MAX_BYTES),
          url: validUrl(cleanLine(e.url)),
          notes: multi(e.notes, 500),
          authType: kind === 'mcp' ? (e.authType === 'x-api-key' ? 'x-api-key' : 'bearer') : undefined
        };
        if (!entry.password || (kind === 'site' && !entry.username)) entry = null;
      } else if (kind === 'card') {
        const cardType = CARD_TYPES.some(c => c.id === e.cardType) ? e.cardType : 'other';
        entry = {
          ...base, cardType,
          holder: str(e.holder, 100).trim(),
          number: str(e.number, 64).trim(),
          expiry: str(e.expiry, 20).trim(),
          cvv: cardType === 'payment' ? secret(e.cvv, 8) : '',
          pin: cardType === 'payment' || cardType === 'membership' ? secret(e.pin, 16) : '',
          issuer: str(e.issuer, 80).trim(),
          notes: multi(e.notes, 500)
        };
        if (!entry.number) entry = null;
      } else if (kind === 'system') {
        const sysType = SYS_TYPES.some(s => s.id === e.sysType) ? e.sysType : 'other';
        entry = {
          ...base, sysType,
          host: str(e.host, 255).trim(),
          port: !['computer', 'wifi'].includes(sysType) && Number.isInteger(e.port) && e.port >= 1 && e.port <= 65535 ? e.port : '',
          username: sysType === 'wifi' ? '' : str(e.username, 200).trim(),
          password: secret(e.password, KS_MAX_BYTES),
          notes: multi(e.notes, 500)
        };
        if (!entry.host || !entry.password) entry = null;
      } else {
        const content = cleanText(secret(e.content, 10000));
        entry = content.trim() ? { ...base, content } : null;
      }
    } catch { entry = null; }
    if (!entry || !entry.name) { invalidCount++; continue; }
    out.push(entry);
  }
  invalidCount += Math.max(0, list.length - KS_MAX_ENTRIES);
  return { entries: uniqueIds(out), invalidCount };
}

const ENTRY_FIELDS = ['platform', 'name', 'username', 'password', 'url', 'notes', 'authType', 'cardType', 'holder', 'number', 'expiry', 'cvv', 'pin', 'issuer', 'sysType', 'host', 'port', 'content'];
// Array encoding keeps embedded delimiters and empty fields unambiguous.
const entrySignature = e => JSON.stringify([kindOf(e), ...ENTRY_FIELDS.map(k => String(e[k] ?? ''))]);

function mergeEntries(existing, incoming) {
  const next = [...existing];
  const ids = new Set(existing.map(e => e.id));
  const seen = new Set(existing.map(entrySignature));
  for (const entry of incoming) {
    const signature = entrySignature(entry);
    if (seen.has(signature)) continue;
    seen.add(signature);
    let id = entry.id;
    while (ids.has(id)) id = crypto.randomUUID();
    next.push(id === entry.id ? entry : { ...entry, id });
    ids.add(id);
  }
  return next;
}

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
  if (btn.disabled || !key || currentView !== 'importView') return;
  const file = importFile, session = key, replace = importMode === 'replace';
  const active = () => key === session && file === importFile && currentView === 'importView';
  if (replace && !btn.classList.contains('armed')) {
    btn.classList.add('armed', 'danger');
    btn.querySelector('span').dataset.i18n = 'replaceConfirm';
    btn.querySelector('span').textContent = t('replaceConfirm');
    importArmTimer = setTimeout(disarmImport, 4000);
    return;
  }
  clearTimeout(importArmTimer);
  setBusy(btn, true);
  const controls = document.querySelectorAll('#ksFile, [data-import-mode]');
  controls.forEach(el => { el.disabled = true; });
  try {
    let opened;
    try { opened = await decryptBlob(file.blob, pw.value); }
    catch { if (active()) invalid(pw, 'errKsPassword'); return; }
    if (!active()) return;
    if (opened.entries.length > KS_MAX_ENTRIES) return toast(t('tooMany'), 'error');
    const { entries, invalidCount } = sanitizeEntries(opened.entries);
    if (!entries.length) { toast(t('errEmpty'), 'error'); return; }
    let next = entries, added = 0, skipped = 0;
    if (replace) {
      // Only ID repairs are allowed to change existing fields during replacement.
      if (invalidCount || entries.some((entry, i) => Object.entries(opened.entries[i]).some(
        ([field, value]) => field !== 'id' && value !== entry[field]
      ))) return toast(t('lossyBackup'), 'error');
      added = entries.length;
    } else {
      next = mergeEntries(vault, entries);
      added = next.length - vault.length;
      skipped = entries.length - added;
    }
    if (next.length > KS_MAX_ENTRIES) return toast(t('tooMany'), 'error');
    if (added > 0) {
      try { await save(next, active); }
      catch { if (active()) toast(t('importFailed'), 'error'); return; }
      if (!active()) {
        if (key === session) lock('changedElsewhere');
        return;
      }
    }
    pw.value = '';
    importFile = null;
    let msg = replace ? t('importReplaced', { n: added }) : t('importDone', { added, skipped });
    if (invalidCount) msg += t('importInvalid', { n: invalidCount });
    filter = 'all';
    renderLimit = PAGE_SIZE;
    $('search').value = '';
    render();
    show('vaultView');
    toast(msg);
  } finally {
    controls.forEach(el => { el.disabled = false; });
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
  infoCache = new WeakMap();
  $('langCode').textContent = LANGS.find(l => l.id === currentLang)?.short ?? '';
  updateStatus();
  if (key) render();
  if (currentView === 'editorView') { renderPlatformChips(); renderTypeChips(); applyKindLabels(); updateCardBrand(); }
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
    setReveal(input, !isRevealed(input));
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
  if (btn.disabled) return;
  const password = input.value;
  if (!password) { input.focus(); return; }
  input.readOnly = true;
  label.dataset.i18n = 'unlocking';
  setBusy(btn, true, t('unlocking'));
  try {
    const opened = await openVault(password);
    const { vault: current } = await chrome.storage.local.get('vault');
    if (current?.iv !== opened.iv) { lock('changedElsewhere'); return; }
    vault = uniqueIds(opened.entries); key = opened.key; salt = opened.salt; keyInfo = opened.keyInfo; knownIv = opened.iv;
    let upgraded = null;
    if (opened.needsUpgrade) {
      label.dataset.i18n = 'upgrading';
      label.textContent = t('upgrading');
      upgraded = await upgradeVault(password);
      if (!key) return;
    }
    input.value = '';
    setReveal(input, false);
    enterVault();
    if (upgraded === true) toast(t('upgraded'));
    else if (upgraded === false) toast(t('upgradeFailed'), 'error');
  } catch {
    if (key) lock();
    input.setAttribute('aria-invalid', 'true');
    setMsg($('unlockError'), 'unlockError');
    input.select();
  } finally {
    input.readOnly = false;
    label.dataset.i18n = 'unlock';
    setBusy(btn, false, t('unlock'));
  }
});

$('lockBtn').addEventListener('click', () => lock('locked'));
$('settingsBtn').addEventListener('click', () => {
  if (canLeaveEditor('settingsView')) openSettings();
});
for (const event of ['input', 'click']) {
  $('entryForm').addEventListener(event, () => {
    discardArmed = false;
    disarmDelete();
  });
}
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
$('search').addEventListener('input', () => {
  renderLimit = PAGE_SIZE;
  clearTimeout(searchTimer);
  if (vault.length > 300) searchTimer = setTimeout(render, 120);
  else render();
});
$('search').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  clearTimeout(searchTimer);
  render();
  if (visibleEntries().length !== 1) return;
  $('list').querySelector('.pill')?.click();
});
document.querySelectorAll('#kindPicker [data-kind]').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));
$('loginUrl').addEventListener('input', () => { suggestedUrl = false; });
document.querySelectorAll('[data-auth]').forEach(b => b.addEventListener('click', () => setAuth(b.dataset.auth)));
document.querySelectorAll('[data-gen]').forEach(b => b.addEventListener('click', () => {
  const input = $(b.dataset.gen);
  input.value = generatePassword();
  setReveal(input, true);
  toast(t('generated'));
}));
$('cardNumber').addEventListener('input', updateCardBrand);
$('cardNumber').addEventListener('blur', () => {
  const d = digitsOf($('cardNumber').value);
  if (form.cardType === 'payment' && /^\d{12,19}$/.test(d)) $('cardNumber').value = groupDigits(d);
});
$('cardExpiry').addEventListener('blur', () => {
  const m = $('cardExpiry').value.trim().match(/^(\d{1,2})\s*[\/\-.]?\s*(\d{2})$/);
  if (form.cardType === 'payment' && m) $('cardExpiry').value = `${m[1].padStart(2, '0')}/${m[2]}`;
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
