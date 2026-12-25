/*
 * Văn Phòng Hôm Nay — app.js
 * Trang lớn tổng hợp (chỉ đọc) từ dữ liệu cục bộ của từng ứng dụng:
 * việc hôm nay, thẻ đến hạn, phỏng vấn sắp tới, họp hôm nay, tiến độ OKR
 * và tiền tháng (tuân theo che tiền/chế độ riêng tư của trang chủ).
 */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayString() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fmtDay(dayStr) {
    if (!dayStr) return '—';
    var p = dayStr.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function fmtMoney(n) {
    return new Intl.NumberFormat('vi-VN').format(n) + ' ₫';
  }

  function weekdayVi(dayStr) {
    var labels = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var p = (dayStr || '').split('-');
    if (p.length !== 3) return '';
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return labels[d.getUTCDay()] + ', ';
  }

  function readState(key, core) {
    if (!core || typeof core.normalizeState !== 'function') return null;
    var raw = null;
    try { raw = window.localStorage.getItem(key); } catch (e) { return null; }
    if (!raw) return null;
    try { return core.normalizeState(JSON.parse(raw)); } catch (e) { return null; }
  }

  function homePrefs() {
    try {
      var raw = window.localStorage.getItem('goc-nho-home/v1');
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function emptyNote(container, text) {
    container.appendChild(el('p', 'hub-empty', text));
  }

  function renderTasks(today) {
    var box = byId('hub-tasks');
    var state = readState('nhip-hoc/v1', window.NhipHocCore);
    if (!state || !Array.isArray(state.tasks)) {
      emptyNote(box, 'Chưa có dữ liệu Nhịp Học — mở Nhịp Học để bắt đầu ngày làm việc.');
      return;
    }
    var open = state.tasks.filter(function (t) { return !t.parentId && !t.done; });
    var todayTasks = open.filter(function (t) { return t.scheduledDay === today; });
    var overdue = open.filter(function (t) { return t.scheduledDay && t.scheduledDay < today; });
    var inbox = open.filter(function (t) { return !t.scheduledDay; });
    todayTasks.sort(function (a, b) {
      var sa = a.scheduledStart || '99:99'; var sb = b.scheduledStart || '99:99';
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    if (!todayTasks.length && !overdue.length) {
      emptyNote(box, 'Hôm nay chưa xếp lịch việc nào' + (inbox.length ? ' (hộp thư còn ' + inbox.length + ' việc chưa xếp lịch)' : '') + '.');
      return;
    }
    var ul = el('ul', 'hub-list');
    overdue.forEach(function (t) {
      var li = el('li', 'hub-list__row hub-list__row--overdue');
      li.appendChild(el('span', 'hub-list__text', t.text));
      li.appendChild(el('span', 'hub-list__tag', 'Quá hạn ' + fmtDay(t.scheduledDay)));
      ul.appendChild(li);
    });
    todayTasks.forEach(function (t) {
      var li = el('li', 'hub-list__row');
      li.appendChild(el('span', 'hub-list__text', t.text));
      if (t.scheduledStart) li.appendChild(el('span', 'hub-list__tag', t.scheduledStart));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    if (inbox.length) {
      box.appendChild(el('p', 'hub-note', 'Hộp thư chưa xếp lịch: ' + inbox.length + ' việc.'));
    }
  }

  function renderCards(today) {
    var box = byId('hub-cards');
    var state = readState('the-nho/v1', window.TheNhoCore);
    if (!state || !Array.isArray(state.cards) || !window.TheNhoCore.computeStats) {
      emptyNote(box, 'Chưa có dữ liệu Thẻ Nhớ.');
      return;
    }
    var stats = window.TheNhoCore.computeStats(state.cards, today);
    var due = typeof stats.dueNow === 'number' ? stats.dueNow : 0;
    box.appendChild(el('p', 'hub-big', due + ' thẻ'));
    box.appendChild(el('p', 'hub-note', due > 0 ? 'đến hạn ôn hôm nay.' : 'Không có thẻ nào đến hạn hôm nay.'));
  }

  function renderInterviews(today) {
    var box = byId('hub-interviews');
    var core = window.UngTuyenCore;
    var state = readState('ung-tuyen/v1', core);
    if (!state || !core.pipelineStats) {
      emptyNote(box, 'Chưa có hồ sơ ứng tuyển nào.');
      return;
    }
    var stats = core.pipelineStats(state, today);
    if (!stats.interviewsSoon.length && !stats.interviewsOverdue.length) {
      emptyNote(box, stats.total ? 'Không có buổi phỏng vấn nào trong 7 ngày tới.' : 'Chưa có hồ sơ ứng tuyển nào.');
      return;
    }
    var ul = el('ul', 'hub-list');
    stats.interviewsOverdue.forEach(function (a) {
      var li = el('li', 'hub-list__row hub-list__row--overdue');
      var link = el('a', 'hub-list__link', a.company + (a.role ? ' — ' + a.role : ''));
      link.href = '../ung-tuyen/index.html#job-' + a.id;
      li.appendChild(link);
      li.appendChild(el('span', 'hub-list__tag', 'Quá hạn ' + fmtDay(a.interviewDay)));
      ul.appendChild(li);
    });
    stats.interviewsSoon.forEach(function (a) {
      var li = el('li', 'hub-list__row');
      var link = el('a', 'hub-list__link', a.company + (a.role ? ' — ' + a.role : ''));
      link.href = '../ung-tuyen/index.html#job-' + a.id;
      li.appendChild(link);
      li.appendChild(el('span', 'hub-list__tag', fmtDay(a.interviewDay)));
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  function renderMeetings(today, privacy) {
    var box = byId('hub-meetings');
    var core = window.BienBanCore;
    var state = readState('bien-ban/v1', core);
    if (!state || !Array.isArray(state.meetings)) {
      emptyNote(box, 'Chưa có biên bản họp nào.');
      return;
    }
    var todays = core.meetingsOnDay(state, today);
    if (todays.length) {
      var ul = el('ul', 'hub-list');
      todays.forEach(function (m) {
        var li = el('li', 'hub-list__row');
        var link = el('a', 'hub-list__link', privacy ? 'Cuộc họp hôm nay' : m.title);
        link.href = '../bien-ban/index.html#meeting-' + m.id;
        li.appendChild(link);
        li.appendChild(el('span', 'hub-list__tag', (m.attendees || []).length + ' người tham dự'));
        ul.appendChild(li);
      });
      box.appendChild(ul);
      return;
    }
    var sorted = state.meetings.slice().sort(function (a, b) { return a.day < b.day ? 1 : -1; });
    if (sorted.length) {
      emptyNote(box, 'Hôm nay không có họp. Gần nhất: ' + (privacy ? 'một cuộc họp' : sorted[0].title) + ' (' + fmtDay(sorted[0].day) + ').');
    } else {
      emptyNote(box, 'Chưa có biên bản họp nào.');
    }
  }

  function renderOkr(today) {
    var box = byId('hub-okr');
    var core = window.OkrCore;
    var state = readState('okr/v1', core);
    if (!state || !core.quarterStats) {
      emptyNote(box, 'Chưa có mục tiêu quý nào.');
      return;
    }
    var q = core.quarterOf(today);
    var stats = core.quarterStats(state, q);
    if (!stats.objectives) {
      emptyNote(box, core.quarterLabel(q) + ' chưa có mục tiêu nào.');
      return;
    }
    box.appendChild(el('p', 'hub-big', Math.round(stats.avgProgress * 100) + '%'));
    var bar = el('div', 'goal-bar hub-bar');
    bar.setAttribute('aria-hidden', 'true');
    var fill = el('div', 'goal-bar__fill');
    fill.style.width = Math.round(stats.avgProgress * 100) + '%';
    bar.appendChild(fill);
    box.appendChild(bar);
    box.appendChild(el('p', 'hub-note', stats.objectives + ' mục tiêu · ' + stats.keyResults +
      ' kết quả then chốt · ' + stats.doneKeyResults + ' đã hoàn thành trong ' + core.quarterLabel(q) + '.'));
  }

  function renderMoney(today, masked) {
    var box = byId('hub-money');
    var core = window.SoThuChiCore;
    var state = readState('so-thu-chi/v1', core);
    if (!state || !core.summarizeMonth) {
      emptyNote(box, 'Chưa có dữ liệu Sổ Thu Chi.');
      return;
    }
    var month = today.slice(0, 7);
    var s = core.summarizeMonth(state.transactions, month);
    if (!s || typeof s !== 'object') {
      emptyNote(box, 'Chưa đọc được số liệu tháng này.');
      return;
    }
    if (masked) {
      box.appendChild(el('p', 'hub-big', '••••••'));
      box.appendChild(el('p', 'hub-note', (s.count || 0) + ' giao dịch tháng ' + month.split('-')[1] + '/' + month.split('-')[0] + ' · số tiền đang ẩn theo cài đặt trang chủ.'));
      return;
    }
    var ul = el('ul', 'hub-money-list');
    [['Thu vào', s.income], ['Chi ra', s.expense], ['Chênh lệch tháng', s.balance]].forEach(function (pair) {
      var li = el('li', 'hub-money-row');
      li.appendChild(el('span', 'hub-money-row__label', pair[0]));
      li.appendChild(el('span', 'hub-money-row__value', fmtMoney(pair[1])));
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  function init() {
    var today = todayString();
    var prefs = homePrefs();
    var privacy = prefs.privacy === true;
    var masked = privacy || prefs.showMoney !== true;
    var dateLine = byId('hub-date-line');
    if (dateLine) {
      dateLine.textContent = weekdayVi(today) + fmtDay(today) + (today.slice(0, 4) === String(new Date().getFullYear()) ? '' : '') +
        ' — tổng hợp từ các ứng dụng, chỉnh sửa ở từng ứng dụng.';
    }
    renderTasks(today);
    renderCards(today);
    renderInterviews(today);
    renderMeetings(today, privacy);
    renderOkr(today);
    renderMoney(today, masked);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
