'use strict';

/* 界面文案。新增语言：在 LANGS 和 DICT 中各加一项即可。 */
const LANGS = [
  { id: 'zh-CN', native: '简体中文', short: '简' },
  { id: 'zh-TW', native: '繁體中文', short: '繁' },
  { id: 'en', native: 'English', short: 'EN' }
];

const DICT = {
  'zh-CN': {
    appName: '媒体账户保险箱',
    statusLocked: '已锁定', statusOpen: '已解锁 · 本机加密', statusNew: '尚未创建',
    language: '语言', followSystem: '跟随系统', theme: '外观', toggleTheme: '切换亮色 / 黑色主题',
    themeLight: '经典亮色', themeDark: '经典黑色',
    themeLightDesc: '白底黑字，适合白天和明亮环境', themeDarkDesc: '纯黑底色，夜间更护眼',
    settings: '设置', lockNow: '立即锁定', back: '返回', accounts: '账户', show: '显示', hide: '隐藏',
    setupTitle: '建一个只属于你的保险箱',
    setupSub: '账户密码和 MCP 密钥都用主密码在本机加密，不上传、不同步。主密码遗失后无法找回。',
    masterPassword: '主密码', masterPhNew: '至少 9 个字符，建议用一句话', confirmAgain: '再次输入',
    meterHint: '长度越长越安全，可混合大小写、数字和符号。', meterShort: '还差 {n} 个字符', meterRepeat: '重复字符太多',
    meter1: '太弱', meter2: '一般', meter3: '较强', meter4: '很强',
    match: '两次输入一致', mismatch: '两次输入不一致',
    createVault: '创建保险箱', errMasterWeak: '主密码至少 9 个字符，且不要全是重复字符', errMismatch: '两次输入的主密码不一致',
    vaultExists: '已存在保险箱，请解锁', vaultCreated: '保险箱已创建', createFailed: '创建失败，请重试',
    welcome: '欢迎回来', unlockSub: '输入主密码解锁。关闭此窗口后会自动重新上锁。',
    unlock: '解锁', unlocking: '正在解锁', unlockError: '主密码不正确，或保险箱数据已损坏',
    locked: '已锁定', idleLocked: '闲置 {n} 分钟，已自动锁定',
    searchPh: '搜索名称、账号、备注', addAccount: '添加账户',
    tabAll: '全部', tabSite: '网站账户', tabMcp: 'MCP 服务',
    emptyTitle: '保险箱还是空的', emptySub: '添加第一个媒体账户或 MCP 服务。',
    noMatch: '没有匹配的结果', noMatchSub: '换个关键词，或切换上方分类。',
    showDetails: '展开详情', copyUrl: '复制服务地址', copyKey: '复制 API Key', copyConfig: '复制配置',
    copyConfigTitle: '复制 mcpServers JSON 配置', signIn: '登录', signInTitle: '打开 {host} 并自动填写', opening: '打开中…',
    copyUser: '复制账号', copyPass: '复制密码',
    dLoginPage: '登录页', dAddress: '地址', dAuth: '认证', dNotes: '备注', authXKeyHeader: 'X-API-Key 请求头', editThis: '编辑此项 →',
    copied: '{label}已复制', lblLogin: '账号', lblPassword: '密码', lblUrl: '服务地址', lblKey: 'API Key', lblConfig: 'AI 客户端配置',
    copyFailed: '复制失败，请检查剪贴板权限', notGranted: '未授权该网站，无法自动登录', openFailed: '无法打开登录页',
    loginOpened: '已打开 {host}，正在自动填写', loginFailed: '自动登录失败', badEntry: '登录资料无效',
    urlInvalid: '网址格式不正确', urlHttps: '仅支持 https:// 开头的网址', urlCreds: '网址中不能包含用户名或密码',
    editorAdd: '添加账户', editorEdit: '编辑账户', kindSite: '网站账户', kindMcp: 'MCP 服务', kindLabel: '类型',
    platform: '平台', platformOther: '其他', pWeibo: '微博', pRed: '小红书',
    name: '名称', namePhSite: '例如：品牌主账号', namePhMcp: '例如：内容分析 MCP',
    username: '登录账号', usernameMcp: '服务标识（可选）', usernamePh: '邮箱、手机号或用户名', usernamePhMcp: '例如：内容分析服务',
    password: '密码', apiKey: 'API Key', passwordPh: '网站账户密码', apiKeyPh: '服务的 API Key', generate: '生成强密码',
    loginUrl: '登录页网址', mcpUrl: 'MCP 服务地址',
    urlHintSite: '仅支持 HTTPS。自动登录时会请求该网站的访问权限。',
    urlHintMcp: '使用 HTTPS 地址；复制配置后粘贴到支持远程 MCP 的 AI 客户端。',
    authType: '认证方式', notes: '备注', optional: '可选', notesPh: '用途、文档地址或接入说明',
    delete: '删除', deleteConfirm: '再点一次确认', saveNew: '加密保存', saveEdit: '保存修改',
    errName: '请填写名称', errUser: '请填写登录账号', errPass: '请填写密码', errKey: '请填写 API Key',
    saved: '已加密保存', updated: '修改已保存', saveFailed: '保存失败，请重试', deleted: '已删除', deleteFailed: '删除失败，请重试',
    generated: '已生成 20 位随机密码',
    secSecurity: '安全', secPrefs: '偏好', secAbout: '关于',
    changeMaster: '更改主密码', navChangeMaster: '更改主密码', sites: '已授权网站', autoLock: '自动锁定', minutes: '{n} 分钟',
    sitesCount: '{n} 个', version: '版本', encryption: '加密方式',
    aboutNote: '数据仅保存在本机。主密码经 Argon2id（64 MiB 内存、3 轮）派生密钥，再用 AES-256-GCM 加密。',
    changedElsewhere: '保险箱已在其他窗口中修改，请重新解锁', upgrading: '正在升级加密', upgraded: '已升级为 Argon2id 加密', upgradeFailed: '加密升级未完成，数据保持原样，下次解锁时重试',
    curMaster: '当前主密码', newMaster: '新主密码', confirmNew: '再次输入新主密码',
    changeHint: '更新后，所有账户会用新主密码重新加密。旧主密码将立即失效。', updateMaster: '更新主密码',
    errNewWeak: '新主密码至少 9 个字符', errNewMismatch: '两次输入的新主密码不一致', errCurWrong: '当前主密码不正确',
    masterUpdated: '主密码已更新', updateFailed: '更新失败，请重试',
    sitesHint: '点击“登录”时授予的网站权限会一直保留。不再使用的网站建议撤销，下次登录时会重新询问。',
    noSites: '暂无已授权网站', revoke: '撤销', revokeAll: '撤销全部网站授权', revoked: '已撤销', revokedAll: '已撤销全部网站授权', revokeFailed: '撤销失败',
    autoLockHint: '无操作超过所选时间后自动锁定。关闭窗口时总会立即锁定。',
    languageHint: '默认跟随浏览器的界面语言。', themeHint: '也可以点击右上角的按钮快速切换。',
    langChanged: '已切换为简体中文', themeChanged: '已切换为{name}',
    secBackup: '备份', exportKs: '导出 Keystore 文件', importKs: '导入 Keystore 文件', navExport: '导出 Keystore', navImport: '导入 Keystore',
    exportHint: 'Keystore 文件包含全部账户，仍由主密码加密。没有主密码无法读取，但请妥善保管，不要发给他人。',
    vaultId: '保险箱标识', exportPwHelp: '输入当前主密码以确认导出。恢复时需要用同一个主密码。', exportBtn: '导出文件',
    exported: '已导出 {file}', exportFailed: '导出失败，请重试',
    importHint: '从 Keystore 文件恢复或合并账户。导入的账户会用当前主密码重新加密保存。',
    importTabHint: '浏览器的文件选择窗口会关闭扩展弹窗，所以导入需要在新标签页中进行。',
    openInTab: '在新标签页中导入', ksFileLabel: 'Keystore 文件', chooseFile: '选择文件', noFile: '尚未选择文件',
    fileInfo: '导出于 {date} · {app} · {kdf}',
    ksPassword: 'Keystore 的主密码', ksPasswordHelp: '导出这个文件时使用的主密码，可能与当前主密码不同。',
    importMode: '导入方式', modeMerge: '合并', modeReplace: '替换全部',
    mergeHelp: '保留现有账户，只添加文件中没有重复的账户。', replaceHelp: '删除当前所有账户，换成文件中的账户。此操作无法撤销。',
    importBtn: '导入', replaceConfirm: '再点一次，替换全部账户',
    importDone: '已导入 {added} 个账户，跳过 {skipped} 个重复项', importReplaced: '已用文件中的 {n} 个账户替换', importInvalid: '；另有 {n} 个无效条目被忽略',
    errNoFile: '请先选择 Keystore 文件', errBadFile: '这不是有效的 Media POPUP Keystore 文件', errTooLarge: '文件超过 10 MB，无法导入',
    errKsPassword: 'Keystore 主密码不正确，或文件已损坏', errEmpty: '文件中没有可导入的账户', importFailed: '导入失败，现有数据未改变'
  },

  'zh-TW': {
    appName: '媒體帳戶保險箱',
    statusLocked: '已鎖定', statusOpen: '已解鎖 · 本機加密', statusNew: '尚未建立',
    language: '語言', followSystem: '跟隨系統', theme: '外觀', toggleTheme: '切換亮色 / 黑色主題',
    themeLight: '經典亮色', themeDark: '經典黑色',
    themeLightDesc: '白底黑字，適合白天和明亮環境', themeDarkDesc: '純黑底色，夜間更舒適',
    settings: '設定', lockNow: '立即鎖定', back: '返回', accounts: '帳戶', show: '顯示', hide: '隱藏',
    setupTitle: '建立只屬於你的保險箱',
    setupSub: '帳戶密碼和 MCP 金鑰都以主密碼在本機加密，不上傳、不同步。主密碼遺失後無法找回。',
    masterPassword: '主密碼', masterPhNew: '至少 9 個字元，建議用一句話', confirmAgain: '再次輸入',
    meterHint: '長度越長越安全，可混合大小寫、數字和符號。', meterShort: '還差 {n} 個字元', meterRepeat: '重複字元太多',
    meter1: '太弱', meter2: '普通', meter3: '較強', meter4: '很強',
    match: '兩次輸入一致', mismatch: '兩次輸入不一致',
    createVault: '建立保險箱', errMasterWeak: '主密碼至少 9 個字元，且不要全是重複字元', errMismatch: '兩次輸入的主密碼不一致',
    vaultExists: '已存在保險箱，請解鎖', vaultCreated: '保險箱已建立', createFailed: '建立失敗，請重試',
    welcome: '歡迎回來', unlockSub: '輸入主密碼解鎖。關閉此視窗後會自動重新上鎖。',
    unlock: '解鎖', unlocking: '正在解鎖', unlockError: '主密碼不正確，或保險箱資料已損毀',
    locked: '已鎖定', idleLocked: '閒置 {n} 分鐘，已自動鎖定',
    searchPh: '搜尋名稱、帳號、備註', addAccount: '新增帳戶',
    tabAll: '全部', tabSite: '網站帳戶', tabMcp: 'MCP 服務',
    emptyTitle: '保險箱還是空的', emptySub: '新增第一個媒體帳戶或 MCP 服務。',
    noMatch: '沒有符合的結果', noMatchSub: '換個關鍵字，或切換上方分類。',
    showDetails: '展開詳情', copyUrl: '複製服務位址', copyKey: '複製 API Key', copyConfig: '複製設定',
    copyConfigTitle: '複製 mcpServers JSON 設定', signIn: '登入', signInTitle: '開啟 {host} 並自動填入', opening: '開啟中…',
    copyUser: '複製帳號', copyPass: '複製密碼',
    dLoginPage: '登入頁', dAddress: '位址', dAuth: '驗證', dNotes: '備註', authXKeyHeader: 'X-API-Key 標頭', editThis: '編輯此項 →',
    copied: '{label}已複製', lblLogin: '帳號', lblPassword: '密碼', lblUrl: '服務位址', lblKey: 'API Key', lblConfig: 'AI 用戶端設定',
    copyFailed: '複製失敗，請檢查剪貼簿權限', notGranted: '未授權該網站，無法自動登入', openFailed: '無法開啟登入頁',
    loginOpened: '已開啟 {host}，正在自動填入', loginFailed: '自動登入失敗', badEntry: '登入資料無效',
    urlInvalid: '網址格式不正確', urlHttps: '僅支援 https:// 開頭的網址', urlCreds: '網址中不能包含使用者名稱或密碼',
    editorAdd: '新增帳戶', editorEdit: '編輯帳戶', kindSite: '網站帳戶', kindMcp: 'MCP 服務', kindLabel: '類型',
    platform: '平台', platformOther: '其他', pWeibo: '微博', pRed: '小紅書',
    name: '名稱', namePhSite: '例如：品牌主帳號', namePhMcp: '例如：內容分析 MCP',
    username: '登入帳號', usernameMcp: '服務識別（選填）', usernamePh: '電子郵件、手機號碼或使用者名稱', usernamePhMcp: '例如：內容分析服務',
    password: '密碼', apiKey: 'API Key', passwordPh: '網站帳戶密碼', apiKeyPh: '服務的 API Key', generate: '產生高強度密碼',
    loginUrl: '登入頁網址', mcpUrl: 'MCP 服務位址',
    urlHintSite: '僅支援 HTTPS。自動登入時會請求該網站的存取權限。',
    urlHintMcp: '使用 HTTPS 位址；複製設定後貼到支援遠端 MCP 的 AI 用戶端。',
    authType: '驗證方式', notes: '備註', optional: '選填', notesPh: '用途、文件位址或串接說明',
    delete: '刪除', deleteConfirm: '再按一次確認', saveNew: '加密儲存', saveEdit: '儲存變更',
    errName: '請填寫名稱', errUser: '請填寫登入帳號', errPass: '請填寫密碼', errKey: '請填寫 API Key',
    saved: '已加密儲存', updated: '變更已儲存', saveFailed: '儲存失敗，請重試', deleted: '已刪除', deleteFailed: '刪除失敗，請重試',
    generated: '已產生 20 位隨機密碼',
    secSecurity: '安全', secPrefs: '偏好設定', secAbout: '關於',
    changeMaster: '變更主密碼', navChangeMaster: '變更主密碼', sites: '已授權網站', autoLock: '自動鎖定', minutes: '{n} 分鐘',
    sitesCount: '{n} 個', version: '版本', encryption: '加密方式',
    aboutNote: '資料僅儲存在本機。主密碼經 Argon2id（64 MiB 記憶體、3 輪）衍生金鑰，再以 AES-256-GCM 加密。',
    changedElsewhere: '保險箱已在其他視窗中修改，請重新解鎖', upgrading: '正在升級加密', upgraded: '已升級為 Argon2id 加密', upgradeFailed: '加密升級未完成，資料維持原樣，下次解鎖時重試',
    curMaster: '目前主密碼', newMaster: '新主密碼', confirmNew: '再次輸入新主密碼',
    changeHint: '更新後，所有帳戶會以新主密碼重新加密。舊主密碼將立即失效。', updateMaster: '更新主密碼',
    errNewWeak: '新主密碼至少 9 個字元', errNewMismatch: '兩次輸入的新主密碼不一致', errCurWrong: '目前主密碼不正確',
    masterUpdated: '主密碼已更新', updateFailed: '更新失敗，請重試',
    sitesHint: '按下「登入」時授予的網站權限會一直保留。不再使用的網站建議撤銷，下次登入時會重新詢問。',
    noSites: '尚無已授權網站', revoke: '撤銷', revokeAll: '撤銷全部網站授權', revoked: '已撤銷', revokedAll: '已撤銷全部網站授權', revokeFailed: '撤銷失敗',
    autoLockHint: '無操作超過所選時間後自動鎖定。關閉視窗時一律立即鎖定。',
    languageHint: '預設跟隨瀏覽器的介面語言。', themeHint: '也可以按右上角的按鈕快速切換。',
    langChanged: '已切換為繁體中文', themeChanged: '已切換為{name}',
    secBackup: '備份', exportKs: '匯出 Keystore 檔案', importKs: '匯入 Keystore 檔案', navExport: '匯出 Keystore', navImport: '匯入 Keystore',
    exportHint: 'Keystore 檔案包含全部帳戶，仍以主密碼加密。沒有主密碼無法讀取，但請妥善保管，不要傳給他人。',
    vaultId: '保險箱識別碼', exportPwHelp: '輸入目前的主密碼以確認匯出。還原時需要使用同一個主密碼。', exportBtn: '匯出檔案',
    exported: '已匯出 {file}', exportFailed: '匯出失敗，請重試',
    importHint: '從 Keystore 檔案還原或合併帳戶。匯入的帳戶會以目前的主密碼重新加密儲存。',
    importTabHint: '瀏覽器的檔案選擇視窗會關閉擴充功能彈出視窗，所以匯入需要在新分頁中進行。',
    openInTab: '在新分頁中匯入', ksFileLabel: 'Keystore 檔案', chooseFile: '選擇檔案', noFile: '尚未選擇檔案',
    fileInfo: '匯出於 {date} · {app} · {kdf}',
    ksPassword: 'Keystore 的主密碼', ksPasswordHelp: '匯出這個檔案時使用的主密碼，可能與目前的主密碼不同。',
    importMode: '匯入方式', modeMerge: '合併', modeReplace: '全部取代',
    mergeHelp: '保留現有帳戶，只新增檔案中未重複的帳戶。', replaceHelp: '刪除目前所有帳戶，換成檔案中的帳戶。此操作無法復原。',
    importBtn: '匯入', replaceConfirm: '再按一次，取代全部帳戶',
    importDone: '已匯入 {added} 個帳戶，略過 {skipped} 個重複項目', importReplaced: '已用檔案中的 {n} 個帳戶取代', importInvalid: '；另有 {n} 個無效項目已忽略',
    errNoFile: '請先選擇 Keystore 檔案', errBadFile: '這不是有效的 Media POPUP Keystore 檔案', errTooLarge: '檔案超過 10 MB，無法匯入',
    errKsPassword: 'Keystore 主密碼不正確，或檔案已損毀', errEmpty: '檔案中沒有可匯入的帳戶', importFailed: '匯入失敗，現有資料未變更'
  },

  en: {
    appName: 'Media POPUP',
    statusLocked: 'Locked', statusOpen: 'Unlocked · Encrypted locally', statusNew: 'Not set up',
    language: 'Language', followSystem: 'System default', theme: 'Appearance', toggleTheme: 'Switch light / black theme',
    themeLight: 'Classic Light', themeDark: 'Classic Black',
    themeLightDesc: 'Black on white, for daytime and bright rooms', themeDarkDesc: 'True black, easier on the eyes at night',
    settings: 'Settings', lockNow: 'Lock now', back: 'Back', accounts: 'Accounts', show: 'Show', hide: 'Hide',
    setupTitle: 'Create your private vault',
    setupSub: 'Passwords and MCP keys are encrypted on this device with your master password. Nothing is uploaded or synced, and a lost master password can’t be recovered.',
    masterPassword: 'Master password', masterPhNew: 'At least 9 characters — a phrase works well', confirmAgain: 'Confirm',
    meterHint: 'Longer is stronger. Mix cases, numbers and symbols.', meterShort: '{n} more characters needed', meterRepeat: 'Too many repeated characters',
    meter1: 'Weak', meter2: 'Fair', meter3: 'Strong', meter4: 'Very strong',
    match: 'Passwords match', mismatch: 'Passwords don’t match',
    createVault: 'Create vault', errMasterWeak: 'Use at least 9 characters, not all the same', errMismatch: 'The passwords don’t match',
    vaultExists: 'A vault already exists. Please unlock it.', vaultCreated: 'Vault created', createFailed: 'Couldn’t create the vault. Try again.',
    welcome: 'Welcome back', unlockSub: 'Enter your master password. The vault locks again when this window closes.',
    unlock: 'Unlock', unlocking: 'Unlocking', unlockError: 'Wrong master password, or the vault data is damaged',
    locked: 'Locked', idleLocked: 'Locked after {n} min of inactivity',
    searchPh: 'Search name, login, notes', addAccount: 'Add account',
    tabAll: 'All', tabSite: 'Websites', tabMcp: 'MCP',
    emptyTitle: 'Your vault is empty', emptySub: 'Add your first media account or MCP service.',
    noMatch: 'No matches', noMatchSub: 'Try another keyword or category.',
    showDetails: 'Show details', copyUrl: 'Copy server URL', copyKey: 'Copy API key', copyConfig: 'Copy config',
    copyConfigTitle: 'Copy mcpServers JSON', signIn: 'Sign in', signInTitle: 'Open {host} and fill in', opening: 'Opening…',
    copyUser: 'Copy login', copyPass: 'Copy password',
    dLoginPage: 'Sign-in', dAddress: 'URL', dAuth: 'Auth', dNotes: 'Notes', authXKeyHeader: 'X-API-Key header', editThis: 'Edit →',
    copied: '{label} copied', lblLogin: 'Login', lblPassword: 'Password', lblUrl: 'Server URL', lblKey: 'API key', lblConfig: 'AI client config',
    copyFailed: 'Couldn’t copy. Check clipboard permission.', notGranted: 'Site access not granted', openFailed: 'Couldn’t open the sign-in page',
    loginOpened: 'Opened {host}, filling in…', loginFailed: 'Auto sign-in failed', badEntry: 'Invalid sign-in details',
    urlInvalid: 'That URL isn’t valid', urlHttps: 'Only https:// URLs are supported', urlCreds: 'The URL can’t contain a username or password',
    editorAdd: 'Add account', editorEdit: 'Edit account', kindSite: 'Website', kindMcp: 'MCP service', kindLabel: 'Type',
    platform: 'Platform', platformOther: 'Other', pWeibo: 'Weibo', pRed: 'RED',
    name: 'Name', namePhSite: 'e.g. Brand main account', namePhMcp: 'e.g. Analytics MCP',
    username: 'Login', usernameMcp: 'Service ID (optional)', usernamePh: 'Email, phone or username', usernamePhMcp: 'e.g. analytics-service',
    password: 'Password', apiKey: 'API key', passwordPh: 'Account password', apiKeyPh: 'Service API key', generate: 'Generate strong password',
    loginUrl: 'Sign-in URL', mcpUrl: 'MCP server URL',
    urlHintSite: 'HTTPS only. Signing in will ask for access to this site.',
    urlHintMcp: 'HTTPS only. Paste the copied config into an AI client that supports remote MCP.',
    authType: 'Authentication', notes: 'Notes', optional: 'optional', notesPh: 'Purpose, docs link or setup notes',
    delete: 'Delete', deleteConfirm: 'Click again to confirm', saveNew: 'Save encrypted', saveEdit: 'Save changes',
    errName: 'Enter a name', errUser: 'Enter the login', errPass: 'Enter the password', errKey: 'Enter the API key',
    saved: 'Saved and encrypted', updated: 'Changes saved', saveFailed: 'Couldn’t save. Try again.', deleted: 'Deleted', deleteFailed: 'Couldn’t delete. Try again.',
    generated: 'Generated a 20-character password',
    secSecurity: 'Security', secPrefs: 'Preferences', secAbout: 'About',
    changeMaster: 'Change master password', navChangeMaster: 'Master password', sites: 'Site access', autoLock: 'Auto-lock', minutes: '{n} min',
    sitesCount: '{n}', version: 'Version', encryption: 'Encryption',
    aboutNote: 'Data stays on this device. Your master password is stretched with Argon2id (64 MiB, 3 passes), then the vault is encrypted with AES-256-GCM.',
    changedElsewhere: 'The vault was changed in another window. Unlock again to continue.', upgrading: 'Upgrading encryption', upgraded: 'Upgraded to Argon2id encryption', upgradeFailed: 'Upgrade didn’t finish. Your data is unchanged; it will retry next unlock.',
    curMaster: 'Current master password', newMaster: 'New master password', confirmNew: 'Confirm new password',
    changeHint: 'All accounts will be re-encrypted with the new password. The old one stops working immediately.', updateMaster: 'Update password',
    errNewWeak: 'Use at least 9 characters', errNewMismatch: 'The new passwords don’t match', errCurWrong: 'The current password is incorrect',
    masterUpdated: 'Master password updated', updateFailed: 'Couldn’t update. Try again.',
    sitesHint: 'Access you grant when signing in stays until you revoke it. Revoke sites you no longer use — you’ll be asked again next time.',
    noSites: 'No sites have access', revoke: 'Revoke', revokeAll: 'Revoke all site access', revoked: 'Revoked', revokedAll: 'Access revoked for all sites', revokeFailed: 'Couldn’t revoke',
    autoLockHint: 'Locks after this much inactivity. Closing the window always locks immediately.',
    languageHint: 'By default this follows your browser’s language.', themeHint: 'You can also switch with the button at the top right.',
    langChanged: 'Switched to English', themeChanged: 'Switched to {name}',
    secBackup: 'Backup', exportKs: 'Export keystore file', importKs: 'Import keystore file', navExport: 'Export keystore', navImport: 'Import keystore',
    exportHint: 'The keystore file holds all your accounts, still encrypted with your master password. It can’t be read without that password, but keep it somewhere safe and don’t send it to anyone.',
    vaultId: 'Vault ID', exportPwHelp: 'Enter your current master password to confirm. You’ll need the same password to restore this file.', exportBtn: 'Export file',
    exported: 'Exported {file}', exportFailed: 'Couldn’t export. Try again.',
    importHint: 'Restore or merge accounts from a keystore file. Imported accounts are re-encrypted with your current master password.',
    importTabHint: 'The browser’s file picker closes extension popups, so importing happens in a new tab.',
    openInTab: 'Import in a new tab', ksFileLabel: 'Keystore file', chooseFile: 'Choose file', noFile: 'No file selected',
    fileInfo: 'Exported {date} · {app} · {kdf}',
    ksPassword: 'Keystore master password', ksPasswordHelp: 'The master password in use when this file was exported. It may differ from your current one.',
    importMode: 'Import mode', modeMerge: 'Merge', modeReplace: 'Replace all',
    mergeHelp: 'Keep your current accounts and add the ones from the file that aren’t already here.', replaceHelp: 'Delete all current accounts and use the ones from the file instead. This can’t be undone.',
    importBtn: 'Import', replaceConfirm: 'Click again to replace all accounts',
    importDone: 'Import complete: {added} added, {skipped} skipped as duplicates', importReplaced: 'Vault replaced with the file’s accounts ({n})', importInvalid: '; invalid entries ignored: {n}',
    errNoFile: 'Choose a keystore file first', errBadFile: 'This isn’t a valid Media POPUP keystore file', errTooLarge: 'The file is larger than 10 MB',
    errKsPassword: 'Wrong keystore password, or the file is damaged', errEmpty: 'The file has no accounts to import', importFailed: 'Import failed. Your current data is unchanged.'
  }
};

const PREF_LANG = 'mv.lang';
let currentLang = 'zh-CN';

function systemLang() {
  const raw = ((globalThis.chrome?.i18n?.getUILanguage?.()) || navigator.language || 'en').toLowerCase();
  if (raw.startsWith('zh')) return /tw|hk|mo|hant/.test(raw) ? 'zh-TW' : 'zh-CN';
  return LANGS.some(l => l.id === raw) ? raw : (LANGS.find(l => raw.startsWith(l.id + '-'))?.id || 'en');
}
function langPref() {
  let v = 'auto';
  try { v = localStorage.getItem(PREF_LANG) || 'auto'; } catch {}
  return v === 'auto' || LANGS.some(l => l.id === v) ? v : 'auto';
}
function resolveLang() {
  const p = langPref();
  return p === 'auto' ? systemLang() : p;
}
function t(key, params) {
  let s = DICT[currentLang]?.[key] ?? DICT.en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
// 把 data-i18n* 属性应用到静态 DOM
function applyI18n(root = document) {
  document.documentElement.lang = currentLang;
  document.title = t('appName');
  root.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(n => { n.placeholder = t(n.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach(n => { n.title = t(n.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach(n => { n.setAttribute('aria-label', t(n.dataset.i18nAria)); });
}
function setLangPref(value) {
  try { value === 'auto' ? localStorage.removeItem(PREF_LANG) : localStorage.setItem(PREF_LANG, value); } catch {}
  currentLang = resolveLang();
  applyI18n();
}
currentLang = resolveLang();
