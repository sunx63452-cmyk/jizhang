// =========================================================
// app.js —— 记账本的全部功能
// 读写数据、切换页面、记账、显示明细和统计、导入导出备份，都在这里
// =========================================================

// 'use strict' 打开“严格模式”：一些容易写错的写法会直接报错，方便发现问题
'use strict';

// ---------------------------------------------------------
// 1. 常量：固定不变的设置
// ---------------------------------------------------------

// 数据在 localStorage 里存放时用的名字（钥匙）。
// 加上 jizhang 前缀，是因为同一个网站（比如 xxx.github.io）下的所有网页共用一个 localStorage，避免和别的项目撞名
const STORAGE_KEY = 'jizhang-data';

// 支出的分类列表，按这个顺序显示成按钮。
// 想增加分类就在这里加一项（再到下面 CATEGORY_ICONS 配个图标），页面上的按钮和统计会自动跟着变。
// 注意：已经用过的分类名字不要改、不要删，否则以前记的账读取时会提示“分类不认识”
const CATEGORIES = [
  '买菜',          // 超市、菜市场
  '餐饮',          // 在外面吃饭、外卖
  '零食饮料',      // 奶茶、咖啡、零食
  '交通',
  '日用品',
  '洗衣',          // 洗衣房、自助洗衣机、烘干、洗衣液
  '服饰美容',      // 衣服鞋包、化妆护肤、理发
  '医疗健康',      // 看病、药店、医保
  '学习',          // 书本文具、课程、学费、打印
  '娱乐',
  '旅行',          // 机票火车票、酒店、景点
  '通讯网费',      // 手机套餐、宽带、会员订阅
  '数码电器',      // 手机电脑、耳机、小家电
  '人情礼物',      // 送礼、红包、请客
  '转账',          // 转给别人的钱：给家人、还朋友钱、微信转账
  '房租/固定支出',
  '其他',
];

// 收入的分类列表（记一笔时切到“收入”才会显示这些按钮）。
// 名字不能和上面支出的分类重复，规则和支出分类一样：用过的名字不要改、不要删
const INCOME_CATEGORIES = [
  '转账收入',      // 别人转给我的钱：家人给的生活费、朋友还钱、微信收款
  '红包',          // 微信红包、节日红包
];

// 每个分类对应的小图标（只是为了好看，不影响数据）
const CATEGORY_ICONS = {
  '买菜': '🛒',
  '餐饮': '🍜',
  '零食饮料': '🧋',
  '交通': '🚇',
  '日用品': '🧴',
  '洗衣': '🧺',
  '服饰美容': '👗',
  '医疗健康': '💊',
  '学习': '📚',
  '娱乐': '🎬',
  '旅行': '✈️',
  '通讯网费': '📱',
  '数码电器': '💻',
  '人情礼物': '🎁',
  '转账': '💸',
  '房租/固定支出': '🏠',
  '其他': '📦',
  // 收入的分类
  '转账收入': '💰',
  '红包': '🧧',
};

// 每条记录是“支出”还是“收入”：记录里的 type 字段存的就是 'expense' 或 'income'。
// 下面是两种类型在表单上显示的文字
const TYPE_TEXT = {
  expense: { name: '支出', paymentLabel: '付款方式', paymentMissing: '请选择付款方式', notePlaceholder: '比如：超市买菜' },
  income: { name: '收入', paymentLabel: '收到哪里', paymentMissing: '请选择钱收到了哪里', notePlaceholder: '比如：妈妈转的生活费' },
};
const TYPE_CODES = Object.keys(TYPE_TEXT); // ['expense', 'income']

// 付款方式列表（排在第一个的会是默认选中的）。
// 记收入时也用这个列表，意思变成“钱收到了哪个账户”
const PAYMENTS = ['SG银行卡', '微信支付', 'VISA卡'];

// 需要算预算的那张卡：SG（法国兴业银行）的卡
const BANK_CARD = 'SG银行卡';

// 旧版本用过的付款方式名字 → 现在的名字。
// 读取旧数据或旧备份时会自动换成新名字，这样以前记的账不会因为“名字不认识”而导入失败
const OLD_PAYMENT_NAMES = {
  '法国银行卡': 'SG银行卡',
  '信用卡': 'VISA卡',
  '中国银行秀隽卡副卡': 'VISA卡', // 中行那张卡后来改名叫“VISA卡”
  '微信': '微信支付',
};

// 币种：每笔记录都记下是欧元还是人民币。
// 两种钱分开统计、分开加总，不混在一起；汇率只用来显示“约合多少欧元”作参考
const CURRENCIES = {
  EUR: { symbol: '€', name: '欧元' },
  CNY: { symbol: '¥', name: '人民币' },
};
const CURRENCY_CODES = Object.keys(CURRENCIES); // ['EUR', 'CNY']

// 汇率从哪里获取：Frankfurter 提供的欧洲央行每日参考汇率（免费、不用注册）。
// 返回的内容长这样：{"date":"2026-12-09","rates":{"CNY":7.2617}}，意思是 1 欧元 = 7.2617 人民币
const RATE_URL = 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CNY';
// 汇率在 localStorage 里存放的名字（它只是缓存，不放进备份文件）
const RATE_KEY = 'jizhang-rate';
// 汇率超过 6 小时就重新获取一次（毫秒：6 小时 × 60 分 × 60 秒 × 1000）
const RATE_MAX_AGE = 6 * 60 * 60 * 1000;

// ---- AI 智能录入（用 Anthropic 的 Claude 识别一句话或图片）----
// 密钥在 localStorage 里存放的名字。它单独存放，不放进备份文件
const AI_KEY_STORAGE = 'jizhang-ai-key';
// Claude 接口的网址
const AI_URL = 'https://api.anthropic.com/v1/messages';
// 用哪个模型：Claude Opus 5.5 最聪明。想更便宜可以改成 'claude-haiku-5-5'（便宜很多，但更容易认错）
const AI_MODEL = 'claude-opus-5-5';
// 接口版本号（Anthropic 规定每次请求都要写）
const AI_API_VERSION = '2026-10-21';
// 最多等 AI 多久（毫秒）：90 秒
const AI_TIMEOUT = 90 * 1000;
// 图片发送前缩小到长边不超过多少像素：省流量、省钱，账单上的字也还看得清
const AI_IMAGE_MAX_SIDE = 1800;
// AI 可能拿不准的字段，以及显示给用户看的名字
const AI_UNSURE_NAMES = {
  type: '支出还是收入',
  amount: '金额',
  currency: '币种',
  date: '日期',
  category: '分类',
  payment: '账户',
};
const AI_UNSURE_FIELDS = Object.keys(AI_UNSURE_NAMES);

// 告诉 AI 每个分类是什么意思（新加的分类在这里补一句说明，AI 会认得更准）
const AI_CATEGORY_HINTS = {
  '买菜': '超市、菜市场买的食材和日常食品',
  '餐饮': '在外面吃饭、外卖、食堂',
  '零食饮料': '奶茶、咖啡、零食、饮料',
  '交通': '地铁、公交、火车、打车、加油、共享单车',
  '日用品': '纸巾、清洁用品、洗护用品等生活杂货',
  '洗衣': '洗衣房、自助洗衣机、烘干、洗衣液',
  '服饰美容': '衣服鞋包、化妆护肤、理发',
  '医疗健康': '看病、药店、医保、体检',
  '学习': '书本文具、课程、学费、打印',
  '娱乐': '电影、游戏、演出、运动健身',
  '旅行': '机票火车票、酒店、景点门票',
  '通讯网费': '手机套餐、宽带、会员订阅',
  '数码电器': '手机电脑、耳机、小家电',
  '人情礼物': '送礼、给别人发红包、请客',
  '转账': '转给别人的钱：给家人、还朋友钱、微信转账给别人',
  '房租/固定支出': '房租、水电燃气、保险等每月固定的钱',
  '其他': '以上都不合适时',
  '转账收入': '别人转给我的钱：家人给的生活费、朋友还钱、微信收款、退款',
  '红包': '收到的微信红包、节日红包',
};

// 告诉 AI 每个账户是什么
const AI_PAYMENT_HINTS = {
  'SG银行卡': '法国兴业银行（Société Générale）的借记卡，欧元账户；在法国刷卡、Apple Pay、CB 卡付款最常用',
  '微信支付': '微信付款、微信转账、微信红包，多数是人民币',
  'VISA卡': '中国银行的 VISA 信用卡副卡；提到 VISA、中行、信用卡时用它',
};

// 每个页面的标题
const PAGE_TITLES = {
  add: '记一笔',
  list: '明细',
  stats: '统计',
  settings: '设置',
};

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

// 把数字显示成金额：欧元 1234.5 → “€1,234.50”，人民币 88 → “¥88.00”
const moneyFormatters = {
  EUR: new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'EUR' }),
  CNY: new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }),
};

// ---------------------------------------------------------
// 2. 页面元素：先把后面要反复用的元素找出来存好
// ---------------------------------------------------------
const els = {
  pageTitle: document.getElementById('page-title'),
  // 记一笔
  form: document.getElementById('record-form'),
  amount: document.getElementById('amount'),
  currencySymbol: document.getElementById('currency-symbol'),
  amountHint: document.getElementById('amount-hint'),
  date: document.getElementById('date'),
  note: document.getElementById('note'),
  categoryOptions: document.getElementById('category-options'),
  paymentOptions: document.getElementById('payment-options'),
  paymentLabel: document.getElementById('payment-label'),
  formError: document.getElementById('form-error'),
  submitBtn: document.getElementById('submit-btn'),
  cancelBtn: document.getElementById('cancel-btn'),
  addSummary: document.getElementById('add-summary'),
  // 记一笔页的 AI 卡片
  aiCard: document.getElementById('ai-card'),
  aiBridge: document.getElementById('ai-bridge'),
  aiCopyBtn: document.getElementById('ai-copy-btn'),
  aiPromptText: document.getElementById('ai-prompt-text'),
  aiReply: document.getElementById('ai-reply'),
  aiReadBtn: document.getElementById('ai-read-btn'),
  aiSetupBtn: document.getElementById('ai-setup-btn'),
  aiPanel: document.getElementById('ai-panel'),
  aiText: document.getElementById('ai-text'),
  aiFile: document.getElementById('ai-file'),
  aiPhotoBtn: document.getElementById('ai-photo-btn'),
  aiPreview: document.getElementById('ai-preview'),
  aiPreviewImg: document.getElementById('ai-preview-img'),
  aiRemoveImage: document.getElementById('ai-remove-image'),
  aiBtn: document.getElementById('ai-btn'),
  aiStatus: document.getElementById('ai-status'),
  aiResults: document.getElementById('ai-results'),
  // 明细
  listContainer: document.getElementById('list-container'),
  // 统计
  statsTotalLabel: document.getElementById('stats-total-label'),
  statsTotal: document.getElementById('stats-total'),
  statsCount: document.getElementById('stats-count'),
  statsCny: document.getElementById('stats-cny'),
  byCategory: document.getElementById('by-category'),
  byPayment: document.getElementById('by-payment'),
  incomeTitle: document.getElementById('income-title'),
  incomeBody: document.getElementById('income-body'),
  bankTitle: document.getElementById('bank-title'),
  bankBody: document.getElementById('bank-body'),
  // 设置
  syncCard: document.getElementById('sync-card'),
  syncLogin: document.getElementById('sync-login'),
  syncEmail: document.getElementById('sync-email'),
  syncPassword: document.getElementById('sync-password'),
  syncError: document.getElementById('sync-error'),
  syncLoginBtn: document.getElementById('sync-login-btn'),
  syncRegisterBtn: document.getElementById('sync-register-btn'),
  syncResetBtn: document.getElementById('sync-reset-btn'),
  syncInfo: document.getElementById('sync-info'),
  syncUserEmail: document.getElementById('sync-user-email'),
  syncStatus: document.getElementById('sync-status'),
  syncLogoutBtn: document.getElementById('sync-logout-btn'),
  syncLogoutClearBtn: document.getElementById('sync-logout-clear-btn'),
  syncBadge: document.getElementById('sync-badge'),
  backupSyncNote: document.getElementById('backup-sync-note'),
  settingsForm: document.getElementById('settings-form'),
  aiKeyForm: document.getElementById('ai-key-form'),
  aiKey: document.getElementById('ai-key'),
  aiKeyStatus: document.getElementById('ai-key-status'),
  aiKeyError: document.getElementById('ai-key-error'),
  aiKeyDelete: document.getElementById('ai-key-delete'),
  bankStart: document.getElementById('bank-start'),
  bankEnd: document.getElementById('bank-end'),
  bankEndHint: document.getElementById('bank-end-hint'),
  bankQuick: document.getElementById('bank-quick'),
  bankInitial: document.getElementById('bank-initial'),
  settingsError: document.getElementById('settings-error'),
  recordCount: document.getElementById('record-count'),
  rateText: document.getElementById('rate-text'),
  rateBtn: document.getElementById('rate-btn'),
  exportBtn: document.getElementById('export-btn'),
  shareBtn: document.getElementById('share-btn'),
  importBtn: document.getElementById('import-btn'),
  importFile: document.getElementById('import-file'),
  // 其他
  toast: document.getElementById('toast'),
  updateBanner: document.getElementById('update-banner'),
  updateBtn: document.getElementById('update-btn'),
  appVersion: document.getElementById('app-version'),
};

// ---------------------------------------------------------
// 3. 工具函数：各处都会用到的小功能
// ---------------------------------------------------------

// 数字补零：5 → "05"
function pad2(n) {
  return String(n).padStart(2, '0');
}

// 把日期对象变成 "2026-12-09" 这样的文字。
// 注意用的是手机本地时间（getFullYear 等），不是世界标准时间，
// 否则在法国半夜 0 点到 1 点之间记账，日期会变成前一天
function dateToString(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// 今天的日期文字，比如 "2026-12-09"
function todayString() {
  return dateToString(new Date());
}

// 从日期文字里取出月份："2026-12-09" → "2026-12"
function monthKey(dateStr) {
  return dateStr.slice(0, 7);
}

// 月份加减：shiftMonth("2026-12", 1) → "2027-01"
function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1); // JavaScript 会自动处理跨年
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

// 检查一段文字是不是 "2026-12-09" 这样的日期格式
function isDateString(text) {
  return typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text);
}

// 日期文字变成日期对象："2026-12-09" → 2026年12月9日（本地时间）
function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// 日期显示成完整中文："2027-12-08" → "2027年12月8日"
function formatFullDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

// 月份显示成中文："2026-12" → "2026年12月"
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return `${y}年${m}月`;
}

// 日期显示成中文："2026-12-09" → "12月9日 周三（今天）"
function formatDayLabel(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  let label = `${m}月${d}日 ${weekday}`;

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateStr === todayString()) label += '（今天）';
  else if (dateStr === dateToString(yesterday)) label += '（昨天）';
  return label;
}

// 日期显示成“12月9日”（不带年份，用在汇率说明里）
function shortDate(dateStr) {
  const [, m, d] = dateStr.split('-').map(Number); // 开头的逗号表示“年份不要”
  return `${m}月${d}日`;
}

// 显示金额。currency 是 'EUR'（欧元，默认）或 'CNY'（人民币）
function formatMoney(amount, currency = 'EUR') {
  return moneyFormatters[currency].format(amount);
}

// 显示欧元金额（预算这类只有欧元的地方用）
function formatEuro(amount) {
  return formatMoney(amount, 'EUR');
}

// 金额换成“分”（整数）。
// 电脑算小数会有误差（比如 0.1 + 0.2 = 0.30000000000000004），
// 所以加总时先换成整数的“分”来加，最后再除以 100
function toCents(amount) {
  return Math.round(amount * 100);
}

// 把一组记录里某一种钱的金额加起来。
// sumAmount(记录, 'EUR') 只加欧元的，sumAmount(记录, 'CNY') 只加人民币的
function sumAmount(records, currency) {
  let cents = 0;
  records.forEach((r) => {
    if (r.currency === currency) cents += toCents(r.amount);
  });
  return cents / 100;
}

// 把一组记录按币种分别加总，显示成 “€12.50 + ¥88.00”。
// 哪种钱是 0 就不显示；两种都是 0 时显示 “€0.00”
function formatTotals(records) {
  const parts = [];
  CURRENCY_CODES.forEach((cur) => {
    const total = sumAmount(records, cur);
    if (total > 0) parts.push(formatMoney(total, cur));
  });
  return parts.length > 0 ? parts.join(' + ') : formatEuro(0);
}

// 这笔记录是不是收入（旧记录没有 type，一律当作支出）
function isIncome(r) {
  return r.type === 'income';
}

// 从一组记录里只挑出支出 / 只挑出收入
function expensesOf(records) {
  return records.filter((r) => !isIncome(r));
}
function incomesOf(records) {
  return records.filter(isIncome);
}

// 支出用支出的分类，收入用收入的分类
function categoriesOf(type) {
  return type === 'income' ? INCOME_CATEGORIES : CATEGORIES;
}

// 把用户输入的文字变成金额数字。
// 支持 "12.5"、"12,50"（法式逗号）、"1 200"（带空格）。
// allowZero 为 true 时允许 0（设置初始金额时用）。
// 输入不对时返回 null
function parseMoney(text, allowZero = false) {
  const cleaned = String(text).trim().replace(/\s/g, '').replace(',', '.');
  // 正则表达式：一串数字，后面可以有小数点加 1~2 位小数
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n === 0 && !allowZero) return null;
  return n;
}

// 生成一个不重复的编号，用来区分每一笔记录（时间 + 随机数）
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// 创建一个页面元素的小帮手：el('div', 'card', '你好') → <div class="card">你好</div>
// 文字一律用 textContent 放进去，而不是 innerHTML：
// 这样就算备注或导入的文件里写了网页代码，也只会被当成普通文字显示，不会被执行
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// 屏幕下方弹出一个小提示，2 秒后自动消失
let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2000);
}

// ---------------------------------------------------------
// 4. 数据：读取、检查、保存
// ---------------------------------------------------------
// 全部数据长这样（导出的备份文件也是这个样子）：
// {
//   version: 1,
//   records: [ { id, type, amount, currency, date, category, payment, note, createdAt }, ... ],
//   （type 是 'expense' 支出 或 'income' 收入；
//    amount 是这笔钱原本的金额，currency 说明它是欧元 'EUR' 还是人民币 'CNY'；
//    payment 对支出来说是“付款方式”，对收入来说是“钱收到了哪里”）
//   settings: { bankStart: "2026-12-09", bankEnd: "2027-06-30", bankInitial: 12000 }
//   （SG 银行卡预算：从 bankStart 到 bankEnd 这段时间，卡里准备花 bankInitial 欧元）
// }

// 一份空白数据
function createEmptyData() {
  return {
    version: 1,
    records: [],
    settings: { bankStart: todayString(), bankEnd: bankEndDate(todayString()), bankInitial: 0 },
  };
}

// 检查一笔记录是否完整、正确，并整理成标准格式。
// 有问题就“抛出错误”（throw），错误信息会显示给用户看
function normalizeRecord(r, index, usedIds) {
  const where = `第 ${index + 1} 条记录`;
  if (!r || typeof r !== 'object') throw new Error(`${where}格式不对`);

  const amount = Number(r.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error(`${where}的金额不对`);
  if (!isDateString(r.date)) throw new Error(`${where}的日期不对`);
  // 旧版本只能记支出，记录里没有 type，所以没有就当作支出
  const type = r.type === undefined ? 'expense' : r.type;
  if (!TYPE_CODES.includes(type)) throw new Error(`${where}的类型“${r.type}”不认识`);
  // 支出只能用支出的分类，收入只能用收入的分类
  if (!categoriesOf(type).includes(r.category)) {
    throw new Error(`${where}的分类“${r.category}”不认识（这是一笔${TYPE_TEXT[type].name}）`);
  }
  // 如果是旧名字，先换成新名字（|| 的意思是：左边没有结果就用右边的）
  const payment = OLD_PAYMENT_NAMES[r.payment] || r.payment;
  if (!PAYMENTS.includes(payment)) throw new Error(`${where}的付款方式“${r.payment}”不认识`);
  // 旧版本的记录没有币种，那时只能记欧元，所以没有就当作欧元
  const currency = r.currency === undefined ? 'EUR' : r.currency;
  if (!CURRENCY_CODES.includes(currency)) throw new Error(`${where}的币种“${r.currency}”不认识`);

  // 编号缺失或重复时，重新发一个新编号
  let id = typeof r.id === 'string' && r.id ? r.id : makeId();
  if (usedIds.has(id)) id = makeId();
  usedIds.add(id);

  return {
    id,
    type,
    amount: toCents(amount) / 100, // 只保留两位小数
    currency,
    date: r.date,
    category: r.category,
    payment,
    note: typeof r.note === 'string' ? r.note.slice(0, 100) : '',
    createdAt: Number.isFinite(r.createdAt) ? r.createdAt : Date.now(),
  };
}

// 检查整份数据（读取本地数据和导入备份时都会用）
function normalizeData(obj) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.records)) {
    throw new Error('文件格式不对：里面没有记账记录（records）');
  }
  const usedIds = new Set();
  const records = obj.records.map((r, i) => normalizeRecord(r, i, usedIds));

  const s = obj.settings || {};
  // 预算开始日期。旧版本存的是“年份”（bankYear），没有开始日期，这时就用今天
  const bankStart = isDateString(s.bankStart) ? s.bankStart : todayString();
  const settings = {
    bankStart,
    // 结束日期。第 14 版以前只能整整一年，没存结束日期，这时就按一年算（和以前一样）
    bankEnd: validBankEnd(bankStart, s.bankEnd),
    bankInitial: Number.isFinite(s.bankInitial) && s.bankInitial >= 0 ? s.bankInitial : 0,
  };
  return { version: 1, records, settings };
}

// 从 localStorage 读取数据。第一次打开时没有数据，就返回空白数据
function loadData() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
    if (!text) return createEmptyData();
    return normalizeData(JSON.parse(text)); // JSON.parse：把文字变回 JavaScript 对象
  } catch (err) {
    console.error('读取数据失败', err);
    // 数据坏了：先把原来的内容另存一份，免得接下来保存时被覆盖、彻底找不回
    if (text) {
      try {
        localStorage.setItem(STORAGE_KEY + '-broken', text);
      } catch (e) {
        // 连另存都失败就算了
      }
    }
    alert('读取保存的数据时出错了，已从空白开始。如果有备份文件，可以去“设置”里导入。');
    return createEmptyData();
  }
}

// 把数据存进 localStorage（JSON.stringify：把对象变成文字，因为 localStorage 只能存文字）
function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.error('保存失败', err);
    alert('保存失败：浏览器不允许存储数据（可能开了无痕模式，或者存储空间满了）。');
    return false;
  }
}

// ---------- 汇率 ----------

// 读取上次存下的汇率。没有或者坏了就返回 null
function loadRate() {
  try {
    const info = JSON.parse(localStorage.getItem(RATE_KEY));
    if (info && Number.isFinite(info.rate) && info.rate > 0 && isDateString(info.date)) return info;
  } catch (err) {
    // 读不出来就当作没有
  }
  return null;
}

// 联网获取最新汇率。成功返回 true，失败返回 false（失败时继续用上次的汇率）。
// async / await：联网要等一会儿，await 表示“等结果回来再往下走”，等的时候页面照常能用
async function fetchRate() {
  let ok = false;
  try {
    // cache: 'no-cache'：让浏览器每次都去问一下有没有新汇率，而不是直接用旧的缓存
    const response = await fetch(RATE_URL, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`服务器返回 ${response.status}`);
    const json = await response.json();
    const rate = json && json.rates ? json.rates.CNY : undefined;
    if (!Number.isFinite(rate) || rate <= 0 || !isDateString(json.date)) {
      throw new Error('汇率数据格式不对');
    }
    rateInfo = { rate, date: json.date, fetchedAt: Date.now() };
    try {
      localStorage.setItem(RATE_KEY, JSON.stringify(rateInfo));
    } catch (e) {
      // 存不进去也没关系，这次还能用
    }
    ok = true;
  } catch (err) {
    console.warn('获取汇率失败，继续用上次的汇率', err);
  }
  // 不管成功失败，都把用到汇率的地方重新画一下
  renderAmountHint();
  renderStats();
  renderRateText();
  return ok;
}

// 汇率是不是太旧了（或者根本没有），需要重新获取
function rateIsStale() {
  return !rateInfo || Date.now() - rateInfo.fetchedAt > RATE_MAX_AGE;
}

// 人民币约合多少欧元。还没有汇率时返回 null
function toEuroApprox(cny) {
  if (!rateInfo) return null;
  return Math.round((cny / rateInfo.rate) * 100) / 100;
}

// 汇率的简短说明，比如 “12月9日汇率 1€ = 7.26¥”
function rateShortText() {
  return `${shortDate(rateInfo.date)}汇率 1€ = ${rateInfo.rate.toFixed(2)}¥`;
}

// ---------------------------------------------------------
// 5. 程序运行时的“状态”
// ---------------------------------------------------------
let data = loadData();                         // 全部数据
let rateInfo = loadRate();                     // 汇率，比如 { rate: 7.2617, date: "2026-12-09", fetchedAt: … }；还没有时是 null
let currentMonth = monthKey(todayString());    // 明细和统计页正在看的月份，比如 "2026-12"
let editingId = null;                          // 正在修改的记录编号；null 表示在新增

// ---------------------------------------------------------
// 6. 页面切换
// ---------------------------------------------------------
function showPage(name) {
  // 给目标页面加上 active（显示），其他页面去掉 active（隐藏）
  document.querySelectorAll('.page').forEach((page) => {
    page.classList.toggle('active', page.id === 'page-' + name);
  });
  // 底部导航栏同样高亮当前这一项
  document.querySelectorAll('.tab').forEach((tab) => {
    const isCurrent = tab.dataset.page === name;
    tab.classList.toggle('active', isCurrent);
    if (isCurrent) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  els.pageTitle.textContent = name === 'add' && editingId ? '修改记录' : PAGE_TITLES[name];
  window.scrollTo(0, 0); // 回到页面顶部
}

// 数据有变化时，把所有页面都重新画一遍（数据量不大，这样最简单、也不会漏）
function renderAll() {
  renderAddSummary();
  renderList();
  renderStats();
  renderSettings();
}

// ---------------------------------------------------------
// 7. 记一笔
// ---------------------------------------------------------

// 根据列表生成一组单选按钮（分类、付款方式都用它）
function renderOptions(container, name, options) {
  container.innerHTML = '';
  options.forEach((option) => {
    const label = el('label', 'chip');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = option;
    // 看得见的按钮：有图标的（分类）把图标和文字分开放，再加上 chip-tile，
    // CSS 会把它排成“图标在上、文字在下”的小方块；没图标的（付款方式）就是普通的一行字
    const span = el('span');
    const icon = CATEGORY_ICONS[option];
    if (icon) {
      span.classList.add('chip-tile');
      span.append(el('span', 'chip-icon', icon), el('span', 'chip-text', option));
    } else {
      span.textContent = option;
    }
    label.append(input, span);
    // 名字太长（8 个字及以上）的按钮占满一整行，免得文字被挤成两行。现在的选项都没这么长，以后加长名字时会用上
    if (option.length >= 8) label.classList.add('chip-wide');
    container.append(label);
  });
}

// 读出某组单选按钮选中的值，没选就返回空文字
function getRadio(name) {
  const checked = els.form.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : '';
}

// 设置某组单选按钮选中哪一个；value 为空文字时全部取消
function setRadio(name, value) {
  els.form.querySelectorAll(`input[name="${name}"]`).forEach((input) => {
    input.checked = input.value === value;
  });
}

// 切换“支出 / 收入”：换成对应的分类按钮，再把“付款方式 / 收到哪里”等文字换掉。
// 分类按钮是重新生成的，所以原来选的分类会被清空
function applyType(type) {
  renderOptions(els.categoryOptions, 'category', categoriesOf(type));
  els.paymentLabel.textContent = TYPE_TEXT[type].paymentLabel;
  els.note.placeholder = TYPE_TEXT[type].notePlaceholder;
}

// 把表单恢复成“新增”的初始样子。
// 付款方式和币种不清空：连续记几笔时通常用的是同一种付款方式、同一种钱。
// “支出 / 收入”每次都切回支出：大部分时候记的是支出，免得不小心把支出记成收入
function resetForm() {
  editingId = null;
  els.amount.value = '';
  els.date.value = todayString();
  els.note.value = '';
  setRadio('type', 'expense');
  applyType('expense'); // 里面会重新生成分类按钮，分类也就清空了
  if (!getRadio('payment')) setRadio('payment', BANK_CARD);
  if (!getRadio('currency')) setRadio('currency', 'EUR');
  renderAmountHint();
  els.formError.textContent = '';
  els.submitBtn.textContent = '记一笔';
  els.cancelBtn.hidden = true;
  renderAiCard(); // 不在修改记录了，AI 卡片重新显示
  setAiStatus(''); // 上一次 AI 的提示（比如“已填到下面的表格里”）用不着了
  if (document.getElementById('page-add').classList.contains('active')) {
    els.pageTitle.textContent = PAGE_TITLES.add;
  }
}

// 点“记一笔 / 保存修改”时运行
function handleSubmit(event) {
  event.preventDefault(); // 阻止表单默认的“提交后刷新页面”

  const type = getRadio('type') || 'expense';
  const amount = parseMoney(els.amount.value);
  const currency = getRadio('currency') || 'EUR';
  const date = els.date.value;
  const category = getRadio('category');
  const payment = getRadio('payment');
  const note = els.note.value.trim();

  // 逐项检查，有问题就显示红字提示并停下（return）
  if (amount === null) {
    els.formError.textContent = '请输入正确的金额，比如 12.50 或 12,50';
    els.amount.focus();
    return;
  }
  if (!date) {
    els.formError.textContent = '请选择日期';
    return;
  }
  if (!category) {
    els.formError.textContent = '请选择分类';
    return;
  }
  if (!payment) {
    els.formError.textContent = TYPE_TEXT[type].paymentMissing;
    return;
  }

  if (editingId) {
    // 修改：找到原来那笔记录，把新内容填进去
    const record = data.records.find((r) => r.id === editingId);
    if (record) {
      Object.assign(record, { type, amount, currency, date, category, payment, note });
    }
    if (!saveData()) return;
    syncChanged({ upsert: [editingId] }); // 登录了同步的话，传到云端
    currentMonth = monthKey(date); // 明细页跳到这笔记录所在的月份
    resetForm();
    renderAll();
    showPage('list');
    showToast('已保存修改');
  } else {
    // 新增：在记录列表最后加一笔
    const newRecord = {
      id: makeId(),
      type,
      amount,
      currency,
      date,
      category,
      payment,
      note,
      createdAt: Date.now(),
    };
    data.records.push(newRecord);
    if (!saveData()) {
      data.records.pop(); // 没存进去就撤销，保持和手机里存的一致
      return;
    }
    syncChanged({ upsert: [newRecord.id] }); // 登录了同步的话，传到云端
    resetForm();
    renderAll();
    showToast(`已记下${type === 'income' ? '收入' : ''} ${formatMoney(amount, currency)}`);
  }
}

// 把一笔记录的内容填进表单（修改记录、AI 识别的结果都用它）
function fillForm(record) {
  const type = isIncome(record) ? 'income' : 'expense';
  setRadio('type', type);
  applyType(type); // 先换成对应的分类按钮，下面才能选中原来的分类
  els.amount.value = String(record.amount);
  setRadio('currency', record.currency);
  els.date.value = record.date;
  setRadio('category', record.category);
  setRadio('payment', record.payment);
  els.note.value = record.note;
  renderAmountHint();
  els.formError.textContent = '';
}

// 开始修改某一笔记录：把它的内容填进表单，然后切到“记一笔”页
function startEdit(id) {
  const record = data.records.find((r) => r.id === id);
  if (!record) return;
  editingId = id;
  fillForm(record);
  els.submitBtn.textContent = '保存修改';
  els.cancelBtn.hidden = false;
  renderAiCard(); // 修改记录时把 AI 卡片藏起来
  showPage('add');
}

// 金额输入框：把前面的符号换成当前币种（€ 或 ¥），
// 选人民币时，在下面显示“约合多少欧元”
function renderAmountHint() {
  const currency = getRadio('currency') || 'EUR';
  els.currencySymbol.textContent = CURRENCIES[currency].symbol;

  if (currency !== 'CNY') {
    els.amountHint.textContent = '';
    return;
  }
  if (!rateInfo) {
    els.amountHint.textContent = '汇率还没获取到，联网后会自动获取';
    return;
  }
  const amount = parseMoney(els.amount.value);
  els.amountHint.textContent = amount === null
    ? `按${rateShortText()}`
    : `≈ ${formatEuro(toEuroApprox(amount))}（${rateShortText()}）`;
}

// “记一笔”页下方的小结：今天和本月一共花了多少（欧元和人民币分开写）；
// 本月有收入时，再加上本月收入
function renderAddSummary() {
  const today = todayString();
  const thisMonth = monthKey(today);
  const todayRecords = data.records.filter((r) => r.date === today);
  const monthRecords = data.records.filter((r) => monthKey(r.date) === thisMonth);
  let text = `今天已花 ${formatTotals(expensesOf(todayRecords))} · 本月已花 ${formatTotals(expensesOf(monthRecords))}`;
  const monthIncomes = incomesOf(monthRecords);
  if (monthIncomes.length > 0) text += ` · 本月收入 ${formatTotals(monthIncomes)}`;
  els.addSummary.textContent = text;
}

// ---------------------------------------------------------
// 8. 明细列表
// ---------------------------------------------------------

// 取出某个月的全部记录
function recordsOfMonth(month) {
  return data.records.filter((r) => monthKey(r.date) === month);
}

// 更新两个页面顶部的月份文字
function updateMonthLabels() {
  document.querySelectorAll('.month-label').forEach((label) => {
    label.textContent = monthLabel(currentMonth);
  });
}

function renderList() {
  updateMonthLabels();
  const box = els.listContainer;
  box.innerHTML = ''; // 先清空，再重新画

  // 排序：日期新的在前；同一天里后记的在前
  const records = recordsOfMonth(currentMonth).sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  if (records.length === 0) {
    box.append(el('div', 'empty', '这个月还没有记录'));
    return;
  }

  // 按日期分组：{ "2026-12-09": [记录, 记录], "2026-12-08": [...] }
  // Map 会记住放进去的顺序，所以分组后仍然是日期新的在前
  const groups = new Map();
  records.forEach((r) => {
    if (!groups.has(r.date)) groups.set(r.date, []);
    groups.get(r.date).push(r);
  });

  groups.forEach((dayRecords, date) => {
    const group = el('div', 'day-group');
    const head = el('div', 'day-head');
    // 右边写这一天的支出和收入，哪个没有就不写，比如“支出 €12.00  收入 €50.00”。
    // 每一项放在一个不换行的小块里，屏幕窄时整项换到下一行，不会把金额拆开
    const dayExpenses = expensesOf(dayRecords);
    const dayIncomes = incomesOf(dayRecords);
    const totals = el('span', 'day-totals');
    if (dayExpenses.length > 0) totals.append(el('span', 'nowrap', `支出 ${formatTotals(dayExpenses)}`));
    if (dayIncomes.length > 0) totals.append(el('span', 'nowrap day-income', `收入 ${formatTotals(dayIncomes)}`));
    head.append(el('span', 'day-date', formatDayLabel(date)), totals);
    group.append(head);
    dayRecords.forEach((r) => group.append(renderRecordItem(r)));
    box.append(group);
  });
}

// 画出一条记录：左边图标，中间分类和付款方式/备注，右边金额，最右边“删除”
function renderRecordItem(r) {
  const row = el('div', 'record');

  // data-action 和 data-id 是给点击事件看的：点了要做什么、对哪一笔记录
  const main = el('button', 'record-main');
  main.type = 'button';
  main.dataset.action = 'edit';
  main.dataset.id = r.id;
  const income = isIncome(r);
  // 收入的金额前面加“+”，并且显示成绿色（CSS 里的 .record-amount.income）
  const amountText = (income ? '+' : '') + formatMoney(r.amount, r.currency);
  main.setAttribute('aria-label', `修改：${income ? '收入 ' : ''}${r.category} ${formatMoney(r.amount, r.currency)}`);

  const text = el('span', 'record-text');
  const sub = r.note ? `${r.payment} · ${r.note}` : r.payment;
  text.append(el('span', 'record-title', r.category), el('span', 'record-sub', sub));

  main.append(
    el('span', 'record-icon', CATEGORY_ICONS[r.category] || '📦'),
    text,
    el('span', income ? 'record-amount income' : 'record-amount', amountText)
  );

  const del = el('button', 'record-delete', '删除');
  del.type = 'button';
  del.dataset.action = 'delete';
  del.dataset.id = r.id;

  row.append(main, del);
  return row;
}

// 删除一笔记录（先弹窗确认）
function deleteRecord(id) {
  const record = data.records.find((r) => r.id === id);
  if (!record) return;
  const ok = confirm(
    `确定删除这笔${isIncome(record) ? '收入' : '记录'}吗？\n${record.date}  ${record.category}  ${formatMoney(record.amount, record.currency)}`
  );
  if (!ok) return;

  const before = data.records;
  data.records = data.records.filter((r) => r.id !== id);
  if (!saveData()) {
    data.records = before; // 没存进去就恢复
    return;
  }
  syncChanged({ remove: [id] }); // 登录了同步的话，其他设备也删掉
  if (editingId === id) resetForm(); // 正在修改的那笔被删了，表单也要复原
  renderAll();
  showToast('已删除');
}

// ---------------------------------------------------------
// 9. 统计
// ---------------------------------------------------------

// 按某个字段分组，把某一种钱加总。
// sumBy(记录, 'category', 'EUR') → { '餐饮': 120.5, '交通': 30 }（只算欧元的）
function sumBy(records, field, currency) {
  const cents = {};
  records.forEach((r) => {
    if (r.currency !== currency) return; // 不是这种钱就跳过
    const key = r[field];
    cents[key] = (cents[key] || 0) + toCents(r.amount);
  });
  const result = {};
  Object.keys(cents).forEach((key) => {
    result[key] = cents[key] / 100;
  });
  return result;
}

function renderStats() {
  updateMonthLabels();
  const monthRecords = recordsOfMonth(currentMonth);
  // 大数字、按分类、按付款方式都只算支出；收入在下面单独的“收入”卡片里
  const records = expensesOf(monthRecords);
  const eurTotal = sumAmount(records, 'EUR');
  const cnyTotal = sumAmount(records, 'CNY');
  const prefix = currentMonth === monthKey(todayString()) ? '本月' : monthLabel(currentMonth);

  // 这个月有人民币支出时，大数字明确写成“欧元支出”；没有人民币时还叫“总支出”
  els.statsTotalLabel.textContent = cnyTotal > 0 ? `${prefix}欧元支出` : `${prefix}总支出`;
  els.statsTotal.textContent = formatEuro(eurTotal);
  els.statsCount.textContent = `共 ${records.length} 笔`;
  renderCnyTotal(prefix, eurTotal, cnyTotal);

  renderBreakdown(els.byCategory, CATEGORIES, records, 'category');
  renderBreakdown(els.byPayment, PAYMENTS, records, 'payment');
  renderIncomeCard(prefix, records, incomesOf(monthRecords));
  renderBankCard();
}

// 金额前面带上正负号：结余是正数时写成“+€20.00”，负数时写成“-€20.00”
function formatSigned(amount, currency) {
  if (amount > 0) return '+' + formatMoney(amount, currency);
  if (amount < 0) return '-' + formatMoney(-amount, currency);
  return formatMoney(0, currency);
}

// 统计页的“收入”卡片：收入合计、结余（收入 − 支出）、按分类的收入
function renderIncomeCard(prefix, expenses, incomes) {
  els.incomeTitle.textContent = `💰 ${prefix}收入`;
  const box = els.incomeBody;
  box.innerHTML = '';
  if (incomes.length === 0) {
    box.append(el('p', 'hint', '这个月还没有收入'));
    return;
  }

  // 收入合计：欧元、人民币各占一行（哪种钱没有就不写）
  CURRENCY_CODES.forEach((cur) => {
    const total = sumAmount(incomes, cur);
    if (total > 0) box.append(el('div', 'income-total', formatMoney(total, cur)));
  });
  box.append(el('div', 'hero-sub', `共 ${incomes.length} 笔`));

  // 结余：每种钱各算各的（欧元和人民币不混在一起），比如“结余（收入 − 支出）：-€50.00  +¥200.00”。
  // 每个金额放在不换行的小块里，免得“+”和数字被拆到两行
  const balance = el('p', 'income-balance');
  balance.append(el('span', 'nowrap', '结余（收入 − 支出）：'));
  CURRENCY_CODES.forEach((cur) => {
    const incomeCents = toCents(sumAmount(incomes, cur));
    const expenseCents = toCents(sumAmount(expenses, cur));
    if (incomeCents === 0 && expenseCents === 0) return; // 这种钱这个月没用过就不写
    balance.append(el('span', 'nowrap balance-value', formatSigned((incomeCents - expenseCents) / 100, cur)));
  });
  box.append(balance);

  const breakdown = el('div', 'income-breakdown');
  renderBreakdown(breakdown, INCOME_CATEGORIES, incomes, 'category', '这个月还没有收入');
  box.append(breakdown);
}

// 统计页大数字下面的人民币支出：人民币总数 + 约合多少欧元（参考）
function renderCnyTotal(prefix, eurTotal, cnyTotal) {
  const box = els.statsCny;
  box.innerHTML = '';
  box.hidden = cnyTotal <= 0; // 这个月没有人民币支出就整块隐藏
  if (cnyTotal <= 0) return;

  box.append(
    el('div', 'hero-label', `${prefix}人民币支出`),
    el('div', 'hero-cny-value', formatMoney(cnyTotal, 'CNY'))
  );

  const approx = toEuroApprox(cnyTotal);
  if (approx === null) {
    box.append(el('div', 'hero-sub', '汇率还没获取到，暂时算不出约合多少欧元'));
    return;
  }
  // 欧元 + 人民币约合的欧元 = 两种钱一共大约花了多少欧元（只是参考）
  const combined = (toCents(eurTotal) + toCents(approx)) / 100;
  box.append(
    el('div', 'hero-sub', `约合 ${formatEuro(approx)} · 两种合计约 ${formatEuro(combined)}`),
    el('div', 'hero-sub', `按${rateShortText()}`)
  );
}

// 画出“按分类 / 按付款方式”的汇总（收入卡片里的“按分类”也用它）。
// 欧元和人民币分开：每种钱一组，各有各的占比和横条；只有一种钱时就不加小标题。
// emptyText 是一笔都没有时显示的文字
function renderBreakdown(container, names, records, field, emptyText = '这个月还没有支出') {
  container.innerHTML = '';

  // 这个月用到了哪几种钱
  const usedCurrencies = CURRENCY_CODES.filter((cur) => sumAmount(records, cur) > 0);
  if (usedCurrencies.length === 0) {
    container.append(el('p', 'hint', emptyText));
    return;
  }

  usedCurrencies.forEach((cur) => {
    const group = el('div', 'bd-group');
    if (usedCurrencies.length > 1) {
      group.append(el('div', 'bd-currency', `${CURRENCIES[cur].name}（${CURRENCIES[cur].symbol}）`));
    }
    const sums = sumBy(records, field, cur);
    const total = sumAmount(records, cur);

    // 只显示花过钱的项目，按金额从大到小排
    names
      .filter((name) => sums[name] > 0)
      .sort((a, b) => sums[b] - sums[a])
      .forEach((name) => group.append(renderBreakdownRow(name, sums[name], total, cur)));

    container.append(group);
  });
}

// 汇总里的一行：名称、占比、金额，下面一根横条
function renderBreakdownRow(name, amount, total, currency) {
  const share = total > 0 ? amount / total : 0; // 占这种钱总数的比例（0 ~ 1）
  // 比例太小、四舍五入会变成 0% 时，显示成 “<1%”，免得看起来像没花钱
  const percent = share < 0.005 ? '<1' : Math.round(share * 100);

  const row = el('div', 'bd-row');
  const head = el('div', 'bd-head');
  const nameBox = el('span', 'bd-name');
  const icon = CATEGORY_ICONS[name];
  nameBox.append(icon ? `${icon} ${name}` : name, el('span', 'bd-pct', `${percent}%`));
  head.append(nameBox, el('span', 'bd-amount', formatMoney(amount, currency)));

  // 横条的长度 = 占比，比如 35% 就是 35% 宽
  const bar = el('div', 'bd-bar');
  const fill = el('div', 'bd-bar-fill');
  fill.style.width = `${share * 100}%`;
  bar.append(fill);

  row.append(head, bar);
  return row;
}

// 一个月平均有几天（一年 365.25 天 ÷ 12），用来把“每天能花多少”换算成“每月能花多少”
const AVG_MONTH_DAYS = 365.25 / 12;

// 从开始日期起 N 个月的最后一天 = 开始日期加 N 个月、再减一天。
// 比如 2026-12-09 开始，一年（12 个月）就到 2027-12-08 结束；3 个月就到 2027-03-08
function bankEndDate(startStr, months = 12) {
  const start = parseDate(startStr);
  const y = start.getFullYear();
  const m = start.getMonth() + months; // 加完 N 个月是哪个月（超过 12 月 JavaScript 会自动进到下一年）
  const d = start.getDate();
  // 那个月没有这一天时（比如 11月30日 加 3 个月是“2月30日”），就到那个月的最后一天结束。
  // new Date(年, 月 + 1, 0) 是“下个月的第 0 天”，也就是这个月的最后一天
  const lastDay = new Date(y, m + 1, 0).getDate();
  if (d > lastDay) return dateToString(new Date(y, m, lastDay));
  // 平常情况：“减一天”交给 JavaScript 自动处理，跨月、跨年都不用操心
  return dateToString(new Date(y, m, d - 1));
}

// 检查结束日期：格式不对、没有、或者早于开始日期时，按“开始日期起一年”算
function validBankEnd(startStr, endStr) {
  return isDateString(endStr) && endStr >= startStr ? endStr : bankEndDate(startStr);
}

// 两个日期之间差几天："2026-12-09" 到 "2026-12-10" 是 1 天。
// 用 Math.round 是因为夏令时那天只有 23 或 25 个小时，直接除会差一点点
function daysBetween(fromStr, toStr) {
  return Math.round((parseDate(toStr) - parseDate(fromStr)) / 86400000);
}

// 向下取整到分（比如 12.349 → 12.34）。加一个极小的数，免得 12.35 在电脑里变成 12.3499999 被算成 12.34
function floorCents(value) {
  return Math.floor(value * 100 + 1e-6) / 100;
}

// 预算期有多长，写成中文，比如：
//   “一共 365 天，正好一年”“一共 181 天，正好 6 个月”（结束日期正好是整月时）
//   “一共 203 天，约 6.7 个月”（不是整月时）；不到一个月就只写天数
function describePeriod(startStr, endStr) {
  const days = daysBetween(startStr, endStr) + 1;
  const months = days / AVG_MONTH_DAYS;
  // 看看是不是正好几个整月：只要试估算值附近的几个数就行
  const guess = Math.round(months);
  for (const n of [guess - 1, guess, guess + 1]) {
    if (n >= 1 && bankEndDate(startStr, n) === endStr) {
      if (n % 12 === 0) return `一共 ${days} 天，正好${n === 12 ? '一' : ` ${n / 12} `}年`;
      return `一共 ${days} 天，正好 ${n} 个月`;
    }
  }
  if (months < 1) return `一共 ${days} 天`;
  return `一共 ${days} 天，约 ${Math.round(months * 10) / 10} 个月`;
}

// 计算 SG 银行卡预算的各项数字
function calcBank() {
  const { bankStart, bankEnd, bankInitial } = data.settings;

  // 预算期内（开始日期 ～ 结束日期）所有和 SG 银行卡有关的记录：用它付的支出、转进它的收入。
  // 日期都是 "2026-12-09" 这种格式，可以直接像比较文字一样比大小
  const periodRecords = data.records.filter(
    (r) => r.payment === BANK_CARD && r.date >= bankStart && r.date <= bankEnd
  );
  const periodExpenses = expensesOf(periodRecords);
  const periodIncomes = incomesOf(periodRecords);
  // SG 是欧元账户，预算只算欧元；
  // 如果有用 SG 卡记成人民币的，单独加出来，在卡片上提醒一下
  const used = sumAmount(periodExpenses, 'EUR');       // 花掉的
  const received = sumAmount(periodIncomes, 'EUR');    // 别人转进来的
  const cnyUsed = sumAmount(periodExpenses, 'CNY');
  const cnyReceived = sumAmount(periodIncomes, 'CNY');
  // 还剩 = 初始金额 − 花掉的 + 转进来的
  const remaining = (toCents(bankInitial) - toCents(used) + toCents(received)) / 100;

  // 预算期一共几天、还剩几天（今天也算一天）
  const totalDays = daysBetween(bankStart, bankEnd) + 1;
  const today = todayString();
  const started = today >= bankStart;
  let daysLeft;
  if (!started) daysLeft = totalDays;                       // 还没开始：整段都还在
  else if (today > bankEnd) daysLeft = 0;                   // 已经结束
  else daysLeft = daysBetween(today, bankEnd) + 1;          // 进行中：从今天到结束日

  // 平均每天还能花多少 = 还剩 ÷ 剩下的天数；每月 = 每天 × 一个月的平均天数（30.44）。
  // 这样不管预算期是几个月还是一年都能算（已经结束时不算）
  const perDay = daysLeft > 0 ? floorCents(remaining / daysLeft) : null;
  const perMonth = daysLeft > 0 ? floorCents((remaining / daysLeft) * AVG_MONTH_DAYS) : null;

  return {
    bankStart, bankEnd, bankInitial, used, received, cnyUsed, cnyReceived, remaining,
    totalDays, daysLeft, started, perDay, perMonth,
  };
}

// 画出 SG 银行卡的预算卡片
function renderBankCard() {
  const bank = calcBank();
  const box = els.bankBody;
  box.innerHTML = '';
  els.bankTitle.textContent = `💳 ${BANK_CARD} · 预算`;
  // 预算期，比如“2026年12月9日 – 2027年6月30日（共 204 天）”。“（共 204 天）”不要从中间断开
  const period = el('p', 'hint', `${formatFullDate(bank.bankStart)} – ${formatFullDate(bank.bankEnd)}`);
  period.append(el('span', 'nowrap', `（共 ${bank.totalDays} 天）`));
  box.append(period);

  // 用 SG 卡记成人民币的支出 / 收入没算进预算，提醒一下（没有就是 null）
  const cnyParts = [];
  if (bank.cnyUsed > 0) cnyParts.push(`支出 ${formatMoney(bank.cnyUsed, 'CNY')}`);
  if (bank.cnyReceived > 0) cnyParts.push(`收入 ${formatMoney(bank.cnyReceived, 'CNY')}`);
  const cnyNote = cnyParts.length > 0
    ? el('p', 'hint', `另有${cnyParts.join('、')} 用 SG银行卡 记成了人民币，没算进预算（预算只算欧元）。`)
    : null;

  // 别人转进 SG 卡的钱（没有就是 null）
  const receivedNote = bank.received > 0
    ? el('p', 'hint', `这段时间转进 SG 卡 ${formatEuro(bank.received)}，已加进“还剩”。`)
    : null;

  // 还没填初始金额：只显示已用，并提示去设置
  if (bank.bankInitial <= 0) {
    box.append(el('p', 'hint', `这段时间已用 ${formatEuro(bank.used)}。`));
    if (receivedNote) box.append(receivedNote);
    if (cnyNote) box.append(cnyNote);
    box.append(el('p', 'hint', '还没有填写初始金额，填好后就能看到还剩多少、每月还能花多少。'));
    const goBtn = el('button', 'btn btn-secondary', '去设置');
    goBtn.type = 'button';
    goBtn.addEventListener('click', () => showPage('settings'));
    box.append(goBtn);
    return;
  }

  // 2×2 的数字格子
  const grid = el('div', 'bank-grid');
  grid.append(
    statTile('初始金额', formatEuro(bank.bankInitial)),
    statTile('已用', formatEuro(bank.used)),
    statTile('还剩', formatEuro(bank.remaining), true, bank.remaining < 0)
  );
  // 剩下不到 31 天时，“每月”没什么意义，改成显示“每天”
  const byDay = bank.daysLeft > 0 && bank.daysLeft < 31;
  const perLabel = byDay ? '平均每天还能花' : '平均每月还能花';
  if (bank.remaining < 0) {
    grid.append(statTile(perLabel, '已超支', true, true));
  } else if (bank.daysLeft > 0) {
    grid.append(statTile(perLabel, formatEuro(byDay ? bank.perDay : bank.perMonth), true));
  } else {
    grid.append(statTile(perLabel, '预算期已结束', true));
  }
  box.append(grid);
  if (receivedNote) box.append(receivedNote);

  // 进度条：已用掉百分之多少。
  // 能花的钱一共是“初始金额 + 转进来的”，所以按这个总数来算，和“还剩”对得上
  const usedShare = bank.used / (bank.bankInitial + bank.received);
  const meter = el('div', 'meter');
  const fill = el('div', 'meter-fill');
  fill.style.width = `${Math.min(usedShare, 1) * 100}%`; // 最多画满 100%
  if (usedShare > 1) fill.classList.add('over');
  meter.append(fill);
  box.append(meter);

  let meterText = `已用 ${Math.round(usedShare * 100)}%`;
  if (!bank.started) meterText += ` · 还没开始，一共 ${bank.totalDays} 天`;
  else if (bank.daysLeft > 0) meterText += ` · 离结束还有 ${bank.daysLeft} 天（含今天）`;
  box.append(el('p', 'meter-text', meterText));

  // 超支时用图标 + 文字提醒（不只靠红色）
  if (bank.remaining < 0) {
    box.append(el('p', 'warning-text', `⚠️ 已超出预算 ${formatEuro(-bank.remaining)}`));
  }
  if (cnyNote) box.append(cnyNote);
}

// 一个数字格子：上面小字标题，下面大数字
function statTile(label, value, big = false, negative = false) {
  const tile = el('div', 'stat');
  const valueEl = el('div', 'stat-value', value);
  if (big) valueEl.classList.add('big');
  if (negative) valueEl.classList.add('negative');
  tile.append(el('div', 'stat-label', label), valueEl);
  return tile;
}

// ---------------------------------------------------------
// 10. 设置、导出、导入
// ---------------------------------------------------------

// 把当前设置填进设置页的输入框
function renderSettings() {
  els.bankStart.value = data.settings.bankStart;
  els.bankEnd.value = data.settings.bankEnd;
  updateBankEndHint();
  els.bankInitial.value = data.settings.bankInitial > 0 ? String(data.settings.bankInitial) : '';
  els.settingsError.textContent = '';
  els.recordCount.textContent = `目前一共有 ${data.records.length} 笔记录。`;
  renderRateText();
  renderAiKeySettings();
}

// 设置页显示当前汇率
function renderRateText() {
  els.rateText.textContent = rateInfo
    ? `1 € = ${rateInfo.rate.toFixed(4)} ¥（${formatFullDate(rateInfo.date)}）`
    : '还没获取到汇率（需要联网）';
}

// 点“刷新汇率”时运行
async function handleRateRefresh() {
  els.rateBtn.disabled = true; // 获取期间先让按钮不能再点
  els.rateBtn.textContent = '正在获取…';
  const ok = await fetchRate();
  els.rateBtn.disabled = false;
  els.rateBtn.textContent = '刷新汇率';
  showToast(ok ? `汇率已更新：1 € = ${rateInfo.rate.toFixed(4)} ¥` : '获取汇率失败，请检查网络');
}

// 在结束日期下面显示预算期一共多长，选日期时会马上更新
function updateBankEndHint() {
  const start = els.bankStart.value;
  const end = els.bankEnd.value;
  const wrong = isDateString(start) && isDateString(end) && end < start;
  els.bankEndHint.classList.toggle('warn', wrong);
  if (!isDateString(start) || !isDateString(end)) els.bankEndHint.textContent = '';
  else if (wrong) els.bankEndHint.textContent = '⚠️ 结束日期早于开始日期';
  else els.bankEndHint.textContent = describePeriod(start, end);
}

// 点“3 个月 / 半年 / 1 年”：从开始日期算起，自动填好结束日期
function handleBankQuick(event) {
  const btn = event.target.closest('[data-months]');
  if (!btn) return;
  const start = els.bankStart.value;
  if (!isDateString(start)) {
    els.settingsError.textContent = '请先选择开始日期';
    return;
  }
  els.settingsError.textContent = '';
  els.bankEnd.value = bankEndDate(start, Number(btn.dataset.months));
  updateBankEndHint();
}

// 点“保存设置”时运行
function handleSettingsSubmit(event) {
  event.preventDefault();
  const start = els.bankStart.value;
  const end = els.bankEnd.value;
  if (!isDateString(start)) {
    els.settingsError.textContent = '请选择开始日期';
    return;
  }
  if (!isDateString(end)) {
    els.settingsError.textContent = '请选择结束日期';
    return;
  }
  if (end < start) {
    els.settingsError.textContent = '结束日期不能早于开始日期';
    return;
  }
  // 初始金额可以不填（当作 0）
  const initialText = els.bankInitial.value.trim();
  const initial = initialText === '' ? 0 : parseMoney(initialText, true);
  if (initial === null) {
    els.settingsError.textContent = '请填写正确的金额，比如 12000 或 12000,50';
    return;
  }

  const before = { ...data.settings }; // 先记下旧设置，保存失败时恢复
  data.settings.bankStart = start;
  data.settings.bankEnd = end;
  data.settings.bankInitial = initial;
  if (!saveData()) {
    data.settings = before;
    return;
  }
  syncChanged({ settings: true });
  renderAll();
  showToast('设置已保存');
}

// 生成备份文件（一个 JSON 文件对象）
function makeBackupFile() {
  const json = JSON.stringify(data, null, 2); // null, 2：排版成带缩进的样子，人也能看懂
  const fileName = `jizhang-backup-${todayString()}.json`;
  return new File([json], fileName, { type: 'application/json' });
}

// 下载备份文件：临时做一个下载链接，替用户点一下，再把链接删掉
function exportData() {
  const file = makeBackupFile();
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // 稍后释放这个临时链接
  showToast('备份文件已生成');
}

// 用手机的“分享”菜单发送备份文件（可以发微信、发邮件、存到“文件”App）
async function shareData() {
  const file = makeBackupFile();
  try {
    await navigator.share({ files: [file], title: '记账本备份' });
  } catch (err) {
    // 用户自己点了取消（AbortError）就什么都不做；其他错误改用下载
    if (err.name !== 'AbortError') exportData();
  }
}

// 判断这个浏览器能不能用“分享文件”
function canShareFiles() {
  try {
    const testFile = new File(['{}'], 'test.json', { type: 'application/json' });
    return Boolean(navigator.canShare && navigator.canShare({ files: [testFile] }));
  } catch (err) {
    return false;
  }
}

// 从备份文件导入：读文件 → 检查格式 → 确认 → 替换现有数据
// async / await：读文件需要一点时间，await 表示“等它读完再往下走”
async function importData(file) {
  let imported;
  try {
    const text = await file.text();
    imported = normalizeData(JSON.parse(text));
  } catch (err) {
    // SyntaxError 表示文件内容根本不是 JSON
    const reason = err instanceof SyntaxError ? '这不是有效的备份文件（JSON 格式不对）' : err.message;
    alert(`导入失败：${reason}`);
    return;
  }

  const syncNote = loadSyncState() ? '\n已登录同步：所有登录同一个账号的设备也会变成这份备份的内容。\n' : '';
  const ok = confirm(
    `备份文件里有 ${imported.records.length} 笔记录。\n\n` +
      `导入后会替换掉现在的全部 ${data.records.length} 笔记录和设置，确定吗？\n` +
      syncNote +
      '（不放心的话，可以先点“取消”，下载一份当前数据的备份再导入）'
  );
  if (!ok) return;

  const before = data;
  data = imported;
  if (!saveData()) {
    data = before;
    return;
  }
  // 登录了同步的话：云端也换成这份备份（备份里没有的标记删除）
  const keep = new Set(data.records.map((r) => r.id));
  syncChanged({
    upsert: data.records.map((r) => r.id),
    remove: before.records.filter((r) => !keep.has(r.id)).map((r) => r.id),
    settings: true,
  });
  resetForm();
  renderAll();
  showToast(`导入成功，共 ${data.records.length} 笔记录`);
}

// ---------------------------------------------------------
// 11. AI 智能录入
// ---------------------------------------------------------
// 有两种用法：
//   A. 免费：借助手机上的 Claude App（没填密钥时用这个）
//      ① 记账本生成一段“说明”（规则 + 分类 + 账户 + 今天日期 + 回答格式），复制到剪贴板
//      ② 用户在 Claude App 里粘贴说明，接着打一句话或附上截图，发送
//      ③ 用户复制 Claude 的回答，回到记账本点“读取回答”
//      这种用法记账本自己完全不联网，也不需要密钥。
//   B. 直接识别（填了 API 密钥时用这个，要在 Anthropic 网站另外充值）
//      网页把这句话（或图片）直接发给 Claude 的接口，一步拿到结果。
//      只有这次输入的那句话 / 那张图片，加上分类名、账户名和今天的日期会发给 Anthropic；账本里的记录不会发送。
//
// 两种用法拿到的结果一样，都交给 showAiResult 处理：
//   - 只有一笔：填进下面的表格，用户检查后自己点“记一笔”
//   - 有好几笔：列成清单，用户勾选后一起保存
// AI 只负责“填”，不会自动保存，所以认错了也不会弄乱账本。
//
// 关于密钥：Claude 接口要用“API 密钥”证明是谁在用、找谁收费。
// 密钥由用户自己在“设置”里填，只存在这台手机的 localStorage 里，不写在代码里，也不放进备份文件。

let aiImage = null;     // 选好的图片（已经缩小、转成 JPEG），没选时是 null
let aiCandidates = [];  // 识别出好几笔时，等用户勾选的清单

// 读出 / 保存 / 删除密钥
function loadAiKey() {
  try {
    return localStorage.getItem(AI_KEY_STORAGE) || '';
  } catch (err) {
    return '';
  }
}

function saveAiKey(key) {
  try {
    localStorage.setItem(AI_KEY_STORAGE, key);
    return true;
  } catch (err) {
    return false;
  }
}

function removeAiKey() {
  try {
    localStorage.removeItem(AI_KEY_STORAGE);
  } catch (err) {
    // 删不掉也没关系
  }
}

// 密钥只显示开头和最后 4 位，比如 “sk-ant-…a1b2”，免得被旁边的人看到
function maskKey(key) {
  return `sk-ant-…${key.slice(-4)}`;
}

// 根据有没有密钥、是不是在修改记录，决定 AI 卡片显示什么
function renderAiCard() {
  const hasKey = Boolean(loadAiKey());
  els.aiCard.hidden = Boolean(editingId); // 修改记录时不显示
  els.aiBridge.hidden = hasKey;           // 没密钥：免费的 Claude App 中转
  els.aiPanel.hidden = !hasKey;           // 有密钥：直接识别
}

// 设置页：显示密钥的状态
function renderAiKeySettings() {
  const key = loadAiKey();
  els.aiKeyStatus.textContent = key ? `已保存：${maskKey(key)}` : '还没有填写';
  els.aiKeyDelete.hidden = !key;
}

// 设置页：点“保存密钥”
function handleAiKeySubmit(event) {
  event.preventDefault();
  // 去掉复制时可能带上的空格、换行
  const key = els.aiKey.value.replace(/\s/g, '');
  if (!key.startsWith('sk-ant-') || key.length < 20) {
    els.aiKeyError.textContent = '密钥一般以 sk-ant- 开头、很长一串，请检查有没有复制完整';
    return;
  }
  if (!saveAiKey(key)) {
    els.aiKeyError.textContent = '保存失败，手机存储空间可能不够了';
    return;
  }
  els.aiKeyError.textContent = '';
  els.aiKey.value = '';
  renderAiKeySettings();
  renderAiCard();
  showToast('已保存密钥');
}

// 设置页：点“删除密钥”
function handleAiKeyDelete() {
  if (!confirm('确定删除保存在这台手机上的 AI 密钥吗？\n删除后就不能用 AI 智能录入了，记账数据不受影响。')) return;
  removeAiKey();
  aiCandidates = [];
  renderAiResults();
  setAiStatus('');
  renderAiKeySettings();
  renderAiCard();
  showToast('已删除密钥');
}

// AI 卡片下面的提示文字。kind：'' 普通，'ok' 成功，'error' 出错（红字）
function setAiStatus(text, kind = '') {
  els.aiStatus.textContent = text;
  els.aiStatus.className = kind ? `ai-status ${kind}` : 'ai-status';
}

// 识别中：按钮变灰、不能重复点
function setAiBusy(busy) {
  els.aiBtn.disabled = busy;
  els.aiPhotoBtn.disabled = busy;
  els.aiBtn.textContent = busy ? '识别中…' : '识别';
}

// 告诉 AI 怎么做的“说明书”（系统提示词）。
// 分类、账户都从上面的常量生成，以后加了分类不用改这里
function buildAiSystemPrompt() {
  const describe = (names, hints) => names.map((name) => `- ${name}：${hints[name] || ''}`);
  return [
    '你是一个记账助手。用户会给你一句话，或者一张小票、付款页面、银行或微信账单的照片或截图。',
    '请找出里面每一笔收入或支出，按要求的 JSON 格式返回。',
    '',
    '背景：用户在法国生活，平时花欧元（EUR），有时通过微信用人民币（CNY）。',
    '',
    '账户（payment：支出时是用什么付的，收入时是钱进了哪里）：',
    ...describe(PAYMENTS, AI_PAYMENT_HINTS),
    '',
    '支出分类（type 为 expense 时只能用这些）：',
    ...describe(CATEGORIES, AI_CATEGORY_HINTS),
    '',
    '收入分类（type 为 income 时只能用这些）：',
    ...describe(INCOME_CATEGORIES, AI_CATEGORY_HINTS),
    '',
    '规则：',
    '1. 每笔交易单独一条。一句话里说了几笔就返回几条；账单截图里每一行交易各一条，跳过失败、已关闭、已全额退款的交易。',
    '2. type：花出去的钱是 expense；别人转给用户、用户收到的钱（收款、收到红包、退款）是 income。',
    '3. amount：正数，就是原来那种钱的金额，不要换算。绝对不要编造金额；看不清或没写金额的那笔不要返回。',
    '4. currency：说了“欧 / € / EUR”用 EUR；说了“元 / 块 / ¥ / 人民币 / RMB”或截图里是人民币用 CNY；都没说时用 EUR，并把 currency 写进 unsure。',
    '5. date：格式 YYYY-MM-DD。会告诉你今天的日期，按它换算“今天、昨天、前天、上周五、12月3号”等；没说日期就用今天；截图上有日期就用截图上的。只写了月和日时，取不晚于今天的最近那一年。',
    '6. payment：按用户说的或截图上显示的；没有任何线索时，欧元用 SG银行卡、人民币用 微信支付，并把 payment 写进 unsure。',
    '7. category：选最贴切的；拿不准时选最可能的那个，并把 category 写进 unsure。',
    '8. note：用中文简短写是什么、在哪里（20 个字以内），比如“超市买菜”“和同学吃火锅”；没有可写的就用空字符串。',
    '9. unsure：列出你拿不准、靠猜的字段名；都确定时是空数组。',
    '10. message：给用户的一句简短中文说明，比如“识别出 3 笔”；找不到任何收支时 records 为空数组，message 说明原因。',
  ].join('\n');
}

// 规定 AI 必须按什么格式回答（JSON Schema）。
// 用了“结构化输出”功能，Claude 的回答一定符合这个格式，程序才好读
function buildAiSchema() {
  return {
    type: 'object',
    properties: {
      records: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: TYPE_CODES },
            amount: { type: 'number' },
            currency: { type: 'string', enum: CURRENCY_CODES },
            date: { type: 'string', format: 'date' },
            category: { type: 'string', enum: [...CATEGORIES, ...INCOME_CATEGORIES] },
            payment: { type: 'string', enum: PAYMENTS },
            note: { type: 'string' },
            unsure: { type: 'array', items: { type: 'string', enum: AI_UNSURE_FIELDS } },
          },
          required: ['type', 'amount', 'currency', 'date', 'category', 'payment', 'note', 'unsure'],
          additionalProperties: false,
        },
      },
      message: { type: 'string' },
    },
    required: ['records', 'message'],
    additionalProperties: false,
  };
}

// 接口出错时，按状态码给出中文提示（状态码的意思见 Anthropic 文档）
function aiErrorMessage(status, body) {
  const apiMessage = body && body.error && typeof body.error.message === 'string' ? body.error.message : '';
  const detail = apiMessage ? `\n（接口原话：${apiMessage}）` : '';
  if (status === 401) {
    return `密钥不对或已经失效，请到“设置”里重新填写。如果确定密钥没错，可能是你的 Anthropic 帐号设置不允许从网页直接调用。${detail}`;
  }
  if (status === 402) return `AI 帐号余额不足，请到 platform.claude.com 充值后再试。${detail}`;
  if (status === 403) return `这个密钥没有使用权限，请检查 Anthropic 帐号的设置。${detail}`;
  if (status === 404) return `你的帐号暂时用不了 ${AI_MODEL} 这个模型。${detail}`;
  if (status === 413) return '图片太大了，换一张小一点的试试。';
  if (status === 429) return `用得太频繁，或者到了帐号的每月花费上限，请稍后再试。${detail}`;
  if (status >= 500) return 'AI 服务暂时繁忙，请过一会儿再试。';
  return `AI 出错了（错误码 ${status}）。${detail}`;
}

// 把文字（和图片）发给 Claude，返回它按格式写好的结果 { records: [...], message }。
// 出错时“抛出”一个带中文说明的错误
async function callClaude(text, image) {
  const today = todayString();
  const weekday = WEEKDAYS[parseDate(today).getDay()];

  // 发给 AI 的内容：先放图片（如果有），再放文字
  const content = [];
  if (image) {
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.data } });
  }
  content.push({
    type: 'text',
    text: `今天是 ${today}（${weekday}）。\n${text ? `用户输入：${text}` : '请识别这张图片里的收支。'}`,
  });

  const request = {
    model: AI_MODEL,
    max_tokens: 16000,
    system: buildAiSystemPrompt(),
    messages: [{ role: 'user', content }],
    output_config: {
      // 思考的认真程度：只有文字时用 low（快），有图片时用 medium（账单图片要看仔细）
      effort: image ? 'medium' : 'low',
      format: { type: 'json_schema', schema: buildAiSchema() },
    },
    // 万一这个模型的安全检查拒绝处理，让服务器自动换一个模型再试
    fallbacks: 'default',
  };

  // AbortController：超过 AI_TIMEOUT 还没回来就放弃
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT);
  let response;
  let raw;
  try {
    response = await fetch(AI_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': loadAiKey(),
        'anthropic-version': AI_API_VERSION,
        // 允许从网页（浏览器）里直接调用接口。密钥是用户自己填在自己手机上的，所以可以这样用
        'anthropic-dangerous-direct-browser-access': 'true',
        // 打开上面 fallbacks（自动换模型）这个功能
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    raw = await response.text();
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'AI 等了太久没有回应，请稍后再试' : '联网失败，请检查网络后再试');
  } finally {
    clearTimeout(timer);
  }

  let body = null;
  try {
    body = JSON.parse(raw);
  } catch (err) {
    // 不是 JSON（比如网关错误页面），下面按状态码处理
  }
  if (!response.ok) throw new Error(aiErrorMessage(response.status, body));
  if (!body) throw new Error('AI 返回的内容看不懂，请再试一次');

  // stop_reason 说明 AI 为什么停下：refusal 是拒绝处理，max_tokens 是写到上限没写完
  if (body.stop_reason === 'refusal') throw new Error('AI 没有处理这次的内容，换个说法或换张图片再试试');
  if (body.stop_reason === 'max_tokens') throw new Error('内容太多，AI 没写完。请一次少识别几笔，比如把截图裁小一点');

  // 结果在最后一个文字块里（前面可能还有“思考”块、换模型的标记块）
  const texts = (body.content || []).filter((block) => block.type === 'text');
  if (texts.length === 0) throw new Error('AI 没有返回结果，请再试一次');
  try {
    return JSON.parse(texts[texts.length - 1].text);
  } catch (err) {
    throw new Error('AI 返回的格式不对，请再试一次');
  }
}

// 日期文字格式对、而且是真实存在的日期（比如 2026-02-30 就不行）
function isRealDate(text) {
  return isDateString(text) && dateToString(parseDate(text)) === text;
}

// 检查、整理 AI 给的一笔记录。AI 偶尔会出错，所以不能直接相信它。
// 金额或日期不对的直接丢掉（返回 null）；其他小问题帮它改正，并标成“不确定”提醒用户看一眼
function cleanAiRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const amount = toCents(Number(r.amount)) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!isRealDate(r.date)) return null;

  const unsure = new Set(Array.isArray(r.unsure) ? r.unsure.filter((f) => AI_UNSURE_FIELDS.includes(f)) : []);
  const type = TYPE_CODES.includes(r.type) ? r.type : 'expense';
  if (type !== r.type) unsure.add('type');
  let category = r.category;
  if (!categoriesOf(type).includes(category)) {
    // 分类和“支出 / 收入”对不上：换成最常用的那个，并提醒用户
    category = type === 'income' ? INCOME_CATEGORIES[0] : '其他';
    unsure.add('category');
  }
  let currency = r.currency;
  if (!CURRENCY_CODES.includes(currency)) {
    currency = 'EUR';
    unsure.add('currency');
  }
  let payment = r.payment;
  if (!PAYMENTS.includes(payment)) {
    payment = BANK_CARD;
    unsure.add('payment');
  }

  return {
    type,
    amount,
    currency,
    date: r.date,
    category,
    payment,
    note: typeof r.note === 'string' ? r.note.trim().slice(0, 100) : '',
    unsure: AI_UNSURE_FIELDS.filter((f) => unsure.has(f)), // 按固定顺序排好
  };
}

// 把“不确定”的字段名写成中文，比如 “付款方式、日期”
function unsureText(r) {
  return r.unsure
    .map((f) => (f === 'payment' ? TYPE_TEXT[r.type].paymentLabel : AI_UNSURE_NAMES[f]))
    .join('、');
}

// 账本里是不是已经有一笔一样的（同一天、同类型、同金额、同币种）——可能是重复记了
function looksDuplicate(r) {
  return data.records.some((x) =>
    x.date === r.date &&
    (isIncome(x) ? 'income' : 'expense') === r.type &&
    x.currency === r.currency &&
    toCents(x.amount) === toCents(r.amount)
  );
}

// 读一张图片：缩小到长边不超过 AI_IMAGE_MAX_SIDE，转成 JPEG。
// 返回 { dataUrl（给缩略图用）, data（去掉开头的纯 base64，发给 AI 用） }
function prepareImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, AI_IMAGE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      // canvas 是网页里的“画布”：把图片按新尺寸画上去，再导出成 JPEG
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; // 透明的 PNG 截图垫上白底
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      resolve({ dataUrl, data: dataUrl.slice(dataUrl.indexOf(',') + 1), width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('这张图片打不开，换一张试试'));
    };
    img.src = url;
  });
}

// 选好图片后：缩小、显示缩略图
async function handleAiFile() {
  const file = els.aiFile.files[0];
  els.aiFile.value = ''; // 清空，下次选同一张图片也能触发
  if (!file) return;
  try {
    aiImage = await prepareImage(file);
    els.aiPreviewImg.src = aiImage.dataUrl;
    els.aiPreview.hidden = false;
    setAiStatus('');
  } catch (err) {
    setAiImage(null);
    setAiStatus(err.message, 'error');
  }
}

// 去掉选好的图片
function setAiImage(image) {
  aiImage = image;
  els.aiPreview.hidden = !image;
  if (!image) els.aiPreviewImg.removeAttribute('src');
}

// 处理 AI 的识别结果 { records: [...], message }（直接识别、Claude App 中转都用它）。
// 识别出至少一笔时返回 true
function showAiResult(result) {
  aiCandidates = [];
  renderAiResults();
  const rawRecords = result && Array.isArray(result.records) ? result.records : [];
  const cleaned = rawRecords.map(cleanAiRecord).filter(Boolean);
  const dropped = rawRecords.length - cleaned.length;
  const droppedText = dropped > 0 ? `\n有 ${dropped} 笔的金额或日期不对，已跳过。` : '';

  if (cleaned.length === 0) {
    const reason = result && typeof result.message === 'string' && result.message ? result.message : '没有找到可以记账的内容';
    setAiStatus(reason + droppedText, 'error');
    return false;
  }

  if (cleaned.length === 1) {
    // 只有一笔：填进下面的表格，让用户检查后自己点“记一笔”
    const r = cleaned[0];
    fillForm(r);
    let message = '✓ 已填到下面的表格里，请检查后点“记一笔”。' + droppedText;
    if (r.unsure.length > 0) message += `\n⚠️ AI 不太确定：${unsureText(r)}`;
    if (looksDuplicate(r)) message += '\n⚠️ 这天已经记过一笔同样金额的，小心重复';
    setAiStatus(message, 'ok');
    els.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    // 好几笔：列成清单让用户勾选。可能重复的默认不勾
    aiCandidates = cleaned.map((r) => {
      const duplicate = looksDuplicate(r);
      return { ...r, key: makeId(), duplicate, checked: !duplicate };
    });
    setAiStatus(`识别出 ${cleaned.length} 笔，勾选要保存的，再点下面的“保存”。${droppedText}`, 'ok');
    renderAiResults();
  }
  return true;
}

// 点“识别”（填了密钥时）
async function handleAiSubmit() {
  const text = els.aiText.value.trim();
  if (!text && !aiImage) {
    setAiStatus('先打一句话，或者选一张图片', 'error');
    return;
  }
  aiCandidates = [];
  renderAiResults();
  setAiBusy(true);
  setAiStatus('识别中，一般要几秒钟…');
  try {
    const result = await callClaude(text, aiImage);
    if (showAiResult(result)) {
      // 识别成功：清空输入框和图片，准备下一次
      els.aiText.value = '';
      setAiImage(null);
    }
  } catch (err) {
    setAiStatus(err.message, 'error');
  } finally {
    setAiBusy(false);
  }
}

// ---- 免费用法：Claude App 中转 ----

// 说明的第一行。读取回答时如果看到它，说明用户粘贴的还是说明本身，不是 Claude 的回答
const BRIDGE_MARK = '【记账本 · 请帮我识别收支】';

// 生成复制给 Claude App 的说明：规则和直接识别时一样，再加上回答格式和今天的日期
function buildBridgePrompt() {
  const today = todayString();
  const weekday = WEEKDAYS[parseDate(today).getDay()];
  const example = {
    records: [{ type: 'expense', amount: 23.5, currency: 'EUR', date: today, category: CATEGORIES[0], payment: BANK_CARD, note: '超市买菜', unsure: [] }],
    message: '识别出 1 笔',
  };
  return [
    BRIDGE_MARK,
    buildAiSystemPrompt(),
    '',
    '回答格式：只回复一个 JSON 代码块，不要写别的话。格式和这个例子一样：',
    '```json',
    JSON.stringify(example),
    '```',
    '- type：expense（支出）或 income（收入）',
    '- amount：数字，不带货币符号',
    '- currency：EUR 或 CNY',
    '- date：YYYY-MM-DD',
    '- category、payment：只能用上面列出的名字，一字不差',
    `- unsure：从 ${AI_UNSURE_FIELDS.join('、')} 里选，没有就是 []`,
    '',
    `今天是 ${today}（${weekday}）。如果过了几天还在这个对话里接着发，以那天的实际日期为准。`,
    '之后我在这个对话里每次发新的内容，都按上面的规则和格式回答。',
    '我要记的是（写在下面，或者在我附上的图片里）：',
    '',
  ].join('\n');
}

// 点“复制给 Claude 的说明”
async function handleAiCopyPrompt() {
  const text = buildBridgePrompt();
  try {
    await navigator.clipboard.writeText(text);
    els.aiPromptText.hidden = true;
    showToast('已复制，去 Claude App 粘贴');
  } catch (err) {
    // 有的浏览器不让网页直接复制：把说明显示出来，让用户自己复制
    els.aiPromptText.value = text;
    els.aiPromptText.hidden = false;
    els.aiPromptText.focus();
    els.aiPromptText.select();
    showToast('请长按框里的文字 → 全选 → 拷贝');
  }
}

// 从 Claude 的回答里找出 JSON 结果。回答里可能还有别的话，所以：
// 先找 ```json 代码块（从后往前试），找不到就取第一个 { 到最后一个 } 之间的内容
function parseAiReply(text) {
  if (text.includes(BRIDGE_MARK)) {
    throw new Error('这是刚才复制的说明，不是 Claude 的回答。请在 Claude App 里点它回答下面的“复制”，再回来读取。');
  }
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1]);
  const candidates = blocks.reverse();
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (start !== -1 && end > start) candidates.push(text.slice(start, end + 1));

  for (const candidate of candidates) {
    let value;
    try {
      value = JSON.parse(candidate.trim());
    } catch (err) {
      continue; // 这一段不是 JSON，试下一段
    }
    if (Array.isArray(value)) return { records: value, message: '' }; // 只回了一个列表也接受
    if (value && Array.isArray(value.records)) return value;
  }
  throw new Error('没找到 Claude 的识别结果。请把 Claude 的整段回答复制过来；如果它没按格式回答，可以跟它说“请按说明只回复 JSON”。');
}

// 点“读取回答”
async function handleAiReadReply() {
  let text = els.aiReply.value.trim();
  // 框里是空的：试着直接读剪贴板（iPhone 会弹出一个“粘贴”小按钮，点一下就行）
  if (!text && navigator.clipboard && navigator.clipboard.readText) {
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch (err) {
      // 不让读也没关系，下面提示用户自己粘贴
    }
  }
  if (!text) {
    setAiStatus('先在 Claude App 里复制它的回答，再点“读取回答”；也可以长按上面的框，选“粘贴”。', 'error');
    return;
  }
  try {
    if (showAiResult(parseAiReply(text))) els.aiReply.value = '';
  } catch (err) {
    // 框里粘贴的是说明本身：清掉，免得下次点“读取回答”还读到它
    if (text.includes(BRIDGE_MARK)) els.aiReply.value = '';
    aiCandidates = [];
    renderAiResults();
    setAiStatus(err.message, 'error');
  }
}

// 画出“识别出好几笔”的清单
function renderAiResults() {
  const box = els.aiResults;
  box.innerHTML = '';
  box.hidden = aiCandidates.length === 0;
  if (aiCandidates.length === 0) return;

  aiCandidates.forEach((c) => {
    const row = el('div', 'ai-item');

    // 左边整块（勾选框 + 图标 + 文字）是一个 label，点哪里都能勾选
    const main = el('label', 'ai-item-main');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = c.checked;
    check.dataset.key = c.key;
    check.setAttribute('aria-label', `保存这一笔：${c.category} ${formatMoney(c.amount, c.currency)}`);

    // 文字部分：第一行“图标 分类 …… 金额”，下面是日期、账户、备注和提醒。
    // 小屏手机上一行放不下太多东西，所以金额和分类放在同一行，不单独占一列
    const income = c.type === 'income';
    const top = el('span', 'ai-item-top');
    top.append(
      el('span', 'record-title', `${CATEGORY_ICONS[c.category] || '📦'} ${c.category}`),
      el('span', income ? 'record-amount income' : 'record-amount', (income ? '+' : '') + formatMoney(c.amount, c.currency))
    );
    const subParts = [shortDate(c.date), c.payment];
    if (c.note) subParts.push(c.note);
    const text = el('span', 'record-text');
    text.append(top, el('span', 'record-sub', subParts.join(' · ')));
    if (c.unsure.length > 0) text.append(el('span', 'ai-warn', `⚠️ 不确定：${unsureText(c)}`));
    if (c.duplicate) text.append(el('span', 'ai-warn', '⚠️ 可能和已记的重复'));

    main.append(check, text);

    // 右边“改”：把这一笔填进表格单独修改，并从清单里拿掉
    const edit = el('button', 'ai-edit', '改');
    edit.type = 'button';
    edit.dataset.edit = c.key;
    edit.setAttribute('aria-label', `修改这一笔：${c.category} ${formatMoney(c.amount, c.currency)}`);

    row.append(main, edit);
    box.append(row);
  });

  const count = aiCandidates.filter((c) => c.checked).length;
  const saveBtn = el('button', 'btn', `保存选中的 ${count} 笔`);
  saveBtn.type = 'button';
  saveBtn.dataset.action = 'ai-save';
  saveBtn.disabled = count === 0;
  const discardBtn = el('button', 'btn btn-secondary', '全部不要');
  discardBtn.type = 'button';
  discardBtn.dataset.action = 'ai-discard';
  box.append(saveBtn, discardBtn);
}

// 清单里的点击、勾选
function handleAiResultsClick(event) {
  const editBtn = event.target.closest('[data-edit]');
  if (editBtn) {
    const c = aiCandidates.find((x) => x.key === editBtn.dataset.edit);
    if (!c) return;
    aiCandidates = aiCandidates.filter((x) => x !== c);
    renderAiResults();
    fillForm(c);
    const left = aiCandidates.length > 0 ? `清单里还剩 ${aiCandidates.length} 笔。` : '';
    setAiStatus(`已把这一笔填到下面的表格里，检查后点“记一笔”。${left}`, 'ok');
    els.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const actionBtn = event.target.closest('[data-action]');
  if (!actionBtn) return;
  if (actionBtn.dataset.action === 'ai-save') saveAiSelected();
  if (actionBtn.dataset.action === 'ai-discard') {
    aiCandidates = [];
    renderAiResults();
    setAiStatus('');
  }
}

function handleAiResultsChange(event) {
  const check = event.target.closest('input[type="checkbox"][data-key]');
  if (!check) return;
  const c = aiCandidates.find((x) => x.key === check.dataset.key);
  if (c) c.checked = check.checked;
  // 只更新按钮上的数字，不重画整个清单（免得勾选框失去焦点）
  const count = aiCandidates.filter((x) => x.checked).length;
  const saveBtn = els.aiResults.querySelector('[data-action="ai-save"]');
  saveBtn.textContent = `保存选中的 ${count} 笔`;
  saveBtn.disabled = count === 0;
}

// 把勾选的几笔一起保存
function saveAiSelected() {
  const chosen = aiCandidates.filter((c) => c.checked);
  if (chosen.length === 0) return;
  const now = Date.now();
  const newRecords = chosen.map((c, i) => ({
    id: makeId(),
    type: c.type,
    amount: c.amount,
    currency: c.currency,
    date: c.date,
    category: c.category,
    payment: c.payment,
    note: c.note,
    createdAt: now + i, // 每笔差 1 毫秒，明细里的先后顺序和清单一样
  }));
  data.records.push(...newRecords);
  if (!saveData()) {
    data.records.splice(data.records.length - newRecords.length); // 没存进去就撤销
    return;
  }
  syncChanged({ upsert: newRecords.map((r) => r.id) });
  aiCandidates = [];
  renderAiResults();
  setAiStatus('');
  renderAll();
  showToast(`已记下 ${newRecords.length} 笔`);
}

// ---------------------------------------------------------
// 12. 多设备同步（Firebase）
// ---------------------------------------------------------
// 登录同一个账号的设备看到同一份账。做法：
//   - 这台设备的 localStorage 仍然是“主账本”，页面都从它读数据。不登录时和以前完全一样，也不联网
//   - 本机改了什么（新增、修改、删除、改预算设置），先记在“待上传清单”（pending）里，再传到云端；
//     云端确认收到后才从清单里划掉。没网时清单留着，有网再传，关掉网页也不会丢
//   - 同时“监听”云端：别的设备改了什么，几秒内就收到，更新到本机
//   - 删除不是真的删掉云端的那条，而是标记 deleted: true（叫“墓碑”），其他设备看到后才知道要删
//   - 只读“上次同步之后变过的”记录（updatedAt 比上次新的），省 Firebase 的免费额度
// 云端的数据放在 users/{账号编号}/records/{记录编号} 和 users/{账号编号}/meta/settings。
// Firestore 的安全规则保证每个账号只能读写自己的那一份（规则见 README）。

// Firebase 项目的配置（Firebase 网站 → 项目设置 → 你的应用 里能看到）。
// 这些不是密码，写在网页代码里没关系，安全靠 Firestore 的规则保证。
// 改成 null 的话，设置页就不显示同步卡片（回到只存本机）
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBIf1MnbdifY22f7_FBO-WDy2p4wIJnp4E',
  authDomain: 'jizhang-ac2f0.firebaseapp.com',
  projectId: 'jizhang-ac2f0',
  storageBucket: 'jizhang-ac2f0.firebasestorage.app',
  messagingSenderId: '435630369997',
  appId: '1:435630369997:web:b40261e47f5b79b74f0d84',
};
// Firebase 官方提供的网页版工具包（Google 自己的网址），只有登录同步时才下载
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/13.5.0/';
const SYNC_STATE_KEY = 'jizhang-sync';           // 这台设备登录的账号和同步进度
const SYNC_PENDING_KEY = 'jizhang-sync-pending'; // 还没传上云端的改动
const SYNC_BATCH_SIZE = 400;                     // 一次最多传几条（Firestore 一批最多 500 条）
const SYNC_OVERLAP = 5 * 60 * 1000;              // 每次打开时多读最近 5 分钟的变化，保险起见

// 本地测试用：只有在自己电脑上（localhost）打开“…/index.html?emulator”时，才连本机的 Firebase 模拟器。
// 放到网上后 hostname 不是 localhost，这两行不起作用
const SYNC_EMULATOR = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulator');
const EMULATOR_CONFIG = { apiKey: 'demo-key', authDomain: 'demo-jizhang.firebaseapp.com', projectId: 'demo-jizhang', appId: 'demo-app' };

let fb = null;             // 加载好的 Firebase：{ auth, db, a: 登录相关函数, f: 数据库相关函数 }
let fbLoading = null;      // 正在下载 Firebase 时的 Promise，避免重复下载
let authReady = false;     // Firebase 是否已经告诉我们“现在登录的是谁（或者没登录）”
let syncUser = null;       // 当前登录的账号，没登录时是 null
let syncUnsubs = [];       // 停止监听云端用的函数
let firstMergeWaiting = false; // 这台设备第一次同步，正在等云端的完整结果
let syncFlushing = false;  // 正在上传
let syncFlushAgain = false; // 上传期间又有新改动，传完再传一次
let syncErrorText = '';    // 最近一次同步出错的原因（给用户看的中文）

// 用哪个 Firebase 项目。还没设置时是 null
function syncConfig() {
  return SYNC_EMULATOR ? EMULATOR_CONFIG : FIREBASE_CONFIG;
}

// ---- 本机保存的同步信息 ----

// { uid: 账号编号, email: 邮箱, since: 上次同步到的云端时间（毫秒） }，没登录过是 null
function loadSyncState() {
  try {
    const s = JSON.parse(localStorage.getItem(SYNC_STATE_KEY));
    if (s && typeof s.uid === 'string' && Number.isFinite(s.since)) return s;
  } catch (err) {
    // 读不出来就当作没登录过
  }
  return null;
}

function saveSyncState(state) {
  try {
    if (state) localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(state));
    else localStorage.removeItem(SYNC_STATE_KEY);
  } catch (err) {
    console.warn('保存同步状态失败', err);
  }
}

// 待上传清单：{ records: { 记录编号: { op: 'upsert'（新增或修改）| 'delete', stamp } }, settings: stamp 或 null }
// stamp 是每次改动的小编号：上传期间同一笔又被改了，编号就不一样，传完不会误把新改动划掉
function loadPending() {
  try {
    const p = JSON.parse(localStorage.getItem(SYNC_PENDING_KEY));
    if (p && p.records && typeof p.records === 'object') return { records: p.records, settings: p.settings || null };
  } catch (err) {
    // 坏了就当作没有
  }
  return { records: {}, settings: null };
}

function savePending(p) {
  try {
    localStorage.setItem(SYNC_PENDING_KEY, JSON.stringify(p));
  } catch (err) {
    console.warn('保存待上传清单失败', err);
  }
}

function pendingCount() {
  const p = loadPending();
  return Object.keys(p.records).length + (p.settings ? 1 : 0);
}

// 本机数据改了以后调用：记进待上传清单，然后马上试着上传。
// 只有这台设备登录了同步才记；没登录时什么都不做（和以前一样只存本机）
function syncChanged({ upsert = [], remove = [], settings = false }) {
  if (!loadSyncState()) return;
  const p = loadPending();
  upsert.forEach((id) => { p.records[id] = { op: 'upsert', stamp: makeId() }; });
  remove.forEach((id) => { p.records[id] = { op: 'delete', stamp: makeId() }; });
  if (settings) p.settings = makeId();
  savePending(p);
  flushPending();
}

// ---- 下载 Firebase、连上账号 ----

// 下载 Firebase 工具包并初始化。只会下载一次
function loadFirebase() {
  if (fb) return Promise.resolve(fb);
  if (!fbLoading) {
    fbLoading = (async () => {
      // import()：运行到这里时才去下载这几个文件（不登录同步的设备就不用下载）
      const [appMod, authMod, fsMod] = await Promise.all([
        import(FIREBASE_SDK + 'firebase-app.js'),
        import(FIREBASE_SDK + 'firebase-auth.js'),
        import(FIREBASE_SDK + 'firebase-firestore.js'),
      ]);
      const app = appMod.initializeApp(syncConfig());
      const auth = authMod.getAuth(app); // 登录状态会自动记在手机上，下次打开不用重新登录
      const db = fsMod.initializeFirestore(app, {});
      if (SYNC_EMULATOR) {
        authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8080);
      }
      fb = { auth, db, a: authMod, f: fsMod };
      // 登录、退出、打开网页时恢复登录，都会调用 handleAuthChange
      authMod.onAuthStateChanged(auth, handleAuthChange);
      return fb;
    })();
    fbLoading.catch(() => {
      fbLoading = null; // 下载失败（比如没网），下次再试
    });
  }
  return fbLoading;
}

// 打开网页时：这台设备之前登录过，就自动连上
function startSync() {
  if (!syncConfig()) return;
  syncErrorText = '';
  renderSyncUI();
  loadFirebase().catch((err) => {
    syncErrorText = syncErrorMessage(err);
    renderSyncUI();
  });
}

// Firebase 告诉我们登录的账号变了（或者没登录）
function handleAuthChange(user) {
  authReady = true;
  stopListening();
  syncUser = user;
  if (user) {
    let state = loadSyncState();
    if (!state || state.uid !== user.uid) {
      // 这台设备第一次登录这个账号：从头同步。之前别的账号留下的待上传清单不能传到这个账号里
      state = { uid: user.uid, email: user.email || '', since: 0 };
      saveSyncState(state);
      savePending({ records: {}, settings: null });
    }
    syncErrorText = '';
    startListening(state);
    flushPending();
  }
  renderSyncUI();
}

// ---- 云端 → 本机 ----

function recordsCollection() {
  return fb.f.collection(fb.db, 'users', syncUser.uid, 'records');
}

function settingsDoc() {
  return fb.f.doc(fb.db, 'users', syncUser.uid, 'meta', 'settings');
}

// 开始监听云端的变化
function startListening(state) {
  const f = fb.f;
  firstMergeWaiting = state.since === 0;
  // 只要上次同步之后变过的记录（第一次 since 是 0，就是全部）
  const from = Math.max(0, state.since - SYNC_OVERLAP);
  const q = f.query(recordsCollection(), f.where('updatedAt', '>=', f.Timestamp.fromMillis(from)));
  // includeMetadataChanges：结果从“临时的”变成“服务器确认的”时也通知我们
  const options = { includeMetadataChanges: true };
  syncUnsubs.push(
    f.onSnapshot(q, options, handleRecordsSnapshot, handleListenError),
    f.onSnapshot(settingsDoc(), options, handleSettingsSnapshot, handleListenError)
  );
}

function stopListening() {
  syncUnsubs.forEach((unsub) => unsub());
  syncUnsubs = [];
  firstMergeWaiting = false;
}

function handleListenError(err) {
  console.warn('同步监听出错', err);
  syncErrorText = syncErrorMessage(err);
  renderSyncUI();
}

// 把一条云端的记录放进本机（更新、新增或删除）。本机有变化时返回 true
function applyRemoteRecord(id, d, pending) {
  if (pending.records[id]) return false; // 本机的改动还没传上去，以本机的为准
  const index = data.records.findIndex((r) => r.id === id);
  if (d.deleted) {
    if (index === -1) return false;
    data.records.splice(index, 1);
    return true;
  }
  let record;
  try {
    record = normalizeRecord({ ...d, id }, 0, new Set()); // 和导入备份一样检查一遍
  } catch (err) {
    console.warn('云端有一条记录格式不对，跳过', id, err);
    return false;
  }
  if (index === -1) {
    data.records.push(record);
    return true;
  }
  if (JSON.stringify(data.records[index]) === JSON.stringify(record)) return false;
  data.records[index] = record;
  return true;
}

// 云端“记录”有变化
function handleRecordsSnapshot(snap) {
  if (firstMergeWaiting) {
    if (snap.metadata.fromCache) return; // 还没拿到服务器的完整结果，先等等
    firstMergeWaiting = false;
    firstMerge(snap);
    return;
  }
  const pending = loadPending();
  let changed = false;
  let maxTime = 0;
  snap.docChanges().forEach((change) => {
    // removed：只是暂时不在查询结果里（本机刚写、服务器时间还没定时会这样），不是删除。
    // 真正的删除是“墓碑”（deleted: true），走下面的 added / modified
    if (change.type === 'removed') return;
    changed = applyRemoteRecord(change.doc.id, change.doc.data(), pending) || changed;
    maxTime = Math.max(maxTime, serverTime(change.doc));
  });
  // 只有服务器确认过的结果，才拿来更新“同步到哪里了”
  afterRemoteChange(changed, snap.metadata.fromCache ? 0 : maxTime);
}

// 云端确认过的修改时间（毫秒）。本机刚写、服务器还没确认的是 0
function serverTime(docSnap) {
  if (docSnap.metadata.hasPendingWrites) return 0;
  const t = docSnap.get('updatedAt');
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

// 收到云端变化后：保存、更新页面、记下同步到哪里了
function afterRemoteChange(changed, maxTime) {
  if (changed) {
    saveData();
    // 正在修改的那一笔被别的设备删掉了
    if (editingId && !data.records.some((r) => r.id === editingId)) {
      resetForm();
      showToast('正在修改的这笔已在其他设备上删除');
    }
    renderAddSummary();
    renderList();
    renderStats();
    els.recordCount.textContent = `目前一共有 ${data.records.length} 笔记录。`;
  }
  const state = loadSyncState();
  if (state && maxTime > state.since) {
    state.since = maxTime;
    saveSyncState(state);
  }
  renderSyncUI();
}

// 这台设备第一次同步：把本机原有的记录和云端的合在一起
function firstMerge(snap) {
  const cloudIds = new Set(snap.docs.map((d) => d.id));
  const cloudLive = snap.docs.filter((d) => !d.get('deleted')).length;
  const localOnly = data.records.filter((r) => !cloudIds.has(r.id));

  let upload = true;
  if (localOnly.length > 0 && cloudLive > 0) {
    upload = confirm(
      `这台设备上有 ${localOnly.length} 笔记录还不在云端（云端已有 ${cloudLive} 笔）。\n\n` +
        '点“确定”：把这些也加到云端，所有设备都会看到。\n' +
        `点“取消”：丢掉这台设备上的这 ${localOnly.length} 笔，只用云端的记录。`
    );
  }
  if (!upload) {
    const drop = new Set(localOnly.map((r) => r.id));
    data.records = data.records.filter((r) => !drop.has(r.id));
    const p = loadPending(); // 这期间刚记的、也被丢掉的，不用再上传
    drop.forEach((id) => { delete p.records[id]; });
    savePending(p);
  }

  const pending = loadPending();
  let maxTime = 0;
  snap.docs.forEach((docSnap) => {
    applyRemoteRecord(docSnap.id, docSnap.data(), pending);
    maxTime = Math.max(maxTime, serverTime(docSnap));
  });
  saveData();
  if (upload && localOnly.length > 0) {
    syncChanged({ upsert: localOnly.map((r) => r.id) });
    showToast(`已把这台设备上的 ${localOnly.length} 笔记录传到云端`);
  }
  afterRemoteChange(true, maxTime);
}

// 云端“预算设置”有变化
function handleSettingsSnapshot(snap) {
  if (snap.metadata.fromCache) return; // 只认服务器的结果
  if (loadPending().settings) return;  // 本机的设置还没传上去，以本机的为准
  if (!snap.exists()) {
    syncChanged({ settings: true }); // 云端还没有设置：把本机的传上去
    return;
  }
  const s = snap.data();
  if (!isDateString(s.bankStart) || !Number.isFinite(s.bankInitial) || s.bankInitial < 0) return;
  // 旧版本（第 13 版）传上来的设置没有结束日期，按一年算
  const cloud = { bankStart: s.bankStart, bankEnd: validBankEnd(s.bankStart, s.bankEnd), bankInitial: s.bankInitial };
  const local = data.settings;
  if (cloud.bankStart === local.bankStart && cloud.bankEnd === local.bankEnd && cloud.bankInitial === local.bankInitial) return;
  data.settings = cloud;
  saveData();
  renderStats();
  // 用户正在设置页填写时不打断，免得填到一半被改掉
  if (![els.bankStart, els.bankEnd, els.bankInitial].includes(document.activeElement)) renderSettings();
}

// ---- 本机 → 云端 ----

// 把待上传清单传到云端。传完一批、服务器确认后，才从清单里划掉
async function flushPending() {
  renderSyncUI();
  if (!fb || !syncUser) return;
  if (syncFlushing) {
    syncFlushAgain = true;
    return;
  }
  syncFlushing = true;
  try {
    let keepGoing = true;
    while (keepGoing) {
      syncFlushAgain = false;
      const p = loadPending();
      const ids = Object.keys(p.records).slice(0, SYNC_BATCH_SIZE);
      const sendSettings = Boolean(p.settings) && ids.length < SYNC_BATCH_SIZE;
      if (ids.length === 0 && !sendSettings) break;

      const f = fb.f;
      const batch = f.writeBatch(fb.db);
      ids.forEach((id) => {
        const ref = f.doc(recordsCollection(), id);
        const record = data.records.find((r) => r.id === id);
        if (p.records[id].op === 'delete' || !record) {
          batch.set(ref, { deleted: true, updatedAt: f.serverTimestamp() });
        } else {
          const fields = { ...record, updatedAt: f.serverTimestamp() };
          delete fields.id; // 编号已经是云端文档的名字，不用再存一遍
          batch.set(ref, fields);
        }
      });
      if (sendSettings) {
        batch.set(settingsDoc(), {
          bankStart: data.settings.bankStart,
          bankEnd: data.settings.bankEnd,
          bankInitial: data.settings.bankInitial,
          updatedAt: f.serverTimestamp(),
        });
      }
      // 等服务器确认收到。没网时会一直等，有网后自动发出去
      await batch.commit();
      if (!loadSyncState()) return; // 等的期间已经退出登录了

      // 划掉传上去的。传的期间又改过的（stamp 变了）留着，下一轮再传
      const now = loadPending();
      ids.forEach((id) => {
        if (now.records[id] && now.records[id].stamp === p.records[id].stamp) delete now.records[id];
      });
      if (sendSettings && now.settings === p.settings) now.settings = null;
      savePending(now);
      syncErrorText = '';
      renderSyncUI();
      keepGoing = syncFlushAgain || pendingCount() > 0;
    }
  } catch (err) {
    console.warn('上传到云端失败', err);
    syncErrorText = syncErrorMessage(err);
  } finally {
    syncFlushing = false;
    renderSyncUI();
  }
}

// ---- 登录、注册、退出 ----

// 把 Firebase 的错误翻译成中文
function syncErrorMessage(err) {
  const code = (err && err.code) || '';
  const messages = {
    'auth/invalid-email': '邮箱格式不对',
    'auth/missing-password': '请输入密码',
    'auth/invalid-credential': '邮箱或密码不对',
    'auth/invalid-login-credentials': '邮箱或密码不对',
    'auth/wrong-password': '邮箱或密码不对',
    'auth/user-not-found': '邮箱或密码不对',
    'auth/email-already-in-use': '这个邮箱已经注册过了，直接点“登录”就行',
    'auth/weak-password': '密码太短了，至少要 6 位',
    'auth/password-does-not-meet-requirements': '密码太简单了，换一个长一点的',
    'auth/network-request-failed': '联网失败，请检查网络后再试',
    'auth/too-many-requests': '试的次数太多了，请过一会儿再试',
    'auth/admin-restricted-operation': '这个记账本不开放注册新账号',
    'auth/operation-not-allowed': 'Firebase 里还没启用“电子邮件/密码”登录',
    'auth/user-disabled': '这个账号已被停用',
    'permission-denied': '云端拒绝访问：请检查 Firestore 的安全规则，改好后刷新页面',
    'not-found': '云端还没有数据库：请在 Firebase 里创建 Firestore Database，建好后刷新页面',
    unavailable: '连不上云端，有网后会自动重试',
    unauthenticated: '登录已失效，请重新登录',
  };
  if (messages[code]) return messages[code];
  if (!fb) return '加载同步功能失败，请检查网络后再试';
  return `同步出错了（${code || (err && err.message) || '未知原因'}）`;
}

function setSyncBusy(busy) {
  els.syncLoginBtn.disabled = busy;
  els.syncRegisterBtn.disabled = busy;
  els.syncResetBtn.disabled = busy;
}

// 点“登录”或“注册新账号”
async function syncSignIn(register) {
  const email = els.syncEmail.value.trim();
  const password = els.syncPassword.value;
  if (!email || !password) {
    els.syncError.textContent = '请填写邮箱和密码';
    return;
  }
  els.syncError.textContent = '';
  setSyncBusy(true);
  try {
    await loadFirebase();
    if (register) await fb.a.createUserWithEmailAndPassword(fb.auth, email, password);
    else await fb.a.signInWithEmailAndPassword(fb.auth, email, password);
    // 登录成功后 Firebase 会调用 handleAuthChange，开始同步
    els.syncPassword.value = '';
    showToast(register ? '注册成功，已登录' : '已登录，开始同步');
  } catch (err) {
    els.syncError.textContent = syncErrorMessage(err);
  } finally {
    setSyncBusy(false);
  }
}

// 点“忘记密码？”：Firebase 会给这个邮箱发一封重设密码的邮件
async function handleSyncReset() {
  const email = els.syncEmail.value.trim();
  if (!email) {
    els.syncError.textContent = '先在上面填好注册时用的邮箱，再点“忘记密码”';
    return;
  }
  els.syncError.textContent = '';
  setSyncBusy(true);
  try {
    await loadFirebase();
    await fb.a.sendPasswordResetEmail(fb.auth, email);
    showToast('已发送重设密码的邮件，请查收（也看看垃圾邮件）');
  } catch (err) {
    els.syncError.textContent = syncErrorMessage(err);
  } finally {
    setSyncBusy(false);
  }
}

// 点“退出登录”。clearLocal 为 true 时，同时清除这台设备上的记录（云端的不受影响）
async function handleSyncLogout(clearLocal) {
  const n = pendingCount();
  if (n > 0 && !confirm(`还有 ${n} 处改动没传到云端，退出后它们只留在这台设备上，不会出现在其他设备。确定退出吗？`)) return;
  if (clearLocal && !confirm('确定退出，并清除这台设备上的全部记账记录吗？\n云端的记录不受影响，下次登录会回来。')) return;

  stopListening();
  saveSyncState(null);
  try {
    localStorage.removeItem(SYNC_PENDING_KEY);
  } catch (err) {
    // 删不掉也没关系
  }
  if (fb) {
    try {
      await fb.a.signOut(fb.auth);
    } catch (err) {
      console.warn('退出登录失败', err);
    }
  }
  syncUser = null;
  syncErrorText = '';
  if (clearLocal) {
    data = createEmptyData();
    saveData();
    resetForm();
    renderAll();
  }
  renderSyncUI();
  showToast(clearLocal ? '已退出，这台设备上的记录已清除' : '已退出登录');
}

// ---- 显示同步状态 ----

function renderSyncUI() {
  const configured = Boolean(syncConfig());
  els.syncCard.hidden = !configured;
  const state = loadSyncState();
  // 这台设备算“已登录”：Firebase 说已登录；或者之前登录过、Firebase 还没连上（比如没网）
  const loggedIn = configured && (Boolean(syncUser) || (Boolean(state) && !authReady));
  els.syncLogin.hidden = loggedIn;
  els.syncInfo.hidden = !loggedIn;
  els.backupSyncNote.hidden = !loggedIn;
  els.syncBadge.hidden = !loggedIn;
  if (!loggedIn) {
    // 之前登录过、但登录已经失效（比如很久没用）：把邮箱填好，提示重新登录
    if (state && authReady && !els.syncEmail.value) els.syncEmail.value = state.email;
    return;
  }

  els.syncUserEmail.textContent = (syncUser && syncUser.email) || (state && state.email) || '';
  const n = pendingCount();
  const waiting = n > 0 ? `，有 ${n} 处改动等联网后上传` : '';
  let text;
  let kind; // ok：已同步；busy：同步中；error：出问题
  if (syncErrorText) {
    text = `⚠️ ${syncErrorText}${n > 0 ? `（有 ${n} 处改动还没上传）` : ''}`;
    kind = 'error';
  } else if (!navigator.onLine) {
    text = `没联网${waiting}；这台设备上照样能记`;
    kind = 'error';
  } else if (!syncUser || firstMergeWaiting || n > 0) {
    text = n > 0 ? `同步中…（还有 ${n} 处改动）` : '正在连接云端…';
    kind = 'busy';
  } else {
    text = '✓ 已同步';
    kind = 'ok';
  }
  els.syncStatus.textContent = text;
  els.syncStatus.className = `sync-status ${kind}`;
  els.syncBadge.textContent = { ok: '☁️ ✓', busy: '☁️ …', error: '☁️ ⚠️' }[kind];
  els.syncBadge.className = `sync-badge ${kind}`;
  els.syncBadge.setAttribute('aria-label', `同步状态：${text}`);
}

// ---------------------------------------------------------
// 13. 检查网页有没有新版本
// ---------------------------------------------------------
// 手机浏览器会把网页文件存起来（缓存），改了代码以后手机上可能一段时间里还是老样子。
// 所以每次打开时，悄悄去服务器拿一下最新的 index.html，看看里面的版本号（app.js?v=几）。
// 和手机上正在用的版本号不一样，就在页面顶部提示“有新版本”，点一下就更新。

// 从一段文字里找出 “app.js?v=7” 里的版本号 “7”，找不到返回 null
function findVersion(text) {
  const match = String(text).match(/app\.js\?v=([\w.-]+)/);
  return match ? match[1] : null;
}

// 手机上正在用的版本号：从当前页面的 <script src="app.js?v=7"> 里读出来
const APP_VERSION = findVersion(document.querySelector('script[src*="app.js"]').getAttribute('src'));

async function checkForUpdate() {
  try {
    // cache: 'no-store'：不用手机里存的旧文件，直接问服务器要最新的
    const response = await fetch('index.html', { cache: 'no-store' });
    if (!response.ok) return;
    const latest = findVersion(await response.text());
    if (latest && latest !== APP_VERSION) els.updateBanner.hidden = false;
  } catch (err) {
    // 没网就下次再查
  }
}

// 点“点这里更新”：把手机里存的旧网页换成新的，再重新打开页面。
// 只更新网页本身，记账数据存在 localStorage 里，不受影响
async function applyUpdate() {
  els.updateBtn.disabled = true;
  els.updateBtn.textContent = '正在更新…';
  try {
    // cache: 'reload'：从服务器重新下载，并顺便把手机里存的旧文件换掉。
    // 网址 “/jizhang/” 和 “/jizhang/index.html” 在浏览器眼里是两个文件，所以两个都换
    await Promise.all([fetch('./', { cache: 'reload' }), fetch('index.html', { cache: 'reload' })]);
  } catch (err) {
    // 下载失败也照样重新打开，最多还是旧版
  }
  location.reload();
}

// ---------------------------------------------------------
// 14. 启动：绑定各种点击事件，第一次画出页面
// ---------------------------------------------------------
function init() {
  // 生成付款方式按钮；分类按钮由 resetForm 里的 applyType 生成（支出、收入的分类不一样）
  renderOptions(els.paymentOptions, 'payment', PAYMENTS);
  resetForm();

  // 底部导航栏
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => showPage(tab.dataset.page));
  });

  // 记一笔
  els.form.addEventListener('submit', handleSubmit);
  els.cancelBtn.addEventListener('click', () => {
    resetForm();
    showPage('list');
  });
  // 用户一改表单（打字、切换币种等），就把之前的红字提示清掉，
  // 并更新金额前面的符号和“约合多少欧元”
  els.form.addEventListener('input', () => {
    els.formError.textContent = '';
    renderAmountHint();
  });
  // 切换“支出 / 收入”时，换成对应的分类按钮和文字
  els.form.querySelectorAll('input[name="type"]').forEach((input) => {
    input.addEventListener('change', () => applyType(getRadio('type')));
  });

  // 月份切换（明细页和统计页的按钮都在这里处理）
  document.querySelectorAll('[data-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.month);
      currentMonth = delta === 0 ? monthKey(todayString()) : shiftMonth(currentMonth, delta);
      renderList();
      renderStats();
    });
  });

  // 明细列表：所有记录共用一个点击监听（叫“事件委托”），
  // 看点到的是哪个按钮（data-action）、哪笔记录（data-id）
  els.listContainer.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'edit') startEdit(btn.dataset.id);
    if (btn.dataset.action === 'delete') deleteRecord(btn.dataset.id);
  });

  // 设置、导出、导入
  els.settingsForm.addEventListener('submit', handleSettingsSubmit);
  // 选了日期就马上更新“一共多少天”（有的手机只触发 change，有的只触发 input，所以两个都听）
  [els.bankStart, els.bankEnd].forEach((input) => {
    input.addEventListener('input', updateBankEndHint);
    input.addEventListener('change', updateBankEndHint);
  });
  els.bankQuick.addEventListener('click', handleBankQuick);
  els.rateBtn.addEventListener('click', handleRateRefresh);
  els.exportBtn.addEventListener('click', exportData);
  els.shareBtn.hidden = !canShareFiles();
  els.shareBtn.addEventListener('click', shareData);
  els.importBtn.addEventListener('click', () => els.importFile.click());
  els.importFile.addEventListener('change', () => {
    const file = els.importFile.files[0];
    if (file) importData(file);
    els.importFile.value = ''; // 清空，这样下次选同一个文件也能触发
  });

  // AI 智能录入
  els.aiSetupBtn.addEventListener('click', () => showPage('settings'));
  els.aiCopyBtn.addEventListener('click', handleAiCopyPrompt);
  els.aiReadBtn.addEventListener('click', handleAiReadReply);
  els.aiPhotoBtn.addEventListener('click', () => els.aiFile.click());
  els.aiFile.addEventListener('change', handleAiFile);
  els.aiRemoveImage.addEventListener('click', () => setAiImage(null));
  els.aiBtn.addEventListener('click', handleAiSubmit);
  els.aiResults.addEventListener('click', handleAiResultsClick);
  els.aiResults.addEventListener('change', handleAiResultsChange);
  els.aiKeyForm.addEventListener('submit', handleAiKeySubmit);
  els.aiKeyDelete.addEventListener('click', handleAiKeyDelete);
  els.aiKey.addEventListener('input', () => {
    els.aiKeyError.textContent = '';
  });

  // 多设备同步
  els.syncLogin.addEventListener('submit', (event) => {
    event.preventDefault();
    syncSignIn(false);
  });
  els.syncRegisterBtn.addEventListener('click', () => syncSignIn(true));
  els.syncResetBtn.addEventListener('click', handleSyncReset);
  els.syncLogoutBtn.addEventListener('click', () => handleSyncLogout(false));
  els.syncLogoutClearBtn.addEventListener('click', () => handleSyncLogout(true));
  els.syncBadge.addEventListener('click', () => showPage('settings'));
  els.syncLogin.addEventListener('input', () => {
    els.syncError.textContent = '';
  });
  // 网络断了 / 恢复了：更新状态；恢复时把没传上去的补传
  window.addEventListener('offline', renderSyncUI);
  window.addEventListener('online', () => {
    if (loadSyncState() && !fb) startSync();
    else flushPending();
  });
  renderSyncUI();
  // 这台设备之前登录过同步：自动连上云端
  if (loadSyncState()) startSync();

  // 手机上网页常常在后台放好几天。再次切回来时：
  // 如果表单是空的，把日期更新成今天，并刷新各种“今天 / 本月”的数字
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!editingId && els.amount.value === '') els.date.value = todayString();
    renderAddSummary();
    renderList();
    renderStats();
    if (rateIsStale()) fetchRate(); // 汇率太旧了就顺便更新一下
    checkForUpdate();               // 顺便看看网页有没有新版本
  });

  // 请求浏览器“尽量不要自动清理本网站的数据”（不是所有浏览器都支持，不支持也没关系）
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  renderAll();

  // 每次打开网页都联网取一次最新汇率（取的时候页面照常能用，取到后自动刷新显示）
  fetchRate();

  // 网页版本：设置页显示当前版本号；检查服务器上有没有更新的版本
  els.appVersion.textContent = `当前网页版本：第 ${APP_VERSION} 版`;
  els.updateBtn.addEventListener('click', applyUpdate);
  checkForUpdate();
}

init();
