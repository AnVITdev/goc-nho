/*
 * Góc nhỏ — dashboard.js
 * Tổng hợp chỉ đọc cho trang chủ cả 5 ứng dụng:
 *   - Nhịp Học (nhip-hoc/v1): phút tập trung hôm nay.
 *   - Thẻ Nhớ (the-nho/v1): số thẻ cần ôn hôm nay.
 *   - GPA La Bàn (gpa-la-ban/v1): GPA hiện tại theo mục tiêu đã lưu.
 *   - Sổ Thu Chi (so-thu-chi/v1): số dư tháng này — chỉ trả số tiền khi
 *     include gọi với showMoney = true; mặc định bị che.
 *   - Thực Đơn Tuần (thuc-don-tuan/v1): số món đã lên kế hoạch tuần này
 *     và số nguyên liệu chưa mua.
 * Tệp này không bao giờ ghi vào storage.
 *
 * Trình duyệt: nạp assets/js/core.js của 5 ứng dụng trước, rồi nạp tệp
 * này; dùng window.GocNhoDashboard.summarizeDashboard().
 * Node: module.exports (giống pattern của các core).
 *
 * Mỗi công cụ trả trạng thái riêng { status, value, error }:
 *   'ok'    — đọc và tính được; value là số (có thể là 0 một cách hợp lệ),
 *             riêng Sổ Thu Chi bị che tiền thì value là null và masked=true.
 *   'empty' — chưa có khóa trong storage; value là null.
 *   'error' — storage/JSON/core hỏng; value là null, không bị biến thành 0.
 *             error chứa thông báo tiếng Việt.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.GocNhoDashboard = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var NHIP_HOC_KEY = 'nhip-hoc/v1';
  var THE_NHO_KEY = 'the-nho/v1';
  var GPA_KEY = 'gpa-la-ban/v1';
  var SO_THU_CHI_KEY = 'so-thu-chi/v1';
  var THUC_DON_KEY = 'thuc-don-tuan/v1';
  var GHI_CHU_KEY = 'ghi-chu/v1';
  var THOI_QUEN_KEY = 'thoi-quen/v1';
  var TIEN_ICH_KEY = 'tien-ich/v1';
  var UNG_TUYEN_KEY = 'ung-tuyen/v1';
  var BIEN_BAN_KEY = 'bien-ban/v1';
  var OKR_KEY = 'okr/v1';
  var HOME_PREFS_KEY = 'goc-nho-home/v1';

  var STORAGE_KEYS = {
    nhipHoc: NHIP_HOC_KEY,
    theNho: THE_NHO_KEY,
    gpa: GPA_KEY,
    soThuChi: SO_THU_CHI_KEY,
    thucDon: THUC_DON_KEY,
    ghiChu: GHI_CHU_KEY,
    thoiQuen: THOI_QUEN_KEY,
    tienIch: TIEN_ICH_KEY,
    ungTuyen: UNG_TUYEN_KEY,
    bienBan: BIEN_BAN_KEY,
    okr: OKR_KEY
  };

  /* ---------- Đăng ký công cụ (nguồn chung cho trang chủ) ---------- */

  var TOOLS = [
    {
      id: 'nhip-hoc', name: 'Nhịp Học', href: 'nhip-hoc/index.html',
      group: 'Học tập', widget: 'nhipHoc', accent: '#ffcf86',
      description: 'Hẹn giờ tập trung và theo dõi từng phiên học.',
      quickHref: 'nhip-hoc/index.html#task-text', quickLabel: 'Thêm việc học'
    },
    {
      id: 'the-nho', name: 'Thẻ Nhớ', href: 'the-nho/index.html',
      group: 'Học tập', widget: 'theNho', accent: '#c4d5ff',
      description: 'Ôn lại các thẻ đến hạn hôm nay.',
      quickHref: 'the-nho/index.html#card-front', quickLabel: 'Thêm thẻ mới'
    },
    {
      id: 'gpa-la-ban', name: 'GPA La Bàn', href: 'gpa-la-ban/index.html',
      group: 'Học tập', widget: 'gpa', accent: '#c6e7d8',
      description: 'Tính điểm cần đạt cho mục tiêu GPA.',
      quickHref: 'gpa-la-ban/index.html#course-name', quickLabel: 'Thêm môn học'
    },
    {
      id: 'so-thu-chi', name: 'Sổ Thu Chi', href: 'so-thu-chi/index.html',
      group: 'Tài chính', widget: 'soThuChi', accent: '#ffcbba',
      description: 'Ghi khoản thu chi và xem số dư.',
      quickHref: 'so-thu-chi/index.html#tx-amount', quickLabel: 'Ghi khoản thu chi'
    },
    {
      id: 'thuc-don-tuan', name: 'Thực Đơn Tuần', href: 'thuc-don-tuan/index.html',
      group: 'Đời sống', widget: 'thucDon', accent: '#e3dc96',
      description: 'Xếp món cho cả tuần và lập danh sách đi chợ.',
      quickHref: 'thuc-don-tuan/index.html#recipe-name', quickLabel: 'Thêm món mới'
    },
    {
      id: 'ghi-chu', name: 'Ghi chú', href: 'ghi-chu/index.html',
      group: 'Học tập', widget: 'ghiChu', accent: '#ffd6a5',
      description: 'Sổ ghi chú theo môn, liên kết và ôn bằng thẻ.',
      quickHref: 'ghi-chu/index.html#note-title', quickLabel: 'Viết ghi chú'
    },
    {
      id: 'thoi-quen', name: 'Thói Quen', href: 'thoi-quen/index.html',
      group: 'Đời sống', widget: 'thoiQuen', accent: '#b8e6c9',
      description: 'Thói quen theo ngày, chuỗi có ngày nghỉ và nhật ký.',
      quickHref: 'thoi-quen/index.html#habit-name', quickLabel: 'Thêm thói quen'
    },
    {
      id: 'van-phong', name: 'Văn Phòng Hôm Nay', href: 'van-phong/index.html',
      group: 'Công việc', widget: 'vanPhong', accent: '#bcd8ff',
      description: 'Trang lớn tổng hợp ngày làm việc: việc hôm nay, họp, phỏng vấn, mục tiêu quý và tiền tháng.',
      quickHref: 'van-phong/index.html', quickLabel: 'Mở văn phòng hôm nay'
    },
    {
      id: 'ung-tuyen', name: 'Ứng Tuyển', href: 'ung-tuyen/index.html',
      group: 'Công việc', widget: 'ungTuyen', accent: '#ffd9c2',
      description: 'Theo dõi hồ sơ theo giai đoạn, lịch phỏng vấn và mức lương mong muốn.',
      quickHref: 'ung-tuyen/index.html#job-company', quickLabel: 'Thêm hồ sơ ứng tuyển'
    },
    {
      id: 'bien-ban', name: 'Biên Bản Họp', href: 'bien-ban/index.html',
      group: 'Công việc', widget: 'bienBan', accent: '#d3e7ff',
      description: 'Ghi quyết định và đầu việc sau họp, chuyển đầu việc thành nhiệm vụ.',
      quickHref: 'bien-ban/index.html#meeting-title', quickLabel: 'Ghi biên bản mới'
    },
    {
      id: 'okr', name: 'Mục Tiêu Quý', href: 'okr/index.html',
      group: 'Công việc', widget: 'okr', accent: '#cdeeda',
      description: 'Mục tiêu theo quý với kết quả then chốt đo được và tiến độ thực tế.',
      quickHref: 'okr/index.html#okr-title', quickLabel: 'Thêm mục tiêu quý'
    },
    {
      id: 'tien-ich', name: 'Hộp Tiện Ích', href: 'tien-ich/index.html',
      group: 'Tiện ích', widget: 'tienIch', accent: '#d9d9d9',
      description: 'Máy tính, đổi đơn vị, hẹn giờ, văn bản, JSON và chia nhóm — chạy cục bộ.',
      quickHref: 'tien-ich/index.html', quickLabel: 'Mở hộp tiện ích'
    }
  ];

  var TOOL_IDS = TOOLS.map(function (t) { return t.id; });

  function cleanIdList(list, cap) {
    var out = [];
    if (!Array.isArray(list)) return out;
    list.forEach(function (x) {
      if (typeof x === 'string' && TOOL_IDS.indexOf(x) !== -1 && out.indexOf(x) === -1) out.push(x);
    });
    return cap ? out.slice(0, cap) : out;
  }

  /**
   * Tùy chọn trang chủ mặc định; tiền được che, chưa ẩn widget nào.
   * setup=false nghĩa là người dùng chưa chọn nhóm dùng (sinh viên / đi làm).
   * apps là danh sách ứng dụng đang hiện trên trang chủ; rỗng = hiện đủ 12.
   */
  function defaultHomePrefs() {
    return {
      version: 1,
      theme: 'system',
      layout: 'wide',
      privacy: false,
      showMoney: false,
      hiddenWidgets: [],
      widgetOrder: TOOL_IDS.slice(),
      pinned: [],
      recent: [],
      setup: false,
      persona: '',
      apps: TOOL_IDS.slice()
    };
  }

  /** Chuẩn hóa tùy chọn trang chủ từ dữ liệu thô; không sửa dữ liệu hỏng thành bừa bãi. */
  function normalizeHomePrefs(raw) {
    var p = defaultHomePrefs();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return p;
    if (raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system') p.theme = raw.theme;
    if (raw.layout === 'compact' || raw.layout === 'wide') p.layout = raw.layout;
    p.privacy = raw.privacy === true;
    p.showMoney = raw.showMoney === true;
    p.hiddenWidgets = cleanIdList(raw.hiddenWidgets);
    var order = cleanIdList(raw.widgetOrder);
    TOOL_IDS.forEach(function (id) { if (order.indexOf(id) === -1) order.push(id); });
    p.widgetOrder = order;
    p.pinned = cleanIdList(raw.pinned);
    var seen = {};
    var recent = [];
    if (Array.isArray(raw.recent)) {
      raw.recent.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        if (TOOL_IDS.indexOf(r.id) === -1 || seen[r.id]) return;
        seen[r.id] = true;
        recent.push({ id: r.id, at: typeof r.at === 'number' && isFinite(r.at) && r.at >= 0 ? r.at : 0 });
      });
    }
    p.recent = recent.slice(0, 8);
    p.setup = raw.setup === true;
    if (raw.persona === 'student' || raw.persona === 'worker' || raw.persona === 'all') p.persona = raw.persona;
    var apps = cleanIdList(raw.apps);
    p.apps = apps.length ? apps : TOOL_IDS.slice();
    return p;
  }

  /* ---------- Ngày địa phương (YYYY-MM-DD) ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function daysInMonth(y, m) {
    var D = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return D[m - 1] || 0;
  }

  function parseDay(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function isValidDay(str) { return parseDay(str) !== null; }

  function formatDay(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  /** Ngày địa phương từ Date/mốc thời gian; không truyền thì lấy hôm nay. */
  function todayString(now) {
    var d = null;
    if (now instanceof Date) d = now;
    else if (typeof now === 'number' && isFinite(now)) d = new Date(now);
    else if (now === undefined || now === null) d = new Date();
    else return null;
    if (!isFinite(d.getTime())) return null;
    return formatDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  /* ---------- Tùy chọn: storage / ngày / core đều tiêm được ---------- */

  var OPTION_KEYS = ['storage', 'localStorage', 'today', 'day', 'date', 'now', 'showMoney',
    'cores', 'nhipHocCore', 'NhipHocCore', 'nhipHoc', 'theNhoCore', 'TheNhoCore', 'theNho',
    'gpaCore', 'GpaCore', 'gpa', 'soThuChiCore', 'SoThuChiCore', 'soThuChi',
    'thucDonCore', 'ThucDonCore', 'thucDon', 'ghiChuCore', 'GhiChuCore', 'ghiChu',
    'thoiQuenCore', 'ThoiQuenCore', 'thoiQuen', 'tienIchCore', 'TienIchCore', 'tienIch'];

  function hasOption(obj) {
    return OPTION_KEYS.some(function (k) { return k in obj; });
  }

  /**
   * Chấp nhận một object tùy chọn, hoặc (storage, today, cores) theo vị trí.
   * today nhận 'YYYY-MM-DD', Date hoặc mốc thời gian; thiếu thì dùng hôm nay
   * theo giờ địa phương.
   */
  function normalizeOptions(a, b, c) {
    var out = {};
    var positional = b !== undefined || c !== undefined;
    if (!positional && a && typeof a === 'object' && typeof a.getItem === 'function' && !hasOption(a)) {
      out.storage = a;
      return out;
    }
    if (positional) {
      out.storage = a;
      out.today = b;
      if (c && typeof c === 'object') out.cores = c;
      return out;
    }
    if (a && typeof a === 'object') {
      Object.keys(a).forEach(function (k) { out[k] = a[k]; });
    } else if (a !== undefined && a !== null) {
      out.today = a;
    }
    return out;
  }

  function resolveDay(options) {
    var raw;
    if (options.today !== undefined) raw = options.today;
    else if (options.day !== undefined) raw = options.day;
    else if (options.date !== undefined) raw = options.date;
    else raw = options.now;
    if (raw === undefined || raw === null) return todayString();
    if (typeof raw === 'string') return isValidDay(raw) ? raw : null;
    return todayString(raw);
  }

  function resolveStorage(options) {
    if (options.storage !== undefined) return options.storage;
    if (options.localStorage !== undefined) return options.localStorage;
    try { return (root && root.localStorage) || null; } catch (e) { return null; }
  }

  /** Core mặc định: biến toàn cục ở trình duyệt, require ở Node. */
  function defaultCore(globalName, nodePath) {
    var g = null;
    try { g = root ? root[globalName] : null; } catch (e) { g = null; }
    if (g) return g;
    if (typeof require === 'function' && nodePath) {
      try { return require(nodePath); } catch (e) { return null; }
    }
    return null;
  }

  function coreOption(options, names) {
    var boxes = [options, options.cores];
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      if (!box || typeof box !== 'object') continue;
      for (var j = 0; j < names.length; j++) {
        if (box[names[j]] !== undefined && box[names[j]] !== null) return box[names[j]];
      }
    }
    return null;
  }

  function resolveNhipHocCore(options) {
    var c = coreOption(options, ['nhipHocCore', 'NhipHocCore', 'nhipHoc']);
    return c || defaultCore('NhipHocCore', './nhip-hoc/assets/js/core.js');
  }

  function resolveTheNhoCore(options) {
    var c = coreOption(options, ['theNhoCore', 'TheNhoCore', 'theNho']);
    return c || defaultCore('TheNhoCore', './the-nho/assets/js/core.js');
  }

  function resolveGpaCore(options) {
    var c = coreOption(options, ['gpaCore', 'GpaCore', 'gpa']);
    return c || defaultCore('GpaCore', './gpa-la-ban/assets/js/core.js');
  }

  function resolveSoThuChiCore(options) {
    var c = coreOption(options, ['soThuChiCore', 'SoThuChiCore', 'soThuChi']);
    return c || defaultCore('SoThuChiCore', './so-thu-chi/assets/js/core.js');
  }

  function resolveThucDonCore(options) {
    var c = coreOption(options, ['thucDonCore', 'ThucDonCore', 'thucDon']);
    return c || defaultCore('ThucDonCore', './thuc-don-tuan/assets/js/core.js');
  }

  function resolveGhiChuCore(options) {
    var c = coreOption(options, ['ghiChuCore', 'GhiChuCore', 'ghiChu']);
    return c || defaultCore('GhiChuCore', './ghi-chu/assets/js/core.js');
  }

  function resolveThoiQuenCore(options) {
    var c = coreOption(options, ['thoiQuenCore', 'ThoiQuenCore', 'thoiQuen']);
    return c || defaultCore('ThoiQuenCore', './thoi-quen/assets/js/core.js');
  }

  function resolveTienIchCore(options) {
    var c = coreOption(options, ['tienIchCore', 'TienIchCore', 'tienIch']);
    return c || defaultCore('TienIchCore', './tien-ich/assets/js/core.js');
  }

  function resolveUngTuyenCore(options) {
    var c = coreOption(options, ['ungTuyenCore', 'UngTuyenCore', 'ungTuyen']);
    return c || defaultCore('UngTuyenCore', './ung-tuyen/assets/js/core.js');
  }

  function resolveBienBanCore(options) {
    var c = coreOption(options, ['bienBanCore', 'BienBanCore', 'bienBan']);
    return c || defaultCore('BienBanCore', './bien-ban/assets/js/core.js');
  }

  function resolveOkrCore(options) {
    var c = coreOption(options, ['okrCore', 'OkrCore', 'okr']);
    return c || defaultCore('OkrCore', './okr/assets/js/core.js');
  }

  function errorSuffix(e) {
    return e && e.message ? ' (' + e.message + ')' : '';
  }

  /* ---------- Đọc JSON chỉ đọc (tách khỏi hàm tổng hợp) ---------- */

  /**
   * Đọc và phân tích JSON tại một khóa, chỉ gọi getItem — không ghi storage.
   * Trả { status: 'ok'|'empty'|'error', value, raw, error }:
   * khóa thiếu/rỗng -> 'empty'; getItem ném lỗi, JSON hỏng hoặc storage
   * không hợp lệ -> 'error'.
   */
  function readStoredJson(storage, key) {
    if (!storage || (typeof storage !== 'object' && typeof storage !== 'function')) {
      return { status: 'error', value: null, raw: null, error: 'Thiếu storage để đọc dữ liệu đã lưu.' };
    }
    var raw = null;
    try {
      if (typeof storage.getItem === 'function') raw = storage.getItem(key);
      else if (key in storage) raw = storage[key];
      else return { status: 'error', value: null, raw: null, error: 'Storage không có getItem.' };
    } catch (e) {
      return { status: 'error', value: null, raw: null, error: 'Không đọc được dữ liệu đã lưu.' + errorSuffix(e) };
    }
    if (raw === null || raw === undefined || raw === '') {
      return { status: 'empty', value: null, raw: null, error: null };
    }
    if (typeof raw !== 'string') {
      return { status: 'error', value: null, raw: null, error: 'Dữ liệu đã lưu không đúng định dạng.' };
    }
    try {
      return { status: 'ok', value: JSON.parse(raw), raw: raw, error: null };
    } catch (e) {
      return { status: 'error', value: null, raw: raw, error: 'Dữ liệu đã lưu bị hỏng, không đọc được JSON.' + errorSuffix(e) };
    }
  }

  /* ---------- Tổng hợp từng công cụ ---------- */

  function isNonNegativeCount(n) {
    return typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n;
  }

  function isFiniteNumber(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function summarizeNhipHocWith(storage, day, core) {
    if (!day) {
      return { status: 'error', value: null, minutesToday: null, error: 'Ngày hôm nay không hợp lệ.' };
    }
    if (!core || typeof core.normalizeState !== 'function' || typeof core.summarizeDay !== 'function') {
      return { status: 'error', value: null, minutesToday: null, error: 'Thiếu NhipHocCore hợp lệ.' };
    }
    var read = readStoredJson(storage, NHIP_HOC_KEY);
    if (read.status === 'empty') {
      return { status: 'empty', value: null, minutesToday: null, error: null };
    }
    if (read.status === 'error') {
      return { status: 'error', value: null, minutesToday: null, error: read.error };
    }
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return { status: 'error', value: null, minutesToday: null, error: 'Không chuẩn hóa được dữ liệu Nhịp Học.' + errorSuffix(e) };
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.sessions)) {
      return { status: 'error', value: null, minutesToday: null, error: 'Dữ liệu Nhịp Học không hợp lệ.' };
    }
    var summary = null;
    try { summary = core.summarizeDay(state.sessions, day); } catch (e) {
      return { status: 'error', value: null, minutesToday: null, error: 'Không tính được phút tập trung hôm nay.' + errorSuffix(e) };
    }
    var minutes = typeof summary === 'number' ? summary
      : (summary && typeof summary === 'object' ? summary.minutes : null);
    if (typeof minutes !== 'number' || !isFinite(minutes) || minutes < 0) {
      return { status: 'error', value: null, minutesToday: null, error: 'Không tính được phút tập trung hôm nay.' };
    }
    return { status: 'ok', value: minutes, minutesToday: minutes, error: null };
  }

  function summarizeTheNhoWith(storage, day, core) {
    if (!day) {
      return { status: 'error', value: null, dueNow: null, error: 'Ngày hôm nay không hợp lệ.' };
    }
    if (!core || typeof core.normalizeState !== 'function' || typeof core.computeStats !== 'function') {
      return { status: 'error', value: null, dueNow: null, error: 'Thiếu TheNhoCore hợp lệ.' };
    }
    var read = readStoredJson(storage, THE_NHO_KEY);
    if (read.status === 'empty') {
      return { status: 'empty', value: null, dueNow: null, error: null };
    }
    if (read.status === 'error') {
      return { status: 'error', value: null, dueNow: null, error: read.error };
    }
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return { status: 'error', value: null, dueNow: null, error: 'Không chuẩn hóa được dữ liệu Thẻ Nhớ.' + errorSuffix(e) };
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.cards)) {
      return { status: 'error', value: null, dueNow: null, error: 'Dữ liệu Thẻ Nhớ không hợp lệ.' };
    }
    var stats = null;
    try { stats = core.computeStats(state.cards, day); } catch (e) {
      return { status: 'error', value: null, dueNow: null, error: 'Không tính được số thẻ cần ôn.' + errorSuffix(e) };
    }
    var dueNow = typeof stats === 'number' ? stats
      : (stats && typeof stats === 'object' ? stats.dueNow : null);
    if (!isNonNegativeCount(dueNow)) {
      return { status: 'error', value: null, dueNow: null, error: 'Không tính được số thẻ cần ôn.' };
    }
    return { status: 'ok', value: dueNow, dueNow: dueNow, error: null };
  }

  function summarizeGpaWith(storage, day, core) {
    var blank = { currentGpa: null, target: null, hasCurrent: false, analysisStatus: null };
    function fail(message) {
      var r = { status: 'error', value: null, error: message };
      Object.keys(blank).forEach(function (k) { r[k] = blank[k]; });
      r.error = message;
      return r;
    }
    if (!day) return fail('Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.analyze !== 'function') {
      return fail('Thiếu GpaCore hợp lệ.');
    }
    var read = readStoredJson(storage, GPA_KEY);
    if (read.status === 'empty') {
      var r0 = { status: 'empty', value: null, error: null };
      Object.keys(blank).forEach(function (k) { r0[k] = blank[k]; });
      return r0;
    }
    if (read.status === 'error') return fail(read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return fail('Không chuẩn hóa được dữ liệu GPA La Bàn.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.courses) || !Array.isArray(state.planned)) {
      return fail('Dữ liệu GPA La Bàn không hợp lệ.');
    }
    // Giống app.js: target đã lưu không hợp lệ thì dùng mặc định 3.5.
    var target = isFiniteNumber(state.target) ? state.target : 3.5;
    var analysis = null;
    try {
      analysis = core.analyze({ courses: state.courses, planned: state.planned, target: target });
    } catch (e) {
      return fail('Không tính được GPA hiện tại.' + errorSuffix(e));
    }
    if (!analysis || typeof analysis !== 'object' || !isFiniteNumber(analysis.currentGpa) || analysis.currentGpa < 0) {
      return fail('Không tính được GPA hiện tại.');
    }
    var gpa = Math.round(analysis.currentGpa * 100) / 100;
    return {
      status: 'ok', value: gpa, currentGpa: gpa, target: target,
      hasCurrent: analysis.hasCurrent === true,
      analysisStatus: typeof analysis.status === 'string' ? analysis.status : null,
      error: null
    };
  }

  function summarizeSoThuChiWith(storage, day, core, showMoney) {
    var month = day ? day.slice(0, 7) : null;
    var masked = showMoney !== true;
    function result(status, fields, error) {
      var r = { status: status, value: null, month: month, transactionCount: null, masked: masked, error: error };
      Object.keys(fields || {}).forEach(function (k) { r[k] = fields[k]; });
      if (status === 'error') r.month = null;
      return r;
    }
    if (!day) return result('error', null, 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.summarizeMonth !== 'function') {
      return result('error', null, 'Thiếu SoThuChiCore hợp lệ.');
    }
    var read = readStoredJson(storage, SO_THU_CHI_KEY);
    if (read.status === 'empty') return result('empty', null, null);
    if (read.status === 'error') return result('error', null, read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return result('error', null, 'Không chuẩn hóa được dữ liệu Sổ Thu Chi.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.transactions)) {
      return result('error', null, 'Dữ liệu Sổ Thu Chi không hợp lệ.');
    }
    var summary = null;
    try { summary = core.summarizeMonth(state.transactions, month); } catch (e) {
      return result('error', null, 'Không tính được số dư tháng này.' + errorSuffix(e));
    }
    if (!summary || typeof summary !== 'object' || !isNonNegativeCount(summary.count)) {
      return result('error', null, 'Không tính được số dư tháng này.');
    }
    if (masked) {
      // Chỉ lộ số giao dịch; các khoản tiền không được trả ra ngoài.
      return result('ok', { transactionCount: summary.count }, null);
    }
    if (!isFiniteNumber(summary.income) || !isFiniteNumber(summary.expense) || !isFiniteNumber(summary.balance)) {
      return result('error', null, 'Không tính được số dư tháng này.');
    }
    return result('ok', {
      value: summary.balance, balance: summary.balance,
      income: summary.income, expense: summary.expense,
      transactionCount: summary.count
    }, null);
  }

  function addSixDays(mondayStr) {
    var p = parseDay(mondayStr);
    if (!p) return null;
    var d = new Date(Date.UTC(p.y, p.m - 1, p.d + 6));
    return formatDay(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  function summarizeThucDonWith(storage, day, core) {
    function fail(status, message) {
      return {
        status: status, value: null, plannedCount: null, recipes: null,
        shoppingCount: null, boughtCount: null, monday: null, error: message
      };
    }
    if (!day) return fail('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.mondayOf !== 'function' ||
        typeof core.aggregateShopping !== 'function' || typeof core.boughtKey !== 'function') {
      return fail('error', 'Thiếu ThucDonCore hợp lệ.');
    }
    var read = readStoredJson(storage, THUC_DON_KEY);
    if (read.status === 'empty') return fail('empty', null);
    if (read.status === 'error') return fail('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return fail('error', 'Không chuẩn hóa được dữ liệu Thực Đơn Tuần.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.recipes) || !Array.isArray(state.plan)) {
      return fail('error', 'Dữ liệu Thực Đơn Tuần không hợp lệ.');
    }
    var monday = null;
    try { monday = core.mondayOf(day); } catch (e) {
      return fail('error', 'Không tính được tuần hiện tại.' + errorSuffix(e));
    }
    if (!isValidDay(monday)) return fail('error', 'Không tính được tuần hiện tại.');
    var sunday = addSixDays(monday);
    var bought = state.bought && typeof state.bought === 'object' ? state.bought : {};
    var weekPlan = state.plan.filter(function (entry) {
      return entry && typeof entry.date === 'string' && entry.date >= monday && entry.date <= sunday;
    });
    var shopping = null;
    try { shopping = core.aggregateShopping(weekPlan, state.recipes); } catch (e) {
      return fail('error', 'Không tính được danh sách đi chợ.' + errorSuffix(e));
    }
    if (!Array.isArray(shopping)) return fail('error', 'Không tính được danh sách đi chợ.');
    var boughtCount = 0;
    shopping.forEach(function (item) {
      var key = null;
      try { key = item ? core.boughtKey(monday, item.key) : null; } catch (e) { key = null; }
      if (key && bought[key] === true) boughtCount += 1;
    });
    return {
      status: 'ok', value: weekPlan.length, plannedCount: weekPlan.length,
      recipes: state.recipes.length, shoppingCount: shopping.length - boughtCount,
      boughtCount: boughtCount, monday: monday, error: null
    };
  }

  function summarizeGhiChuWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, notes: null, subjects: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function') {
      return blank('error', 'Thiếu GhiChuCore hợp lệ.');
    }
    var read = readStoredJson(storage, GHI_CHU_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return blank('error', 'Không chuẩn hóa được dữ liệu Ghi chú.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.notes)) {
      return blank('error', 'Dữ liệu Ghi chú không hợp lệ.');
    }
    var subjects = null;
    if (typeof core.subjectsOf === 'function') {
      try { subjects = core.subjectsOf(state.notes); } catch (e) { subjects = null; }
    }
    if (!Array.isArray(subjects)) {
      var seen = {};
      subjects = [];
      state.notes.forEach(function (n) {
        if (n.subject && !seen[n.subject]) {
          seen[n.subject] = true;
          subjects.push(n.subject);
        }
      });
    }
    return {
      status: 'ok', value: state.notes.length, notes: state.notes.length,
      subjects: subjects.length, error: null
    };
  }

  function summarizeThoiQuenWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, doneToday: null, scheduledToday: null, habits: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function') {
      return blank('error', 'Thiếu ThoiQuenCore hợp lệ.');
    }
    var read = readStoredJson(storage, THOI_QUEN_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return blank('error', 'Không chuẩn hóa được dữ liệu Thói Quen.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.habits)) {
      return blank('error', 'Dữ liệu Thói Quen không hợp lệ.');
    }
    var scheduled = 0;
    var done = 0;
    state.habits.forEach(function (habit) {
      var isScheduled = false;
      var satisfied = false;
      if (typeof core.occurrenceStatus === 'function') {
        var occ = core.occurrenceStatus(habit, state.entries || {}, day);
        isScheduled = !!occ.scheduled;
        satisfied = !!occ.satisfied;
      } else {
        var wd = weekdayNumber(day);
        isScheduled = habit.active !== false && (!habit.days || !habit.days.length || habit.days.indexOf(wd) !== -1) &&
          (!habit.createdDay || day >= habit.createdDay);
        var entry = state.entries && state.entries[habit.id] ? state.entries[habit.id][day] : null;
        satisfied = isScheduled && !!entry && entry.status === 'done' &&
          (habit.kind !== 'count' || (entry.value !== null && entry.value >= habit.targetAmount));
      }
      if (isScheduled) scheduled += 1;
      if (satisfied) done += 1;
    });
    return {
      status: 'ok', value: done, doneToday: done, scheduledToday: scheduled,
      habits: state.habits.length, error: null
    };
  }

  function weekdayNumber(day) {
    var p = parseDay(day);
    if (!p) return null;
    return ((new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7) + 1;
  }

  function summarizeTienIchWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, countdowns: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    var read = readStoredJson(storage, TIEN_ICH_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    if (!read.value || typeof read.value !== 'object' || Array.isArray(read.value)) {
      return blank('error', 'Dữ liệu Hộp Tiện Ích không hợp lệ.');
    }
    var countdowns = [];
    if (core && typeof core.cleanCountdowns === 'function') {
      countdowns = core.cleanCountdowns(read.value.countdowns);
    } else if (Array.isArray(read.value.countdowns)) {
      read.value.countdowns.forEach(function (c) {
        if (c && isFinite(Number(c.endsAt))) countdowns.push(c);
      });
    }
    var now = Date.now();
    var active = countdowns.filter(function (c) { return Number(c.endsAt) > now; }).length;
    return { status: 'ok', value: active, countdowns: active, error: null };
  }

  function summarizeUngTuyenWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, total: null, interviewing: null, offers: null, interviewsSoon: null, interviewsOverdue: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.pipelineStats !== 'function') {
      return blank('error', 'Thiếu UngTuyenCore hợp lệ.');
    }
    var read = readStoredJson(storage, UNG_TUYEN_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return blank('error', 'Không chuẩn hóa được dữ liệu Ứng tuyển.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.applications)) {
      return blank('error', 'Dữ liệu Ứng tuyển không hợp lệ.');
    }
    var stats;
    try { stats = core.pipelineStats(state, day); } catch (e) {
      return blank('error', 'Không tính được đường ống ứng tuyển.' + errorSuffix(e));
    }
    return {
      status: 'ok', value: stats.interviewing, total: stats.total,
      interviewing: stats.interviewing, offers: stats.offers,
      interviewsSoon: (stats.interviewsSoon || []).length,
      interviewsOverdue: (stats.interviewsOverdue || []).length,
      error: null
    };
  }

  function summarizeBienBanWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, meetingsToday: null, total: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.meetingsOnDay !== 'function') {
      return blank('error', 'Thiếu BienBanCore hợp lệ.');
    }
    var read = readStoredJson(storage, BIEN_BAN_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return blank('error', 'Không chuẩn hóa được dữ liệu Biên bản.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.meetings)) {
      return blank('error', 'Dữ liệu Biên bản không hợp lệ.');
    }
    var count = core.meetingsOnDay(state, day).length;
    return { status: 'ok', value: count, meetingsToday: count, total: state.meetings.length, error: null };
  }

  function summarizeOkrWith(storage, day, core) {
    function blank(status, error) {
      return { status: status, value: null, objectives: null, keyResults: null, doneKeyResults: null, error: error };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    if (!core || typeof core.normalizeState !== 'function' || typeof core.quarterStats !== 'function' || typeof core.quarterOf !== 'function') {
      return blank('error', 'Thiếu OkrCore hợp lệ.');
    }
    var read = readStoredJson(storage, OKR_KEY);
    if (read.status === 'empty') return blank('empty', null);
    if (read.status === 'error') return blank('error', read.error);
    var state = null;
    try { state = core.normalizeState(read.value); } catch (e) {
      return blank('error', 'Không chuẩn hóa được dữ liệu Mục tiêu quý.' + errorSuffix(e));
    }
    if (!state || typeof state !== 'object' || !Array.isArray(state.objectives)) {
      return blank('error', 'Dữ liệu Mục tiêu quý không hợp lệ.');
    }
    var stats = core.quarterStats(state, core.quarterOf(day));
    return {
      status: 'ok', value: stats.avgProgress, objectives: stats.objectives,
      keyResults: stats.keyResults, doneKeyResults: stats.doneKeyResults, error: null
    };
  }

  function summarizeVanPhongWith(storage, day, cores) {
    function blank(status, error) {
      return {
        status: status, value: null, tasksToday: null, overdueTasks: null, inboxCount: null,
        cardsDue: null, interviewsSoon: null, interviewsOverdue: null, meetingsToday: null,
        okrProgress: null, okrObjectives: null, error: error
      };
    }
    if (!day) return blank('error', 'Ngày hôm nay không hợp lệ.');
    cores = cores || {};
    var anyData = false;
    var out = blank('ok', null);

    var nhipRead = readStoredJson(storage, NHIP_HOC_KEY);
    if (nhipRead.status === 'ok' && cores.nhipHoc && typeof cores.nhipHoc.normalizeState === 'function') {
      try {
        var nhipState = cores.nhipHoc.normalizeState(nhipRead.value);
        if (nhipState && Array.isArray(nhipState.tasks)) {
          anyData = true;
          var openTasks = nhipState.tasks.filter(function (t) { return !t.parentId && !t.done; });
          out.tasksToday = openTasks.filter(function (t) { return t.scheduledDay === day; }).length;
          out.overdueTasks = openTasks.filter(function (t) { return t.scheduledDay && t.scheduledDay < day; }).length;
          out.inboxCount = openTasks.filter(function (t) { return !t.scheduledDay; }).length;
        }
      } catch (e) { /* nguồn này lỗi thì bỏ qua, các nguồn khác vẫn hiển thị */ }
    }

    var cards = summarizeTheNhoWith(storage, day, cores.theNho);
    if (cards.status === 'ok') {
      anyData = true;
      out.cardsDue = cards.value;
    }

    var jobs = summarizeUngTuyenWith(storage, day, cores.ungTuyen);
    if (jobs.status === 'ok') {
      anyData = true;
      out.interviewsSoon = jobs.interviewsSoon;
      out.interviewsOverdue = jobs.interviewsOverdue;
    }

    var meetings = summarizeBienBanWith(storage, day, cores.bienBan);
    if (meetings.status === 'ok') {
      anyData = true;
      out.meetingsToday = meetings.meetingsToday;
    }

    var okr = summarizeOkrWith(storage, day, cores.okr);
    if (okr.status === 'ok') {
      anyData = true;
      out.okrProgress = okr.value;
      out.okrObjectives = okr.objectives;
    }

    if (!anyData) return blank('empty', null);
    out.value = (out.tasksToday || 0) + (out.overdueTasks || 0);
    return out;
  }

  function summarizeNhipHoc(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeNhipHocWith(resolveStorage(options), resolveDay(options), resolveNhipHocCore(options));
  }

  function summarizeTheNho(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeTheNhoWith(resolveStorage(options), resolveDay(options), resolveTheNhoCore(options));
  }

  function summarizeGpa(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeGpaWith(resolveStorage(options), resolveDay(options), resolveGpaCore(options));
  }

  function summarizeSoThuChi(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeSoThuChiWith(
      resolveStorage(options), resolveDay(options), resolveSoThuChiCore(options), options.showMoney === true);
  }

  function summarizeThucDon(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeThucDonWith(resolveStorage(options), resolveDay(options), resolveThucDonCore(options));
  }

  function summarizeGhiChu(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeGhiChuWith(resolveStorage(options), resolveDay(options), resolveGhiChuCore(options));
  }

  function summarizeThoiQuen(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeThoiQuenWith(resolveStorage(options), resolveDay(options), resolveThoiQuenCore(options));
  }

  function summarizeTienIch(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeTienIchWith(resolveStorage(options), resolveDay(options), resolveTienIchCore(options));
  }

  function summarizeUngTuyen(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeUngTuyenWith(resolveStorage(options), resolveDay(options), resolveUngTuyenCore(options));
  }

  function summarizeBienBan(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeBienBanWith(resolveStorage(options), resolveDay(options), resolveBienBanCore(options));
  }

  function summarizeOkr(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeOkrWith(resolveStorage(options), resolveDay(options), resolveOkrCore(options));
  }

  function summarizeVanPhong(a, b, c) {
    var options = normalizeOptions(a, b, c);
    return summarizeVanPhongWith(resolveStorage(options), resolveDay(options), {
      nhipHoc: resolveNhipHocCore(options),
      theNho: resolveTheNhoCore(options),
      ungTuyen: resolveUngTuyenCore(options),
      bienBan: resolveBienBanCore(options),
      okr: resolveOkrCore(options)
    });
  }

  /**
   * Tổng hợp trang chủ. Trả { day, today, nhipHoc, theNho, gpa, soThuChi,
   * thucDon } với trạng thái riêng cho từng công cụ; lỗi của một bên không
   * ảnh hưởng bên còn lại. Số tiền Sổ Thu Chi chỉ được trả khi
   * options.showMoney === true.
   */
  function summarizeDashboard(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var day = resolveDay(options);
    var showMoney = options.showMoney === true;
    return {
      day: day,
      today: day,
      nhipHoc: summarizeNhipHocWith(storage, day, resolveNhipHocCore(options)),
      theNho: summarizeTheNhoWith(storage, day, resolveTheNhoCore(options)),
      gpa: summarizeGpaWith(storage, day, resolveGpaCore(options)),
      soThuChi: summarizeSoThuChiWith(storage, day, resolveSoThuChiCore(options), showMoney),
      thucDon: summarizeThucDonWith(storage, day, resolveThucDonCore(options)),
      ghiChu: summarizeGhiChuWith(storage, day, resolveGhiChuCore(options)),
      thoiQuen: summarizeThoiQuenWith(storage, day, resolveThoiQuenCore(options)),
      tienIch: summarizeTienIchWith(storage, day, resolveTienIchCore(options)),
      vanPhong: summarizeVanPhongWith(storage, day, {
        nhipHoc: resolveNhipHocCore(options),
        theNho: resolveTheNhoCore(options),
        ungTuyen: resolveUngTuyenCore(options),
        bienBan: resolveBienBanCore(options),
        okr: resolveOkrCore(options)
      }),
      ungTuyen: summarizeUngTuyenWith(storage, day, resolveUngTuyenCore(options)),
      bienBan: summarizeBienBanWith(storage, day, resolveBienBanCore(options)),
      okr: summarizeOkrWith(storage, day, resolveOkrCore(options))
    };
  }

  /* ---------- Kết nối liên ứng dụng (đợt 09) ---------- */

  var TRAY_KEY = 'goc-nho-tray/v1';
  var FLOWS_KEY = 'goc-nho-flows/v1';
  var FLOW_EVENT_TYPES = ['cards-due'];

  function foldTextDash(s) {
    return String(s === undefined || s === null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd');
  }

  function mondayOfDash(dayStr) {
    var p = parseDay(dayStr);
    if (!p) return null;
    var dow = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    var offset = (dow + 6) % 7;
    var base = toSerialDash(dayStr);
    return fromSerialDash(base - offset);
  }

  function toSerialDash(dayStr) {
    var p = parseDay(dayStr);
    return p ? Date.UTC(p.y, p.m - 1, p.d) / 86400000 : NaN;
  }

  function fromSerialDash(serial) {
    var dt = new Date(serial * 86400000);
    return formatDay(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  function addDaysDash(dayStr, n) {
    var s = toSerialDash(dayStr);
    return isFinite(s) ? fromSerialDash(s + Math.round(Number(n) || 0)) : null;
  }

  /**
   * Tìm kiếm liên ứng dụng. Nhật ký ngày không bao giờ được lập chỉ mục;
   * giao dịch không kèm số tiền và bị loại hẳn khi privacy = true.
   */
  function searchAll(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var day = resolveDay(options);
    var q = foldTextDash(options.query || '').trim();
    var kind = options.kind || '';
    var privacy = options.privacy === true;
    var entries = [];

    function add(entry) {
      if (kind && entry.kind !== kind) return;
      var haystack = foldTextDash(entry.title + ' ' + (entry.subtitle || '') + ' ' + (entry.body || ''));
      delete entry.body;
      if (!q || haystack.indexOf(q) !== -1) entries.push(entry);
    }

    function readNorm(key, core) {
      if (!core || typeof core.normalizeState !== 'function') return null;
      var read = readStoredJson(storage, key);
      if (read.status !== 'ok') return null;
      try { return core.normalizeState(read.value); } catch (e) { return null; }
    }

    var nhipState = readNorm(NHIP_HOC_KEY, resolveNhipHocCore(options));
    if (nhipState) {
      nhipState.tasks.filter(function (t) { return !t.parentId; }).forEach(function (t) {
        add({
          kind: 'task', id: t.id, title: t.text,
          subtitle: t.done ? 'Đã xong' : (t.scheduledDay ? 'Lịch ' + t.scheduledDay : 'Hộp thư chưa xếp lịch'),
          body: t.text,
          href: 'nhip-hoc/index.html#task-' + t.id
        });
      });
    }

    var theState = readNorm(THE_NHO_KEY, resolveTheNhoCore(options));
    if (theState) {
      theState.cards.forEach(function (card) {
        add({
          kind: 'card', id: card.id, title: card.front,
          subtitle: (card.deck || 'Chung') + (card.due ? ' · hạn ' + card.due : ' · thẻ mới'),
          body: card.front + ' ' + card.back,
          href: 'the-nho/index.html#card-' + card.id
        });
      });
    }

    var gpaState = readNorm(GPA_KEY, resolveGpaCore(options));
    if (gpaState) {
      gpaState.courses.forEach(function (course) {
        add({
          kind: 'course', id: course.id, title: course.name,
          subtitle: 'Học bạ' + (course.semester ? ' · ' + course.semester : '') + (course.grade ? ' · ' + course.grade : ''),
          body: course.name,
          href: 'gpa-la-ban/index.html#course-' + course.id
        });
      });
      gpaState.planned.forEach(function (course) {
        add({
          kind: 'course', id: course.id, title: course.name,
          subtitle: 'Kế hoạch sắp tới' + (course.semester ? ' · ' + course.semester : ''),
          body: course.name,
          href: 'gpa-la-ban/index.html#course-' + course.id
        });
      });
    }

    if (!privacy) {
      var soState = readNorm(SO_THU_CHI_KEY, resolveSoThuChiCore(options));
      if (soState) {
        var walletNames = {};
        (soState.wallets || []).forEach(function (w) { walletNames[w.id] = w.name; });
        soState.transactions.forEach(function (tx) {
          add({
            kind: 'transaction', id: tx.id, title: tx.category,
            subtitle: tx.date + ' · ' + (walletNames[tx.walletId] || tx.walletId || 'Ví chính'),
            body: tx.category + ' ' + (tx.note || ''),
            href: 'so-thu-chi/index.html#tx-' + tx.id
          });
        });
      }
    }

    var thucState = readNorm(THUC_DON_KEY, resolveThucDonCore(options));
    if (thucState) {
      thucState.recipes.forEach(function (recipe) {
        add({
          kind: 'recipe', id: recipe.id, title: recipe.name,
          subtitle: recipe.minutes + ' phút · ' + recipe.servings + ' suất',
          body: recipe.name + ' ' + (recipe.ingredients || []).map(function (i) { return i.name; }).join(' '),
          href: 'thuc-don-tuan/index.html#recipe-' + recipe.id
        });
      });
    }

    var ghiState = readNorm(GHI_CHU_KEY, resolveGhiChuCore(options));
    if (ghiState) {
      ghiState.notes.forEach(function (note) {
        add({
          kind: 'note', id: note.id, title: note.title,
          subtitle: (note.subject || 'Chưa phân môn') + (note.tags && note.tags.length ? ' · ' + note.tags.join(', ') : ''),
          body: note.body,
          href: 'ghi-chu/index.html#note-' + note.id
        });
      });
    }

    var thoiState = readNorm(THOI_QUEN_KEY, resolveThoiQuenCore(options));
    if (thoiState) {
      thoiState.habits.forEach(function (habit) {
        add({
          kind: 'habit', id: habit.id, title: habit.name,
          subtitle: habit.days && habit.days.length ? 'Lịch tuần ' + habit.days.join(', ') : 'Hằng ngày',
          body: habit.name,
          href: 'thoi-quen/index.html#habit-' + habit.id
        });
      });
    }

    var ungState = readNorm(UNG_TUYEN_KEY, resolveUngTuyenCore(options));
    if (ungState) {
      ungState.applications.forEach(function (app) {
        add({
          kind: 'job', id: app.id,
          title: app.company + (app.role ? ' — ' + app.role : ''),
          subtitle: app.stage + (app.interviewDay ? ' · phỏng vấn ' + app.interviewDay : ''),
          body: app.company + ' ' + app.role + ' ' + app.contact + ' ' + app.note,
          href: 'ung-tuyen/index.html#job-' + app.id
        });
      });
    }

    var bienState = readNorm(BIEN_BAN_KEY, resolveBienBanCore(options));
    if (bienState) {
      bienState.meetings.forEach(function (meeting) {
        add({
          kind: 'meeting', id: meeting.id, title: meeting.title,
          subtitle: 'Ngày họp ' + meeting.day + ' · ' + (meeting.attendees || []).length + ' người tham dự',
          body: meeting.title + ' ' + (meeting.attendees || []).join(' ') + ' ' + (meeting.decisions || []).join(' '),
          href: 'bien-ban/index.html#meeting-' + meeting.id
        });
      });
    }

    var okrState = readNorm(OKR_KEY, resolveOkrCore(options));
    if (okrState) {
      okrState.objectives.forEach(function (objective) {
        add({
          kind: 'okr', id: objective.id, title: objective.title,
          subtitle: 'Mục tiêu ' + objective.quarter + ' · ' + (objective.keyResults || []).length + ' kết quả then chốt',
          body: objective.title + ' ' + (objective.keyResults || []).map(function (kr) { return kr.text; }).join(' '),
          href: 'okr/index.html#okr-' + objective.id
        });
      });
    }

    return entries;
  }

  function cleanTrayItems(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(-500).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var text = typeof item.text === 'string' ? item.text.trim() : '';
      var url = typeof item.url === 'string' ? item.url.trim() : '';
      if (!text && !url) return;
      var at = Number(item.createdAt);
      out.push({
        id: typeof item.id === 'string' ? item.id : '',
        kind: item.kind === 'url' ? 'url' : 'text',
        text: text.slice(0, 2000),
        url: url.slice(0, 2000),
        createdAt: isFinite(at) && at > 0 ? at : 0,
        convertedNoteId: typeof item.convertedNoteId === 'string' && item.convertedNoteId ? item.convertedNoteId : null,
        convertedTaskId: typeof item.convertedTaskId === 'string' && item.convertedTaskId ? item.convertedTaskId : null
      });
    });
    return out;
  }

  function validateTrayInput(rawText) {
    var text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) return { ok: false, error: 'Hãy nhập văn bản hoặc liên kết cần lưu.', value: null };
    if (text.length > 2000) return { ok: false, error: 'Mục lưu tối đa 2000 ký tự.', value: null };
    if (/^(javascript|data|vbscript)\s*:/i.test(text)) {
      return { ok: false, error: 'Liên kết không an toàn nên không lưu được.', value: null };
    }
    if (/^https?:\/\/\S+$/i.test(text)) {
      return { ok: true, error: null, value: { kind: 'url', text: text, url: text } };
    }
    return { ok: true, error: null, value: { kind: 'text', text: text, url: '' } };
  }

  function cleanRule(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 60) return null;
    var eventType = FLOW_EVENT_TYPES.indexOf(raw.event) !== -1 ? raw.event : 'cards-due';
    var minDue = Number(raw.minDueCards);
    if (!isFinite(minDue) || Math.floor(minDue) !== minDue || minDue < 0 || minDue > 100000) minDue = 0;
    var titleTemplate = typeof raw.titleTemplate === 'string' ? raw.titleTemplate.trim() : '';
    if (!titleTemplate || titleTemplate.length > 120) return null;
    var estimate = Number(raw.estimate);
    if (!isFinite(estimate) || Math.floor(estimate) !== estimate || estimate < 1 || estimate > 8) estimate = 2;
    return {
      id: typeof raw.id === 'string' ? raw.id : '',
      name: name,
      enabled: raw.enabled !== false,
      event: eventType,
      minDueCards: minDue,
      actionType: 'create-task',
      titleTemplate: titleTemplate,
      estimate: estimate
    };
  }

  function cleanFlowLog(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(-50).forEach(function (entry) {
      if (!entry || typeof entry !== 'object') return;
      out.push({
        id: typeof entry.id === 'string' ? entry.id : '',
        ruleId: typeof entry.ruleId === 'string' ? entry.ruleId : '',
        ruleName: typeof entry.ruleName === 'string' ? entry.ruleName.slice(0, 60) : '',
        eventKey: typeof entry.eventKey === 'string' ? entry.eventKey.slice(0, 200) : '',
        at: isFinite(Number(entry.at)) ? Number(entry.at) : 0,
        status: entry.status === 'skipped' ? 'skipped' : 'done',
        message: typeof entry.message === 'string' ? entry.message.slice(0, 300) : ''
      });
    });
    return out;
  }

  function cleanFlows(raw) {
    var empty = { rules: [], autoCheck: false, processedEvents: [], log: [] };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
    var rules = [];
    var seen = {};
    if (Array.isArray(raw.rules)) {
      raw.rules.slice(0, 50).forEach(function (r) {
        var c = cleanRule(r);
        if (!c) return;
        if (c.id && seen[c.id]) return;
        if (c.id) seen[c.id] = true;
        rules.push(c);
      });
    }
    var processed = [];
    if (Array.isArray(raw.processedEvents)) {
      raw.processedEvents.slice(-500).forEach(function (k) {
        if (typeof k === 'string' && k && processed.indexOf(k) === -1) processed.push(k.slice(0, 200));
      });
    }
    return {
      rules: rules,
      autoCheck: raw.autoCheck === true,
      processedEvents: processed.slice(-500),
      log: cleanFlowLog(raw.log)
    };
  }

  function validateRule(input) {
    input = input || {};
    var errors = {};
    var name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) errors.name = 'Hãy nhập tên nhắc.';
    else if (name.length > 60) errors.name = 'Tên nhắc tối đa 60 ký tự.';
    var minDue = Number(input.minDueCards);
    if (!isFinite(minDue) || Math.floor(minDue) !== minDue || minDue < 0 || minDue > 100000) {
      errors.minDueCards = 'Ngưỡng số thẻ phải là số nguyên từ 0 trở lên.';
    }
    var titleTemplate = typeof input.titleTemplate === 'string' ? input.titleTemplate.trim() : '';
    if (!titleTemplate) errors.titleTemplate = 'Hãy nhập tiêu đề việc sẽ tạo.';
    else if (titleTemplate.length > 120) errors.titleTemplate = 'Tiêu đề việc tối đa 120 ký tự.';
    var estimate = Number(input.estimate);
    if (!isFinite(estimate) || Math.floor(estimate) !== estimate || estimate < 1 || estimate > 8) {
      errors.estimate = 'Số phiên ước lượng phải từ 1 đến 8.';
    }
    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? {
        name: name, enabled: true, event: 'cards-due', minDueCards: minDue,
        actionType: 'create-task', titleTemplate: titleTemplate, estimate: estimate
      } : null
    };
  }

  function evaluateRules(flowsRaw, event) {
    var flows = cleanFlows(flowsRaw);
    if (!event || typeof event.key !== 'string' || !event.key ||
      FLOW_EVENT_TYPES.indexOf(event.type) === -1) {
      return { actions: [], alreadyProcessed: false };
    }
    if (flows.processedEvents.indexOf(event.key) !== -1) {
      return { actions: [], alreadyProcessed: true };
    }
    var dueCount = isFinite(Number(event.dueCount)) ? Number(event.dueCount) : 0;
    var actions = [];
    flows.rules.forEach(function (rule) {
      if (!rule.enabled || rule.event !== event.type) return;
      if (dueCount < rule.minDueCards) return;
      var text = rule.titleTemplate
        .split('{due}').join(String(dueCount))
        .split('{date}').join(event.day || '');
      actions.push({
        ruleId: rule.id,
        ruleName: rule.name,
        taskInput: {
          text: text.slice(0, 120),
          estimate: rule.estimate,
          scheduledDay: event.day || null
        }
      });
    });
    return { actions: actions, alreadyProcessed: false };
  }

  function applyFlowResults(flowsRaw, eventKey, results, at) {
    var flows = cleanFlows(flowsRaw);
    if (eventKey && flows.processedEvents.indexOf(eventKey) === -1) {
      flows.processedEvents.push(String(eventKey).slice(0, 200));
      flows.processedEvents = flows.processedEvents.slice(-500);
    }
    var ts = isFinite(Number(at)) ? Number(at) : 0;
    (Array.isArray(results) ? results : []).forEach(function (r) {
      flows.log.push({
        id: (r && r.id) || '',
        ruleId: (r && r.ruleId) || '',
        ruleName: (r && r.ruleName) || '',
        eventKey: String(eventKey || '').slice(0, 200),
        at: ts,
        status: r && r.status === 'skipped' ? 'skipped' : 'done',
        message: r && typeof r.message === 'string' ? r.message.slice(0, 300) : ''
      });
    });
    flows.log = flows.log.slice(-50);
    return flows;
  }

  function buildStudyFlow(input) {
    input = input || {};
    var today = isValidDay(input.today) ? input.today : todayString();
    var dueCount = isFinite(Number(input.dueCount)) ? Math.max(0, Math.floor(Number(input.dueCount))) : 0;
    var tasks = [];
    if (dueCount > 0) {
      tasks.push({
        text: 'Ôn ' + dueCount + ' thẻ đến hạn',
        scheduledDay: today, estimate: 2, priority: 'high'
      });
    }
    tasks.push({ text: 'Học một phiên tập trung 25 phút', scheduledDay: today, estimate: 1 });
    tasks.push({ text: 'Xem lại ghi chú và ghi điều còn thiếu', scheduledDay: today, estimate: 1 });
    return {
      tasks: tasks,
      noteTitle: 'Quy trình học hôm nay',
      noteBody: '# Quy trình học hôm nay\n\n' +
        tasks.map(function (t) { return '- [ ] ' + t.text; }).join('\n') +
        '\n\nGhi lại điều còn thiếu sau khi học xong.'
    };
  }

  function dueReviewTaskInput(theNhoState, today) {
    if (!theNhoState || !Array.isArray(theNhoState.cards)) return null;
    var due = theNhoState.cards.filter(function (c) {
      return !c.due || c.due <= today;
    }).length;
    if (!due) return null;
    return {
      text: 'Ôn ' + due + ' thẻ đến hạn',
      scheduledDay: today,
      estimate: 2,
      priority: 'high'
    };
  }

  function buildWeeklyReport(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var day = resolveDay(options);
    var monday = isValidDay(options.monday) ? mondayOfDash(options.monday) : mondayOfDash(day);
    var sunday = monday ? addDaysDash(monday, 6) : null;
    var includeMoney = options.includeMoney === true;

    function readNorm(key, core) {
      if (!core || typeof core.normalizeState !== 'function') return null;
      var read = readStoredJson(storage, key);
      if (read.status !== 'ok') return null;
      try { return core.normalizeState(read.value); } catch (e) { return null; }
    }

    var report = {
      monday: monday,
      sunday: sunday,
      habits: { scheduled: 0, done: 0, pct: 0 },
      study: { minutes: 0, sessions: 0, openDueThisWeek: 0 },
      cards: { total: 0, dueNow: 0 },
      notes: { total: 0, createdThisWeek: 0 },
      journalDays: 0,
      shopping: { planEntries: 0, items: 0, bought: 0 },
      money: includeMoney ? { income: 0, expense: 0, balance: 0 } : null
    };
    if (!monday) return report;

    var thoiState = readNorm(THOI_QUEN_KEY, resolveThoiQuenCore(options));
    var thoiCore = resolveThoiQuenCore(options);
    if (thoiState && thoiCore && typeof thoiCore.weeklySummary === 'function') {
      var ws = thoiCore.weeklySummary(thoiState.habits, thoiState.entries, thoiState.journal, monday);
      report.habits = { scheduled: ws.scheduled, done: ws.done, pct: ws.pct };
      report.journalDays = ws.journalDays;
    }

    var nhipState = readNorm(NHIP_HOC_KEY, resolveNhipHocCore(options));
    var nhipCore = resolveNhipHocCore(options);
    if (nhipState && nhipCore && typeof nhipCore.summarizeDay === 'function') {
      for (var i = 0; i < 7; i++) {
        var d = addDaysDash(monday, i);
        var sum = nhipCore.summarizeDay(nhipState.sessions, d);
        report.study.minutes += sum.minutes;
        report.study.sessions += sum.sessions;
      }
      report.study.openDueThisWeek = nhipState.tasks.filter(function (t) {
        return !t.parentId && t.status !== 'done' && t.dueDay >= monday && t.dueDay <= sunday;
      }).length;
    }

    var theState = readNorm(THE_NHO_KEY, resolveTheNhoCore(options));
    var theCore = resolveTheNhoCore(options);
    if (theState) {
      report.cards.total = theState.cards.length;
      if (theCore && typeof theCore.computeStats === 'function') {
        report.cards.dueNow = theCore.computeStats(theState.cards, day).dueNow;
      } else {
        report.cards.dueNow = theState.cards.filter(function (card) {
          return !card.due || card.due <= day;
        }).length;
      }
    }

    var ghiState = readNorm(GHI_CHU_KEY, resolveGhiChuCore(options));
    if (ghiState) {
      report.notes.total = ghiState.notes.length;
      report.notes.createdThisWeek = ghiState.notes.filter(function (n) {
        if (!n.createdAt) return false;
        var dt = new Date(n.createdAt);
        var createdDay = formatDay(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
        return createdDay >= monday && createdDay <= sunday;
      }).length;
    }

    var thucState = readNorm(THUC_DON_KEY, resolveThucDonCore(options));
    var thucCore = resolveThucDonCore(options);
    if (thucState && thucCore && typeof thucCore.aggregateShopping === 'function') {
      var weekPlan = thucState.plan.filter(function (e) { return e.date >= monday && e.date <= sunday; });
      report.shopping.planEntries = weekPlan.length;
      var items = thucCore.aggregateShopping(weekPlan, thucState.recipes);
      report.shopping.items = items.length;
      report.shopping.bought = items.filter(function (item) {
        return thucState.bought[thucCore.boughtKey(monday, item.key)] === true;
      }).length;
    }

    if (includeMoney) {
      var soState = readNorm(SO_THU_CHI_KEY, resolveSoThuChiCore(options));
      if (soState) {
        soState.transactions.forEach(function (tx) {
          if (tx.date < monday || tx.date > sunday) return;
          if (tx.type === 'income') report.money.income += tx.amount;
          else report.money.expense += tx.amount;
        });
        report.money.balance = report.money.income - report.money.expense;
      }
    }

    return report;
  }

  /* ---------- Sao lưu, phục hồi, dung lượng, thùng rác dùng chung (đợt 10) ---------- */

  var BACKUP_VERSION = 1;
  var SHARED_TRASH_KEY = 'goc-nho-trash/v1';

  var BACKUP_MODULES = [
    { id: 'nhip-hoc', key: NHIP_HOC_KEY, label: 'Nhịp Học', coreOption: 'nhipHoc' },
    { id: 'the-nho', key: THE_NHO_KEY, label: 'Thẻ Nhớ', coreOption: 'theNho' },
    { id: 'gpa-la-ban', key: GPA_KEY, label: 'GPA La Bàn', coreOption: 'gpa' },
    { id: 'so-thu-chi', key: SO_THU_CHI_KEY, label: 'Sổ Thu Chi', coreOption: 'soThuChi' },
    { id: 'thuc-don-tuan', key: THUC_DON_KEY, label: 'Thực Đơn Tuần', coreOption: 'thucDon' },
    { id: 'ghi-chu', key: GHI_CHU_KEY, label: 'Ghi chú', coreOption: 'ghiChu' },
    { id: 'thoi-quen', key: THOI_QUEN_KEY, label: 'Thói Quen', coreOption: 'thoiQuen' },
    { id: 'tien-ich', key: TIEN_ICH_KEY, label: 'Hộp Tiện Ích', coreOption: 'tienIch' },
    { id: 'ung-tuyen', key: UNG_TUYEN_KEY, label: 'Ứng Tuyển', coreOption: 'ungTuyen' },
    { id: 'bien-ban', key: BIEN_BAN_KEY, label: 'Biên Bản Họp', coreOption: 'bienBan' },
    { id: 'okr', key: OKR_KEY, label: 'Mục Tiêu Quý', coreOption: 'okr' },
    { id: 'trang-chu', key: HOME_PREFS_KEY, label: 'Trang chủ & widget' },
    { id: 'khay-luu', key: TRAY_KEY, label: 'Ghi nhanh' },
    { id: 'luat-tu-dong', key: FLOWS_KEY, label: 'Nhắc tự động' },
    { id: 'thung-rac', key: SHARED_TRASH_KEY, label: 'Thùng rác' }
  ];

  var BACKUP_COLLECTIONS = {
    'nhip-hoc': ['tasks', 'projects', 'sessions', 'pomodoroPresets'],
    'the-nho': ['cards'],
    'gpa-la-ban': ['courses', 'planned', 'scenarios'],
    'so-thu-chi': ['transactions', 'wallets', 'transfers', 'recurring', 'savingsGoals', 'groupExpenses', 'trash'],
    'thuc-don-tuan': ['recipes', 'plan', 'pantry', 'priceBook', 'menuTemplates', 'checkouts', 'expenseDrafts'],
    'ghi-chu': ['notes', 'savedFilters', 'cardSources'],
    'thoi-quen': ['habits', 'goals', 'nextWeekPlan'],
    'tien-ich': ['countdowns'],
    'ung-tuyen': ['applications'],
    'bien-ban': ['meetings'],
    'okr': ['objectives']
  };

  function utf8ByteLength(str) {
    var text = String(str === undefined || str === null ? '' : str);
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
    return unescape(encodeURIComponent(text)).length;
  }

  function backupModuleById(id) {
    for (var i = 0; i < BACKUP_MODULES.length; i++) {
      if (BACKUP_MODULES[i].id === id) return BACKUP_MODULES[i];
    }
    return null;
  }

  function resolveCoreForModule(options, moduleId) {
    if (moduleId === 'nhip-hoc') return resolveNhipHocCore(options);
    if (moduleId === 'the-nho') return resolveTheNhoCore(options);
    if (moduleId === 'gpa-la-ban') return resolveGpaCore(options);
    if (moduleId === 'so-thu-chi') return resolveSoThuChiCore(options);
    if (moduleId === 'thuc-don-tuan') return resolveThucDonCore(options);
    if (moduleId === 'ghi-chu') return resolveGhiChuCore(options);
    if (moduleId === 'thoi-quen') return resolveThoiQuenCore(options);
    if (moduleId === 'tien-ich') return resolveTienIchCore(options);
    if (moduleId === 'ung-tuyen') return resolveUngTuyenCore(options);
    if (moduleId === 'bien-ban') return resolveBienBanCore(options);
    if (moduleId === 'okr') return resolveOkrCore(options);
    return null;
  }

  function normalizeModuleData(options, moduleId, data) {
    var core = resolveCoreForModule(options, moduleId);
    if (core && typeof core.normalizeState === 'function') {
      try { return core.normalizeState(data); } catch (e) { return null; }
    }
    if (moduleId === 'tien-ich') {
      if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
      var countdowns = core && typeof core.cleanCountdowns === 'function'
        ? core.cleanCountdowns(data.countdowns) : (Array.isArray(data.countdowns) ? data.countdowns : []);
      return { countdowns: countdowns };
    }
    if (moduleId === 'trang-chu') return normalizeHomePrefs(data);
    if (moduleId === 'khay-luu') {
      if (!data || typeof data !== 'object') return null;
      return { items: cleanTrayItems(data.items) };
    }
    if (moduleId === 'luat-tu-dong') return cleanFlows(data);
    if (moduleId === 'thung-rac') return cleanSharedTrash(data);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  }

  function recordCountOf(moduleId, data) {
    if (!data || typeof data !== 'object') return 0;
    var fields = BACKUP_COLLECTIONS[moduleId] || [];
    var total = 0;
    fields.forEach(function (f) {
      if (Array.isArray(data[f])) total += data[f].length;
    });
    if (moduleId === 'trang-chu') return 1;
    if (moduleId === 'khay-luu') return Array.isArray(data.items) ? data.items.length : 0;
    if (moduleId === 'luat-tu-dong') return Array.isArray(data.rules) ? data.rules.length : 0;
    if (moduleId === 'thung-rac') return Array.isArray(data) ? data.length : 0;
    if (moduleId === 'tien-ich') return Array.isArray(data.countdowns) ? data.countdowns.length : 0;
    return total;
  }

  function idsInCollection(data, field) {
    var out = {};
    var list = data && Array.isArray(data[field]) ? data[field] : [];
    list.forEach(function (item) {
      if (item && typeof item.id === 'string' && item.id) out[item.id] = item;
    });
    return out;
  }

  function itemTimestamp(item) {
    if (!item || typeof item !== 'object') return 0;
    var fields = ['updatedAt', 'deletedAt', 'createdAt'];
    for (var i = 0; i < fields.length; i++) {
      var v = Number(item[fields[i]]);
      if (isFinite(v) && v > 0) return v;
    }
    return 0;
  }

  function storageStats(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var rows = BACKUP_MODULES.map(function (mod) {
      var raw = null;
      var present = false;
      try {
        raw = storage && typeof storage.getItem === 'function' ? storage.getItem(mod.key) : null;
        present = raw !== null && raw !== undefined;
      } catch (e) {
        present = false;
      }
      var records = 0;
      if (present) {
        try {
          var parsed = JSON.parse(raw);
          var normalized = normalizeModuleData(options, mod.id, parsed);
          records = normalized ? recordCountOf(mod.id, normalized) : 0;
        } catch (e) { records = 0; }
      }
      return {
        id: mod.id, label: mod.label, key: mod.key,
        present: present, bytes: present ? utf8ByteLength(raw) : 0, records: records
      };
    });
    var total = rows.reduce(function (s, r) { return s + r.bytes; }, 0);
    return { rows: rows, totalBytes: total };
  }

  function buildBackup(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var wanted = {};
    (Array.isArray(options.modules) && options.modules.length
      ? options.modules
      : BACKUP_MODULES.map(function (m) { return m.id; })
    ).forEach(function (id) { wanted[id] = true; });
    var modules = {};
    BACKUP_MODULES.forEach(function (mod) {
      if (!wanted[mod.id]) return;
      var raw = null;
      try {
        raw = storage && typeof storage.getItem === 'function' ? storage.getItem(mod.key) : null;
      } catch (e) {
        raw = null;
      }
      if (raw === null || raw === undefined) {
        modules[mod.id] = { key: mod.key, present: false, data: null };
        return;
      }
      try {
        modules[mod.id] = { key: mod.key, present: true, data: JSON.parse(raw) };
      } catch (e) {
        modules[mod.id] = { key: mod.key, present: true, data: null, raw: String(raw), corrupt: true };
      }
    });
    return {
      app: 'goc-nho',
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      modules: modules
    };
  }

  function parseBackup(jsonText) {
    try {
      var parsed = JSON.parse(String(jsonText || ''));
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'goc-nho' ||
        !parsed.modules || typeof parsed.modules !== 'object' || Array.isArray(parsed.modules)) {
        return { ok: false, error: 'Tệp không phải bản sao lưu Góc nhỏ hợp lệ.', backup: null };
      }
      if (Math.floor(Number(parsed.version)) !== BACKUP_VERSION) {
        return { ok: false, error: 'Phiên bản sao lưu không được hỗ trợ: ' + parsed.version, backup: null };
      }
      return { ok: true, error: null, backup: parsed };
    } catch (e) {
      return { ok: false, error: 'Tệp sao lưu không đọc được JSON: ' + e.message, backup: null };
    }
  }

  function previewBackup(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    var parsed = parseBackup(options.backupText);
    var report = {
      ok: parsed.ok,
      errors: parsed.error ? [parsed.error] : [],
      version: parsed.backup ? parsed.backup.version : null,
      exportedAt: parsed.backup ? parsed.backup.exportedAt || null : null,
      modules: []
    };
    if (!parsed.ok) return report;
    BACKUP_MODULES.forEach(function (mod) {
      var incoming = parsed.backup.modules[mod.id];
      var row = {
        id: mod.id, label: mod.label, key: mod.key,
        status: 'missing', records: 0, conflicts: { new: 0, overlap: 0 }, error: null
      };
      if (!incoming || incoming.present === false) {
        report.modules.push(row);
        return;
      }
      if (incoming.corrupt || incoming.data === null || incoming.data === undefined) {
        row.status = 'corrupt';
        row.error = 'Bản sao lưu của module này bị hỏng, sẽ không nhập đè.';
        report.modules.push(row);
        return;
      }
      var normalized = normalizeModuleData(options, mod.id, incoming.data);
      if (!normalized) {
        row.status = 'invalid';
        row.error = 'Dữ liệu không đúng cấu trúc của module.';
        report.modules.push(row);
        return;
      }
      row.status = 'ok';
      row.records = recordCountOf(mod.id, normalized);
      var currentRaw = null;
      try { currentRaw = storage && typeof storage.getItem === 'function' ? storage.getItem(mod.key) : null; } catch (e) { currentRaw = null; }
      var current = null;
      if (currentRaw) {
        try { current = normalizeModuleData(options, mod.id, JSON.parse(currentRaw)); } catch (e) { current = null; }
      }
      var fields = BACKUP_COLLECTIONS[mod.id] || [];
      fields.forEach(function (field) {
        var incomingById = idsInCollection(normalized, field);
        var currentById = idsInCollection(current, field);
        Object.keys(incomingById).forEach(function (id) {
          if (currentById[id]) row.conflicts.overlap += 1;
          else row.conflicts.new += 1;
        });
        var incomingNoId = (normalized[field] || []).filter(function (x) { return !(x && x.id); }).length;
        row.conflicts.new += incomingNoId;
      });
      report.modules.push(row);
    });
    return report;
  }

  function mergeCollection(currentList, incomingList) {
    var current = Array.isArray(currentList) ? currentList.slice() : [];
    var indexById = {};
    current.forEach(function (item, idx) {
      if (item && item.id) indexById[item.id] = idx;
    });
    (Array.isArray(incomingList) ? incomingList : []).forEach(function (item) {
      if (item && item.id && indexById[item.id] !== undefined) {
        var existing = current[indexById[item.id]];
        if (itemTimestamp(item) >= itemTimestamp(existing)) {
          current[indexById[item.id]] = item;
        }
      } else {
        if (item && item.id) indexById[item.id] = current.length;
        current.push(item);
      }
    });
    return current;
  }

  function mergeModuleData(current, incoming, moduleId, mode) {
    if (mode === 'replace') return incoming;
    if (!current || typeof current !== 'object') return incoming;
    if (!incoming || typeof incoming !== 'object') return current;
    if (Array.isArray(incoming)) return mergeCollection(current, incoming);
    var out = {};
    Object.keys(current).forEach(function (k) { out[k] = current[k]; });
    Object.keys(incoming).forEach(function (k) {
      var fields = BACKUP_COLLECTIONS[moduleId] || [];
      if (fields.indexOf(k) !== -1 && Array.isArray(incoming[k])) {
        out[k] = mergeCollection(current[k], incoming[k]);
      } else if (incoming[k] && typeof incoming[k] === 'object' && !Array.isArray(incoming[k]) &&
        current[k] && typeof current[k] === 'object' && !Array.isArray(current[k])) {
        out[k] = Object.assign({}, current[k], incoming[k]);
      } else {
        out[k] = incoming[k];
      }
    });
    return out;
  }

  function cleanSharedTrash(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.slice(-200).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      if (!backupModuleById(item.module) && item.module !== 'trang-chu') return;
      if (typeof item.recordId !== 'string' || !item.recordId) return;
      if (!item.snapshot || typeof item.snapshot !== 'object') return;
      var at = Number(item.deletedAt);
      out.push({
        id: typeof item.id === 'string' && item.id ? item.id : '',
        module: item.module,
        recordId: item.recordId,
        title: typeof item.title === 'string' ? item.title.slice(0, 120) : '',
        deletedAt: isFinite(at) && at > 0 ? at : 0,
        snapshot: item.snapshot
      });
    });
    return out.slice(-200);
  }

  function diagnoseStorage(a, b, c) {
    var options = normalizeOptions(a, b, c);
    var storage = resolveStorage(options);
    return BACKUP_MODULES.map(function (mod) {
      var raw = null;
      try {
        raw = storage && typeof storage.getItem === 'function' ? storage.getItem(mod.key) : null;
      } catch (e) {
        return {
          id: mod.id, label: mod.label, key: mod.key, status: 'error',
          message: 'Không đọc được bộ lưu trữ.', bytes: 0, records: 0, raw: null
        };
      }
      if (raw === null || raw === undefined) {
        return {
          id: mod.id, label: mod.label, key: mod.key, status: 'missing',
          message: 'Chưa có dữ liệu.', bytes: 0, records: 0, raw: null
        };
      }
      var parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        return {
          id: mod.id, label: mod.label, key: mod.key, status: 'corrupt',
          message: 'Hỏng: không đọc được JSON.', bytes: utf8ByteLength(raw), records: 0, raw: String(raw)
        };
      }
      var normalized = normalizeModuleData(options, mod.id, parsed);
      if (!normalized) {
        return {
          id: mod.id, label: mod.label, key: mod.key, status: 'invalid',
          message: 'Hỏng: sai cấu trúc dữ liệu.', bytes: utf8ByteLength(raw), records: 0, raw: String(raw)
        };
      }
      return {
        id: mod.id, label: mod.label, key: mod.key, status: 'ok',
        message: 'Hợp lệ.', bytes: utf8ByteLength(raw),
        records: recordCountOf(mod.id, normalized), raw: String(raw)
      };
    });
  }

  return {
    VERSION: '1.0.0',
    NHIP_HOC_KEY: NHIP_HOC_KEY,
    THE_NHO_KEY: THE_NHO_KEY,
    GPA_KEY: GPA_KEY,
    SO_THU_CHI_KEY: SO_THU_CHI_KEY,
    THUC_DON_KEY: THUC_DON_KEY,
    GHI_CHU_KEY: GHI_CHU_KEY,
    THOI_QUEN_KEY: THOI_QUEN_KEY,
    TIEN_ICH_KEY: TIEN_ICH_KEY,
    TRAY_KEY: TRAY_KEY,
    FLOWS_KEY: FLOWS_KEY,
    SHARED_TRASH_KEY: SHARED_TRASH_KEY,
    BACKUP_VERSION: BACKUP_VERSION,
    BACKUP_MODULES: BACKUP_MODULES,
    HOME_PREFS_KEY: HOME_PREFS_KEY,
    STORAGE_KEYS: STORAGE_KEYS,
    TOOLS: TOOLS,
    todayString: todayString,
    isValidDay: isValidDay,
    readStoredJson: readStoredJson,
    readJson: readStoredJson,
    defaultHomePrefs: defaultHomePrefs,
    normalizeHomePrefs: normalizeHomePrefs,
    summarizeNhipHoc: summarizeNhipHoc,
    summarizeTheNho: summarizeTheNho,
    summarizeGpa: summarizeGpa,
    summarizeSoThuChi: summarizeSoThuChi,
    summarizeThucDon: summarizeThucDon,
    summarizeGhiChu: summarizeGhiChu,
    summarizeThoiQuen: summarizeThoiQuen,
    summarizeTienIch: summarizeTienIch,
    summarizeVanPhong: summarizeVanPhong,
    summarizeUngTuyen: summarizeUngTuyen,
    summarizeBienBan: summarizeBienBan,
    summarizeOkr: summarizeOkr,
    foldText: foldTextDash,
    searchAll: searchAll,
    cleanTrayItems: cleanTrayItems,
    validateTrayInput: validateTrayInput,
    cleanFlows: cleanFlows,
    cleanRule: cleanRule,
    validateRule: validateRule,
    evaluateRules: evaluateRules,
    previewRuleActions: evaluateRules,
    applyFlowResults: applyFlowResults,
    buildStudyFlow: buildStudyFlow,
    dueReviewTaskInput: dueReviewTaskInput,
    buildWeeklyReport: buildWeeklyReport,
    utf8ByteLength: utf8ByteLength,
    storageStats: storageStats,
    buildBackup: buildBackup,
    parseBackup: parseBackup,
    previewBackup: previewBackup,
    mergeModuleData: mergeModuleData,
    cleanSharedTrash: cleanSharedTrash,
    diagnoseStorage: diagnoseStorage,
    normalizeModuleData: normalizeModuleData,
    summarizeDashboard: summarizeDashboard,
    getDashboardSummary: summarizeDashboard,
    buildDashboardSummary: summarizeDashboard
  };
});
