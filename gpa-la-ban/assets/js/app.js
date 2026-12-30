/*
 * GPA La Bàn — app.js
 * Giao diện, lưu trữ và tương tác. Mọi phép tính nằm ở core.js (window.GpaCore).
 */
(function () {
  'use strict';

  var core = window.GpaCore;
  if (!core) return;

  var STORAGE_KEY = 'gpa-la-ban/v1';
  var DEFAULT_TARGET = 3.5;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var GEOM = { cx: 180, cy: 204, r: 150 };
  var ARC_LEN = Math.PI * GEOM.r;

  var TRASH_SVG =
    '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.5h7.6l.7-9.5M8.5 9v4M11.5 9v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  var SAMPLE_COURSES = [
    { name: 'Giải tích 1', credits: 4, grade: 'B+' },
    { name: 'Vật lý đại cương 1', credits: 3, grade: 'B' },
    { name: 'Lập trình Python', credits: 3, grade: 'A' },
    { name: 'Tiếng Anh B1', credits: 3, grade: 'B+' },
    { name: 'Triết học Mác – Lênin', credits: 3, grade: 'C+' }
  ];
  var SAMPLE_PLANNED = [
    { name: 'Giải tích 2', credits: 4, grade: null },
    { name: 'Cấu trúc dữ liệu & giải thuật', credits: 4, grade: null },
    { name: 'Mạng máy tính', credits: 3, grade: null }
  ];

  var NF2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var NF1 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  var state = null;
  var lastAnalysis = null;
  var lastWhatIfNote = '';
  var idSeq = 0;
  var announceTimer = null;
  var ui = {};
  var presetButtons = [];

  /* ---------- Tiện ích ---------- */

  function byId(id) { return document.getElementById(id); }

  function fmt2(n) { return NF2.format(n); }
  function fmt1(n) { return NF1.format(n); }

  function fmtTargetInput(v) {
    var s = core.roundTo(v, 2).toFixed(2);
    s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('.', ',');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function formatNow() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function svgEl(tag, attrs, text) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    }
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeId() {
    idSeq += 1;
    return 'i' + idSeq + '-' + Math.floor(Math.random() * 1e6).toString(36);
  }

  function findById(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function nextDefaultName(list, base) {
    var used = {};
    list.forEach(function (item) { if (item.name) used[item.name] = true; });
    var n = 1;
    while (used[base + ' ' + n]) n += 1;
    return base + ' ' + n;
  }

  function gradeTone(id) {
    var gpa = core.gradeToGpa(id);
    if (gpa >= 3.7) return 'great';
    if (gpa >= 2.7) return 'good';
    if (gpa >= 1.7) return 'mid';
    return 'low';
  }

  function announce(message) {
    if (!ui.srStatus) return;
    window.clearTimeout(announceTimer);
    ui.srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { ui.srStatus.textContent = message; }, 30);
  }

  /* ---------- Trạng thái & lưu trữ ---------- */

  function withIds(items, prefix) {
    return items.map(function (item) {
      var cleaned = core.cleanCourse ? core.cleanCourse(item) : null;
      if (cleaned) {
        cleaned.id = makeId();
        return cleaned;
      }
      return {
        id: makeId(), name: item.name || '', credits: item.credits, grade: item.grade || null,
        semester: item.semester || '', examDate: null, components: [], derived: false
      };
    });
  }

  function sampleState() {
    return {
      courses: withIds(SAMPLE_COURSES),
      planned: withIds(SAMPLE_PLANNED),
      target: DEFAULT_TARGET,
      scenarios: [],
      studyGoals: [],
      isSample: true
    };
  }

  function emptyState() {
    return {
      courses: [], planned: [], target: DEFAULT_TARGET,
      scenarios: [], studyGoals: [], isSample: false
    };
  }

  function normalizeLoaded(items, hasGrade) {
    var used = {};
    return items.map(function (item) {
      var id = item.id;
      if (typeof id !== 'string' || !id || used[id]) id = makeId();
      used[id] = true;
      var out = { id: id, name: item.name || '', credits: item.credits };
      if (hasGrade) out.grade = item.grade || null;
      out.semester = item.semester || '';
      if (hasGrade) {
        out.examDate = item.examDate || null;
        out.components = Array.isArray(item.components) ? item.components : [];
        out.derived = item.derived === true;
      }
      return out;
    });
  }

  function normalizeScenariosLoaded(scenarios) {
    var used = {};
    return (scenarios || []).map(function (s) {
      var id = s.id;
      if (typeof id !== 'string' || !id || used[id]) id = makeId();
      used[id] = true;
      return {
        id: id,
        name: s.name || '',
        target: s.target,
        courses: normalizeLoaded(s.courses || [], true),
        planned: normalizeLoaded(s.planned || [], true)
      };
    });
  }

  function loadInitialState() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      var norm = core.normalizeState(parsed);
      if (norm) {
        return {
          courses: normalizeLoaded(norm.courses, true),
          planned: normalizeLoaded(norm.planned, true),
          target: norm.target !== null ? norm.target : DEFAULT_TARGET,
          scenarios: normalizeScenariosLoaded(norm.scenarios),
          studyGoals: norm.studyGoals || [],
          isSample: parsed.isSample === true
        };
      }
    }
    return sampleState();
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        courses: state.courses,
        planned: state.planned,
        target: state.target,
        scenarios: state.scenarios || [],
        studyGoals: state.studyGoals || [],
        isSample: state.isSample
      }));
      if (ui.storageWarning) ui.storageWarning.hidden = true;
    } catch (e) {
      if (ui.storageWarning) ui.storageWarning.hidden = false;
    }
  }

  /* ---------- Dựng phần tĩnh ---------- */

  function fillGradeOptions(select, placeholder) {
    select.textContent = '';
    var p = el('option', '', placeholder);
    p.value = '';
    select.appendChild(p);
    core.GRADES.forEach(function (g) {
      var o = el('option', '', g.id + ' · ' + fmt1(g.gpa));
      o.value = g.id;
      select.appendChild(o);
    });
  }

  function buildStaticUI() {
    fillGradeOptions(ui.courseGrade, 'Chọn điểm');

    presetButtons = [];
    core.TARGET_PRESETS.forEach(function (p) {
      var b = el('button', 'chip chip--preset', p.label + ' ' + fmt1(p.value));
      b.type = 'button';
      b.dataset.target = String(p.value);
      b.setAttribute('aria-pressed', 'false');
      b.title = 'Đặt mục tiêu ' + fmt1(p.value) + ' (' + p.label + ')';
      ui.targetPresets.appendChild(b);
      presetButtons.push(b);
    });

    var body = ui.scaleBody;
    core.GRADES.forEach(function (g) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = g.id;
      tr.appendChild(th);
      var parts = g.title.split(' — ');
      tr.appendChild(el('td', '', parts.length > 1 ? parts.slice(1).join(' — ') : ''));
      tr.appendChild(el('td', 'num', fmt1(g.gpa)));
      body.appendChild(tr);
    });
  }

  /* ---------- La bàn SVG ---------- */

  function polar(gpa, radius) {
    var angle = Math.PI * (1 - clamp(gpa, 0, 4) / 4);
    return {
      x: GEOM.cx + radius * Math.cos(angle),
      y: GEOM.cy - radius * Math.sin(angle)
    };
  }

  function buildGauge() {
    var svg = ui.gaugeSvg;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var desc = svgEl('desc', { id: 'gauge-desc' });
    svg.appendChild(desc);
    ui.gaugeDesc = desc;

    var d = 'M ' + (GEOM.cx - GEOM.r) + ' ' + GEOM.cy +
      ' A ' + GEOM.r + ' ' + GEOM.r + ' 0 0 1 ' + (GEOM.cx + GEOM.r) + ' ' + GEOM.cy;

    svg.appendChild(svgEl('path', { d: d, class: 'gauge-track', fill: 'none' }));

    ui.progressArc = svgEl('path', {
      d: d,
      class: 'gauge-progress',
      fill: 'none',
      'stroke-dasharray': ARC_LEN + ' ' + ARC_LEN,
      'stroke-dashoffset': ARC_LEN
    });
    svg.appendChild(ui.progressArc);

    for (var i = 0; i <= 4; i++) {
      var p = polar(i, GEOM.r - 30);
      svg.appendChild(svgEl('text', {
        x: p.x, y: p.y + 4, 'text-anchor': 'middle', class: 'gauge-scale'
      }, String(i)));
    }

    ui.projDot = svgEl('circle', { r: 6.5, class: 'gauge-dot-proj', cx: 0, cy: 0 });
    svg.appendChild(ui.projDot);

    ui.curDot = svgEl('circle', { r: 8, class: 'gauge-dot-current', cx: 0, cy: 0 });
    svg.appendChild(ui.curDot);

    ui.targetMarker = svgEl('g', { class: 'gauge-target' });
    ui.targetUnder = svgEl('line', { class: 'gauge-target-under' });
    ui.targetOver = svgEl('line', { class: 'gauge-target-over' });
    ui.targetMarker.appendChild(ui.targetUnder);
    ui.targetMarker.appendChild(ui.targetOver);
    svg.appendChild(ui.targetMarker);

    ui.gaugeValueText = svgEl('text', { x: GEOM.cx, y: 160, 'text-anchor': 'middle', class: 'gauge-value' }, '—');
    svg.appendChild(ui.gaugeValueText);

    ui.gaugeCaptionText = svgEl('text', { x: GEOM.cx, y: 182, 'text-anchor': 'middle', class: 'gauge-caption' }, 'chưa có tín chỉ');
    svg.appendChild(ui.gaugeCaptionText);
  }

  function renderGauge(a) {
    var has = a.hasCurrent;
    var shown = has ? clamp(a.currentGpa, 0, 4) : 0;

    ui.progressArc.setAttribute('stroke-dashoffset', String(ARC_LEN * (1 - shown / 4)));
    ui.progressArc.style.visibility = has ? 'visible' : 'hidden';

    var cp = polar(shown, GEOM.r);
    ui.curDot.setAttribute('cx', cp.x);
    ui.curDot.setAttribute('cy', cp.y);
    ui.curDot.style.display = has ? '' : 'none';

    var tIn = polar(a.target, GEOM.r - 12);
    var tOut = polar(a.target, GEOM.r + 12);
    [ui.targetUnder, ui.targetOver].forEach(function (line) {
      line.setAttribute('x1', tIn.x);
      line.setAttribute('y1', tIn.y);
      line.setAttribute('x2', tOut.x);
      line.setAttribute('y2', tOut.y);
    });

    if (a.projectedGpa !== null && a.projectedGpa !== undefined) {
      var pp = polar(a.projectedGpa, GEOM.r);
      ui.projDot.setAttribute('cx', pp.x);
      ui.projDot.setAttribute('cy', pp.y);
      ui.projDot.style.display = '';
      ui.legendProjected.hidden = false;
    } else {
      ui.projDot.style.display = 'none';
      ui.legendProjected.hidden = true;
    }

    ui.gaugeValueText.textContent = has ? fmt2(a.currentGpa) : '—';
    ui.gaugeCaptionText.textContent = has ? 'GPA hiện tại' : 'chưa có tín chỉ';

    ui.gaugeDesc.textContent = 'Biểu đồ GPA trên thang 4: ' +
      (has ? 'hiện tại ' + fmt2(a.currentGpa) : 'chưa có tín chỉ') +
      ', mục tiêu ' + fmt2(a.target) +
      (a.projectedGpa !== null && a.projectedGpa !== undefined ? ', dự phóng ' + fmt2(a.projectedGpa) : '') + '.';
  }

  /* ---------- Kết quả ---------- */

  function targetKicker(t) {
    var cls = core.classifyGpa(t);
    if (cls.id === 'chua-dat') return 'Mục tiêu ' + fmt2(t);
    return 'Mốc ' + cls.label + ', mục tiêu ' + fmt2(t);
  }

  function setRich(node, parts) {
    node.textContent = '';
    parts.forEach(function (part) {
      if (typeof part === 'string') {
        node.appendChild(document.createTextNode(part));
      } else {
        var span = el('span', part.className || 'mark', part.text);
        node.appendChild(span);
      }
    });
  }

  function answerFor(a) {
    var T = a.target, G = a.currentGpa, C = a.currentCredits, x = a.plannedCredits;
    var M = a.maxAchievable, R = a.requiredAll, g = a.requiredGrade;
    var EPS = core.EPS;

    if (a.status === 'empty') {
      return {
        chip: 'Bắt đầu', tone: 'neutral', kicker: 'Chưa có dữ liệu',
        headline: ['Thêm học phần để la bàn chỉ đường.'],
        sub: 'Nhập các môn đã học và các môn sắp học ở khung bên cạnh, kết quả sẽ hiện ngay tại đây.'
      };
    }

    if (a.status === 'no-plan') {
      var above = a.hasCurrent && G + EPS >= T;
      if (above) {
        var over = G - T;
        return {
          chip: 'Đã chạm đích', tone: 'ok', kicker: targetKicker(T),
          headline: ['Bạn đang ở ', { text: fmt2(G) },
            over > 0.005 ? ', nhỉnh hơn mục tiêu ' + fmt2(T) + '.' : ', đúng mục tiêu ' + fmt2(T) + '.'],
          sub: 'Hiện có ' + C + ' tín chỉ với GPA ' + fmt2(G) + ' (' + a.currentClassification.label + '). Thêm các môn sắp học để biết được phép xuống thấp tới mức nào mà vẫn giữ mục tiêu.'
        };
      }
      return {
        chip: 'Chờ kế hoạch', tone: 'neutral', kicker: targetKicker(T),
        headline: ['Thêm môn sắp học để biết cần bao nhiêu điểm.'],
        sub: 'GPA hiện tại là ' + fmt2(G) + ' (' + a.currentClassification.label + ') sau ' + C + ' tín chỉ, còn cách mục tiêu ' + fmt2(T) + ' là ' + fmt2(T - G) + ' điểm.'
      };
    }

    if (a.status === 'feasible') {
      var tight = R > 3.9;
      var head = ['Cần trung bình ', { text: fmt2(R) }, ' ở ' + x + ' tín chỉ còn lại.'];
      var sub;
      if (!a.hasCurrent) {
        sub = 'Bạn chưa có tín chỉ tích lũy, nên mục tiêu ' + fmt2(T) + ' phụ thuộc hoàn toàn vào ' + x + ' tín chỉ sắp học.';
        if (g) sub += ' Mức ' + fmt2(R) + ' tương đương điểm ' + g.id + ' (' + fmt1(g.gpa) + ') trở lên ở mọi môn.';
      } else {
        var s = g ? 'Tương đương điểm ' + g.id + ' (' + fmt1(g.gpa) + ') trở lên ở mọi môn tới.' : '';
        var diff = R - G;
        if (Math.abs(diff) < 0.005) s += ' Ngang với phong độ hiện tại (' + fmt2(G) + ').';
        else if (diff > 0) s += ' Cao hơn phong độ hiện tại (' + fmt2(G) + ') ' + fmt2(diff) + ' điểm.';
        else s += ' Thấp hơn phong độ hiện tại (' + fmt2(G) + ') ' + fmt2(-diff) + ' điểm, cứ giữ nhịp là tới.';
        sub = s.trim();
      }
      return {
        chip: tight ? 'Khả thi, nhưng căng' : 'Khả thi', tone: tight ? 'tight' : 'ok',
        kicker: targetKicker(T), headline: head, sub: sub
      };
    }

    if (a.status === 'achieved') {
      var over2 = G - T;
      return {
        chip: 'Đã chạm đích', tone: 'ok', kicker: targetKicker(T),
        headline: ['Bạn đang ở ', { text: fmt2(G) },
          over2 > 0.005 ? ', nhỉnh hơn mục tiêu ' + fmt2(T) + '.' : ', đúng mục tiêu ' + fmt2(T) + '.'],
        sub: R <= 0 || !g
          ? 'Kể cả toàn điểm F ở ' + x + ' tín chỉ còn lại, bạn vẫn giữ được mục tiêu ' + fmt2(T) + '.'
          : 'Để giữ mục tiêu, ' + x + ' tín chỉ còn lại chỉ cần trung bình từ ' + fmt2(R) + ' trở lên (tương đương ' + g.id + ' · ' + fmt1(g.gpa) + ').'
      };
    }

    // impossible
    var gap = T - M;
    var gapText = core.roundTo(gap, 2);
    var headline = gapText >= 0.01
      ? ['Kể cả toàn điểm A, bạn vẫn thiếu ', { text: fmt2(gap) }, ' điểm.']
      : ['Kể cả toàn điểm A cũng không đủ mục tiêu.'];
    var subImp = 'Với ' + x + ' tín chỉ còn lại, GPA cao nhất bạn đạt được là ' + fmt2(M) + '.';
    if (a.minTotalRemainingCredits !== null) {
      subImp += ' Muốn chạm ' + fmt2(T) + ' cần tổng cộng ít nhất ' + a.minTotalRemainingCredits + ' tín chỉ còn lại và đạt A tất cả';
      subImp += a.extraCreditsNeeded > 0 ? ', nhiều hơn kế hoạch hiện tại ' + a.extraCreditsNeeded + ' tín chỉ.' : '.';
    } else {
      subImp += ' Vì đã có môn dưới A, mục tiêu 4,00 tuyệt đối không còn đạt được; hãy chọn mục tiêu thực tế hơn, ví dụ 3,60.';
    }
    return { chip: 'Chưa khả thi', tone: 'danger', kicker: targetKicker(T), headline: headline, sub: subImp };
  }

  function renderAnswer(a) {
    var v = answerFor(a);
    ui.statusChip.textContent = v.chip;
    ui.statusChip.dataset.tone = v.tone;
    ui.resultKicker.textContent = v.kicker;
    setRich(ui.resultHeadline, v.headline);
    ui.resultSub.textContent = v.sub;

    ui.statCurrent.textContent = a.hasCurrent ? fmt2(a.currentGpa) : '—';
    ui.statCredits.textContent = String(a.currentCredits);
    ui.statPlanned.textContent = String(a.plannedCredits);
    ui.statMax.textContent = a.maxAchievable !== null && a.maxAchievable !== undefined ? fmt2(a.maxAchievable) : '—';
  }

  /* ---------- Thử điểm dự kiến ---------- */

  function pct(gpa) { return clamp((gpa / 4) * 100, 0, 100); }

  function buildMeter(spec) {
    var meter = el('div', 'meter');
    meter.setAttribute('aria-hidden', 'true');
    if (spec.kind === 'single') {
      var fill = el('div', 'meter__fill meter__fill--' + (spec.tone || 'short'));
      fill.style.width = pct(spec.value) + '%';
      meter.appendChild(fill);
    } else {
      var band = el('div', 'meter__band meter__band--' + (spec.tone || 'mid'));
      var l = pct(spec.min);
      var r = pct(spec.max);
      band.style.left = l + '%';
      band.style.width = Math.max(0, r - l) + '%';
      meter.appendChild(band);
    }
    var tick = el('div', 'meter__tick');
    tick.style.left = clamp(pct(spec.tick), 1, 99) + '%';
    meter.appendChild(tick);
    return meter;
  }

  function renderWhatIf(a) {
    var body = ui.whatifBody;
    body.textContent = '';
    lastWhatIfNote = '';
    ui.whatifQuick.hidden = a.plannedCredits === 0;
    var clearBtn = ui.whatifQuick.querySelector('[data-whatif=""]');
    if (clearBtn) clearBtn.disabled = a.tentativeCredits === 0;

    if (a.plannedCredits === 0) {
      body.appendChild(el('p', 'whatif__hint', 'Chưa có môn sắp học. Thêm môn vào kế hoạch để thử các mức điểm dự kiến.'));
      return;
    }
    if (a.tentativeCredits === 0) {
      body.appendChild(el('p', 'whatif__hint', 'Chọn “điểm dự kiến” ở từng môn trong Kế hoạch sắp tới, hoặc bấm thử nhanh ở trên.'));
      return;
    }

    var view;
    var T = a.target;
    if (a.ungradedCredits === 0) {
      var P = a.projectedGpa;
      var met = P + core.EPS >= T;
      var note;
      if (met) {
        var over = P - T;
        note = core.roundTo(over, 2) >= 0.01
          ? 'Đạt mục tiêu ' + fmt2(T) + ', dư ' + fmt2(over) + ' điểm.'
          : 'Đạt đúng mục tiêu ' + fmt2(T) + '.';
      } else {
        var shortGap = T - P;
        note = core.roundTo(shortGap, 2) >= 0.01
          ? 'Còn thiếu ' + fmt2(shortGap) + ' điểm so với mục tiêu ' + fmt2(T) + '.'
          : 'Vẫn chưa chạm mục tiêu ' + fmt2(T) + '.';
      }
      view = {
        big: fmt2(P), caption: 'GPA dự phóng sau ' + a.plannedCredits + ' tín chỉ', note: note,
        tone: met ? 'ok' : 'warn',
        meter: { kind: 'single', value: P, tone: met ? 'ok' : 'short', tick: T }
      };
    } else {
      var t = a.tentativeCredits, u = a.ungradedCredits;
      if (a.remainingRequired > core.MAX_GPA + core.EPS) {
        var maxAfter = a.remainingMaxAchievable;
        var short2 = T - maxAfter;
        view = {
          big: fmt2(maxAfter), caption: 'GPA cao nhất có thể đạt', tone: 'danger',
          note: 'Với ' + t + ' tín chỉ đã dự kiến, kể cả đạt A toàn bộ ' + u + ' tín chỉ còn lại vẫn ' +
            (core.roundTo(short2, 2) >= 0.01 ? 'thiếu ' + fmt2(short2) + ' điểm so với mục tiêu ' + fmt2(T) + '.' : 'chưa chạm mục tiêu ' + fmt2(T) + '.'),
          meter: { kind: 'band', min: a.remainingMinAchievable, max: maxAfter, tick: T, tone: 'low' }
        };
      } else if (a.remainingRequired <= core.EPS) {
        var minAfter = a.remainingMinAchievable;
        view = {
          big: fmt2(minAfter), caption: 'GPA thấp nhất có thể đạt', tone: 'ok',
          note: 'Với ' + t + ' tín chỉ đã dự kiến, kể cả 0 điểm ở ' + u + ' tín chỉ còn lại bạn vẫn đạt mục tiêu ' + fmt2(T) + '.',
          meter: { kind: 'band', min: minAfter, max: a.remainingMaxAchievable, tick: T, tone: 'ok' }
        };
      } else {
        var R2 = a.remainingRequired;
        var g2 = core.describeRequired(R2);
        view = {
          big: fmt2(R2), caption: 'điểm trung bình cần ở ' + u + ' tín chỉ còn lại', tone: 'info',
          note: 'Với ' + t + ' tín chỉ đã dự kiến, phần còn lại cần đạt ' +
            (g2 ? 'từ mức ' + g2.id + ' (' + fmt1(g2.gpa) + ') trở lên.' : 'trung bình ' + fmt2(R2) + '.'),
          meter: { kind: 'band', min: a.remainingMinAchievable, max: a.remainingMaxAchievable, tick: T, tone: 'mid' }
        };
      }
    }

    var result = el('div', 'whatif__result');
    result.dataset.tone = view.tone;
    result.appendChild(el('p', 'whatif__big', view.big));
    result.appendChild(el('p', 'whatif__caption', view.caption));
    body.appendChild(result);
    body.appendChild(buildMeter(view.meter));
    body.appendChild(el('p', 'whatif__note', view.note));
    lastWhatIfNote = view.note;
  }

  /* ---------- Danh sách & tổng kết ---------- */

  function renderSummaries(a) {
    ui.courseEmpty.hidden = state.courses.length > 0;
    ui.courseList.hidden = state.courses.length === 0;
    ui.planEmpty.hidden = state.planned.length > 0;
    ui.planList.hidden = state.planned.length === 0;

    ui.courseSummary.textContent = state.courses.length
      ? state.courses.length + ' học phần, ' + a.currentCredits + ' tín chỉ.'
      : '';
    if (state.planned.length) {
      var s = state.planned.length + ' môn, ' + a.plannedCredits + ' tín chỉ';
      s += a.tentativeCredits > 0 ? ', ' + a.tentativeCredits + ' tín chỉ đã có điểm dự kiến.' : '.';
      ui.planSummary.textContent = s;
    } else {
      ui.planSummary.textContent = '';
    }
  }

  function renderPresetStates() {
    presetButtons.forEach(function (b) {
      var active = Math.abs(parseFloat(b.dataset.target) - state.target) < 1e-9;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function updateResults() {
    var a = core.analyze({ courses: state.courses, planned: state.planned, target: state.target });
    lastAnalysis = a;
    renderGauge(a);
    renderAnswer(a);
    renderWhatIf(a);
    renderPresetStates();
    renderSummaries(a);
    renderSemesterChart();
    renderStudyReport();
  }

  function renderSampleBanner() {
    ui.sampleBanner.hidden = !state.isSample;
  }

  function refreshDerivedGrade(course) {
    var summary = core.componentSummary(course);
    var derivedGrade = summary.finalScore !== null ? core.letterFromScore10(summary.finalScore) : null;
    if (derivedGrade) {
      course.grade = derivedGrade;
      course.derived = true;
    } else if (course.derived) {
      course.grade = null;
      course.derived = false;
    }
    return course;
  }

  function examCountdownText(course) {
    if (!course.examDate) return '';
    var days = core.daysUntil(course.examDate, core.todayString());
    if (days === null) return '';
    if (days > 0) return 'Còn ' + days + ' ngày tới ngày thi';
    if (days === 0) return 'Thi hôm nay';
    return 'Ngày thi đã qua ' + Math.abs(days) + ' ngày';
  }

  function buildComponentEditor(course) {
    var wrap = el('div', 'comp-editor');
    var comps = core.cleanComponents(course.components);
    if (comps.length) {
      var ul = el('ul', 'comp-list');
      comps.forEach(function (comp, idx) {
        var li = el('li', 'comp-item');
        var text = comp.name + ' · ' + comp.weight + '% · ' +
          (comp.score === null ? 'chưa có điểm' : fmt1(comp.score)) + (comp.isExam ? ' · bài thi' : '');
        li.appendChild(el('span', '', text));
        var del = el('button', 'icon-btn icon-btn--mini', '×');
        del.type = 'button';
        del.dataset.action = 'comp-del';
        del.dataset.id = course.id;
        del.dataset.index = String(idx);
        del.setAttribute('aria-label', 'Xóa thành phần ' + comp.name + ' của môn ' + course.name);
        li.appendChild(del);
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
    }
    var form = el('form', 'comp-form');
    form.dataset.kind = 'components';
    form.dataset.id = course.id;
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.name = 'compName';
    nameInput.maxLength = 40;
    nameInput.placeholder = 'Tên thành phần';
    nameInput.setAttribute('aria-label', 'Tên thành phần cho môn ' + course.name);
    form.appendChild(nameInput);
    var weightInput = document.createElement('input');
    weightInput.type = 'number';
    weightInput.name = 'compWeight';
    weightInput.min = '1';
    weightInput.max = '100';
    weightInput.step = '1';
    weightInput.placeholder = '%';
    weightInput.setAttribute('aria-label', 'Trọng số phần trăm');
    form.appendChild(weightInput);
    var scoreInput = document.createElement('input');
    scoreInput.type = 'text';
    scoreInput.name = 'compScore';
    scoreInput.inputMode = 'decimal';
    scoreInput.placeholder = 'Điểm 0–10';
    scoreInput.setAttribute('aria-label', 'Điểm thành phần, để trống nếu chưa có');
    form.appendChild(scoreInput);
    var examLabel = el('label', 'comp-exam');
    var examInput = document.createElement('input');
    examInput.type = 'checkbox';
    examInput.name = 'compExam';
    examLabel.appendChild(examInput);
    examLabel.appendChild(document.createTextNode(' Bài thi'));
    form.appendChild(examLabel);
    var submit = el('button', 'btn btn--small', 'Thêm thành phần');
    submit.type = 'submit';
    form.appendChild(submit);
    wrap.appendChild(form);
    return wrap;
  }

  function buildRequiredRow(course) {
    var wrap = el('div', 'required-row');
    var label = el('label', '', 'Điểm tối thiểu cần đạt (thang 10): ');
    var input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.max = '10';
    input.step = '0.1';
    input.value = '8';
    input.className = 'required-target';
    input.setAttribute('aria-label', 'Điểm mục tiêu thang 10 cho môn ' + course.name);
    label.appendChild(input);
    wrap.appendChild(label);
    var btn = el('button', 'btn btn--small', 'Tính điểm thi cần đạt');
    btn.type = 'button';
    btn.dataset.action = 'required-score';
    btn.dataset.id = course.id;
    wrap.appendChild(btn);
    var result = el('p', 'required-result');
    result.setAttribute('aria-live', 'polite');
    wrap.appendChild(result);
    return wrap;
  }

  function buildReviewForm(course) {
    var form = el('form', 'review-form');
    form.dataset.kind = 'review';
    form.dataset.id = course.id;
    var area = document.createElement('textarea');
    area.name = 'chapters';
    area.rows = 2;
    area.placeholder = 'Mỗi dòng một chương cần ôn trước thi…';
    area.setAttribute('aria-label', 'Các chương cần ôn của môn ' + course.name);
    form.appendChild(area);
    var submit = el('button', 'btn btn--small', 'Lên lịch ôn trước ngày thi');
    submit.type = 'submit';
    form.appendChild(submit);
    return form;
  }

  function buildCourseRow(c) {
    var g = core.gradeInfo(c.grade);
    var li = el('li', 'item');
    li.id = 'course-' + c.id;
    var main = el('div', 'item__main');
    main.appendChild(el('span', 'item__name', c.name || 'Học phần chưa đặt tên'));
    var meta = c.credits + ' tín chỉ';
    if (c.semester) meta += ' · ' + c.semester;
    if (c.derived) meta += ' · điểm từ thành phần';
    var countdown = examCountdownText(c);
    if (countdown) meta += ' · ' + countdown;
    main.appendChild(el('span', 'item__meta', meta));
    li.appendChild(main);

    var badge = el('span', 'grade-badge grade-badge--' + gradeTone(c.grade));
    badge.title = g ? g.title : 'Chưa có điểm chữ';
    badge.appendChild(el('span', 'grade-badge__id', c.grade || '—'));
    badge.appendChild(el('span', 'grade-badge__num', g ? fmt1(g.gpa) : ''));
    li.appendChild(badge);

    var btn = el('button', 'icon-btn');
    btn.type = 'button';
    btn.dataset.action = 'remove-course';
    btn.dataset.id = c.id;
    btn.setAttribute('aria-label', 'Xóa môn ' + (c.name || 'chưa đặt tên'));
    btn.innerHTML = TRASH_SVG;
    li.appendChild(btn);

    li.appendChild(buildComponentEditor(c));
    var summary = core.componentSummary(c);
    if (summary.components.length && summary.remainingWeight > 0) {
      li.appendChild(buildRequiredRow(c));
    }
    if (c.examDate) {
      li.appendChild(buildReviewForm(c));
    }
    return li;
  }

  function renderCourses() {
    var list = ui.courseList;
    list.textContent = '';
    var groups = {};
    var order = [];
    state.courses.forEach(function (c) {
      var key = c.semester || '';
      if (!groups[key]) {
        groups[key] = [];
        order.push(key);
      }
      groups[key].push(c);
    });
    order.sort(function (a, b) {
      if (a === '') return 1;
      if (b === '') return -1;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    order.forEach(function (key) {
      list.appendChild(el('li', 'semester-head', key ? 'Học kỳ ' + key : 'Chưa vào học kỳ'));
      groups[key].forEach(function (c) { list.appendChild(buildCourseRow(c)); });
    });
  }

  function renderPlanned() {
    var list = ui.planList;
    list.textContent = '';
    state.planned.forEach(function (p) {
      var li = el('li', 'item item--plan');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__name', p.name || 'Môn chưa đặt tên'));
      main.appendChild(el('span', 'item__meta', p.credits + ' tín chỉ'));
      li.appendChild(main);

      var wrap = el('div', 'plan-grade');
      var select = el('select', 'grade-select');
      select.dataset.action = 'set-tentative';
      select.dataset.id = p.id;
      select.setAttribute('aria-label', 'Điểm dự kiến môn ' + (p.name || 'chưa đặt tên'));
      fillGradeOptions(select, 'Chưa dự kiến');
      select.value = p.grade || '';
      wrap.appendChild(select);
      li.appendChild(wrap);

      var btn = el('button', 'icon-btn');
      btn.type = 'button';
      btn.dataset.action = 'remove-plan';
      btn.dataset.id = p.id;
      btn.setAttribute('aria-label', 'Xóa môn ' + (p.name || 'chưa đặt tên') + ' khỏi kế hoạch');
      btn.innerHTML = TRASH_SVG;
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  /* ---------- Biểu mẫu ---------- */

  function clearFormErrors(form, errorEl, fields) {
    errorEl.textContent = '';
    fields.forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }

  function showFormErrors(form, errorEl, errors, fields, order) {
    var msgs = [];
    var first = null;
    order.forEach(function (key) {
      if (errors[key]) {
        msgs.push(errors[key]);
        var field = fields[key];
        if (field) {
          field.setAttribute('aria-invalid', 'true');
          if (!first) first = field;
        }
      }
    });
    errorEl.textContent = msgs.join(' ');
    if (first) first.focus();
  }

  function courseFields() {
    return {
      name: ui.courseName,
      credits: ui.courseCredits,
      grade: ui.courseGrade,
      semester: ui.courseSemester,
      examDate: ui.courseExamDate,
      components: ui.courseComponents
    };
  }

  function parseComponentLines(text) {
    return String(text || '').split(/\n/).map(function (line) { return line.trim(); })
      .filter(function (line) { return line !== ''; })
      .map(function (line) {
        var parts = line.split('|').map(function (p) { return p.trim(); });
        return {
          name: parts[0] || '',
          weight: parts[1] || '',
          score: parts[2] || '',
          isExam: parts.slice(3).some(function (p) { return /thi/i.test(p); })
        };
      });
  }

  function planFields() {
    return { name: ui.planName, credits: ui.planCredits, semester: ui.planSemester };
  }

  function handleAddCourse(e) {
    e.preventDefault();
    var fields = courseFields();
    var fieldList = [fields.name, fields.credits, fields.grade, fields.semester, fields.examDate, fields.components];
    clearFormErrors(ui.courseForm, ui.courseError, fieldList);
    var res = core.validateCourse({
      name: ui.courseName.value,
      credits: ui.courseCredits.value,
      grade: ui.courseGrade.value || undefined,
      semester: ui.courseSemester.value,
      examDate: ui.courseExamDate.value || null,
      components: parseComponentLines(ui.courseComponents.value)
    });
    if (!res.ok) {
      showFormErrors(ui.courseForm, ui.courseError, res.errors, fields,
        ['name', 'credits', 'grade', 'semester', 'examDate', 'components']);
      return;
    }
    if (state.courses.length >= core.MAX_ITEMS) {
      ui.courseError.textContent = core.MESSAGES.listFull;
      return;
    }
    var name = res.value.name || nextDefaultName(state.courses, 'Học phần');
    var course = {
      id: makeId(),
      name: name,
      credits: res.value.credits,
      grade: res.value.grade,
      semester: res.value.semester,
      examDate: res.value.examDate,
      components: res.value.components,
      derived: core.componentSummary({ components: res.value.components }).finalScore !== null
    };
    state.courses.push(course);
    state.isSample = false;
    saveState();
    renderSampleBanner();
    renderCourses();
    updateResults();
    ui.courseForm.reset();
    clearFormErrors(ui.courseForm, ui.courseError, fieldList);
    announce('Đã thêm ' + name + ', ' + res.value.credits + ' tín chỉ' +
      (course.grade ? ', điểm ' + course.grade : ', chưa chốt điểm chữ') + '.');
    ui.courseName.focus();
  }

  function handleAddPlan(e) {
    e.preventDefault();
    var fields = planFields();
    var fieldList = [fields.name, fields.credits, fields.semester];
    clearFormErrors(ui.planForm, ui.planError, fieldList);
    var res = core.validatePlanned({
      name: ui.planName.value,
      credits: ui.planCredits.value,
      semester: ui.planSemester.value
    });
    if (!res.ok) {
      showFormErrors(ui.planForm, ui.planError, res.errors, fields, ['name', 'credits', 'semester']);
      return;
    }
    if (state.planned.length >= core.MAX_ITEMS) {
      ui.planError.textContent = core.MESSAGES.listFull;
      return;
    }
    var name = res.value.name || nextDefaultName(state.planned, 'Môn');
    state.planned.push({
      id: makeId(), name: name, credits: res.value.credits, grade: null, semester: res.value.semester
    });
    state.isSample = false;
    saveState();
    renderSampleBanner();
    renderPlanned();
    updateResults();
    ui.planForm.reset();
    clearFormErrors(ui.planForm, ui.planError, fieldList);
    announce('Đã thêm ' + name + ', ' + res.value.credits + ' tín chỉ vào kế hoạch.');
    ui.planName.focus();
  }

  function focusAfterDelete(listEl, action, index, fallback) {
    var remaining = listEl.querySelectorAll('button[data-action="' + action + '"]');
    if (remaining.length) {
      remaining[Math.min(index, remaining.length - 1)].focus();
    } else {
      fallback.focus();
    }
  }

  function markEdited() {
    state.isSample = false;
    saveState();
    renderSampleBanner();
  }

  function handleCourseListClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn || !ui.courseList.contains(btn)) return;
    var action = btn.dataset.action;
    var item = findById(state.courses, btn.dataset.id);
    if (!item) return;

    if (action === 'comp-del') {
      var index = Number(btn.dataset.index);
      var removed = (item.components || [])[index];
      item.components = (item.components || []).filter(function (_, i) { return i !== index; });
      refreshDerivedGrade(item);
      markEdited();
      renderCourses();
      updateResults();
      announce('Đã xóa thành phần ' + (removed ? removed.name : '') + ' khỏi môn ' + item.name + '.');
      return;
    }

    if (action === 'required-score') {
      var row = btn.closest('.required-row');
      var input = row ? row.querySelector('.required-target') : null;
      var result = row ? row.querySelector('.required-result') : null;
      if (!input || !result) return;
      var req = core.requiredRemainingScore(item, input.value);
      if (!req) {
        result.textContent = 'Chưa tính được: hãy nhập mục tiêu từ 0 đến 10 và bảo đảm môn còn trọng số chưa có điểm.';
        return;
      }
      if (req.assured) {
        result.textContent = 'Đã chắc chắn đạt ' + fmt1(req.targetScore10) + '/10 dù phần còn lại bằng 0.';
      } else if (!req.feasible) {
        result.textContent = 'Bất khả thi: cần trung bình ' + fmt1(req.required) + '/10 ở ' +
          req.remainingWeight + '% trọng số còn lại để đạt ' + fmt1(req.targetScore10) + '/10.';
      } else {
        result.textContent = 'Cần trung bình ' + fmt1(req.required) + '/10 ở ' + req.remainingWeight +
          '% trọng số còn lại' + (req.singleUnscored ? ' (riêng bài “' + req.singleUnscored + '”)' : '') +
          ' để đạt ' + fmt1(req.targetScore10) + '/10.';
      }
      return;
    }

    if (action !== 'remove-course') return;
    var buttons = Array.prototype.slice.call(ui.courseList.querySelectorAll('button[data-action="remove-course"]'));
    var removeIndex = buttons.indexOf(btn);
    if (window.GocNhoSharedTrash) {
      window.GocNhoSharedTrash.push('gpa-la-ban', item.id, item.name, JSON.parse(JSON.stringify(item)));
    }
    state.courses = state.courses.filter(function (c) { return c.id !== item.id; });
    state.studyGoals = (state.studyGoals || []).filter(function (g) { return g.courseId !== item.id; });
    markEdited();
    renderCourses();
    updateResults();
    announce('Đã xóa môn ' + (item.name || 'chưa đặt tên') + '.');
    focusAfterDelete(ui.courseList, 'remove-course', removeIndex, ui.courseName);
  }

  function appendReviewTasks(plan, course) {
    var nhipCore = window.NhipHocCore;
    if (!nhipCore) return { ok: false, error: 'Thiếu công cụ Nhịp Học để lên lịch ôn.' };
    var raw = null;
    try { raw = window.localStorage.getItem('nhip-hoc/v1'); } catch (e) {
      return { ok: false, error: 'Không đọc được dữ liệu Nhịp Học nên chưa lên lịch được.' };
    }
    var existing = null;
    var isSample = false;
    if (raw) {
      var parsed = null;
      try { parsed = JSON.parse(raw); } catch (e) {
        return { ok: false, error: 'Dữ liệu Nhịp Học đang hỏng, không ghi đè. Hãy mở Nhịp Học kiểm tra trước.' };
      }
      existing = nhipCore.normalizeState(parsed);
      if (!existing) {
        return { ok: false, error: 'Dữ liệu Nhịp Học không hợp lệ, không ghi đè.' };
      }
      isSample = parsed.isSample === true;
    } else {
      existing = nhipCore.normalizeState({ tasks: [], sessions: [], projects: [], settings: {} });
    }
    var today = core.todayString();
    plan.forEach(function (p) {
      existing.tasks.push({
        id: makeId(),
        text: p.text,
        estimate: p.estimate,
        done: false,
        focusedCount: 0,
        createdDay: today,
        subjectId: course.id,
        subjectName: p.subjectName
      });
    });
    try {
      window.localStorage.setItem('nhip-hoc/v1', JSON.stringify({
        version: 1,
        tasks: existing.tasks,
        projects: existing.projects || [],
        sessions: existing.sessions,
        settings: existing.settings,
        isSample: isSample
      }));
    } catch (e) {
      return { ok: false, error: 'Không lưu được vào Nhịp Học (trình duyệt chặn lưu trữ).' };
    }
    return { ok: true, count: plan.length };
  }

  function handleCourseListSubmit(e) {
    var form = e.target && e.target.closest ? e.target.closest('form[data-kind]') : null;
    if (!form || !ui.courseList.contains(form)) return;
    e.preventDefault();
    var course = findById(state.courses, form.dataset.id);
    if (!course) return;
    ui.courseError.textContent = '';

    if (form.dataset.kind === 'components') {
      var candidate = (course.components || []).concat([{
        name: form.elements.compName.value,
        weight: form.elements.compWeight.value,
        score: form.elements.compScore.value === '' ? null : form.elements.compScore.value,
        isExam: form.elements.compExam.checked
      }]);
      var res = core.validateComponents(candidate);
      if (!res.ok) {
        ui.courseError.textContent = res.error;
        form.elements.compName.focus();
        return;
      }
      course.components = res.value;
      refreshDerivedGrade(course);
      markEdited();
      renderCourses();
      updateResults();
      announce('Đã thêm thành phần cho môn ' + course.name + '.');
      var again = ui.courseList.querySelector('form[data-kind="components"][data-id="' + course.id + '"] input[name="compName"]');
      if (again) again.focus();
      return;
    }

    if (form.dataset.kind === 'review') {
      var chapters = String(form.elements.chapters.value || '').split(/\n/);
      var plan = core.planReviewSessions({
        subject: course.name,
        chapters: chapters,
        today: core.todayString(),
        examDate: course.examDate,
        estimate: 2
      });
      if (!plan.length) {
        ui.courseError.textContent = 'Chưa lên được lịch ôn: cần ngày thi ở tương lai và ít nhất một chương.';
        form.elements.chapters.focus();
        return;
      }
      var appended = appendReviewTasks(plan, course);
      if (!appended.ok) {
        ui.courseError.textContent = appended.error;
        return;
      }
      announce('Đã tạo ' + appended.count + ' việc ôn cho môn ' + course.name + ' trong Nhịp Học trước ngày thi ' +
        course.examDate + '.');
      form.elements.chapters.value = '';
      ui.courseError.textContent = '';
    }
  }

  function handlePlanListClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action="remove-plan"]') : null;
    if (!btn || !ui.planList.contains(btn)) return;
    var buttons = Array.prototype.slice.call(ui.planList.querySelectorAll('button[data-action="remove-plan"]'));
    var index = buttons.indexOf(btn);
    var item = findById(state.planned, btn.dataset.id);
    if (!item) return;
    state.planned = state.planned.filter(function (p) { return p.id !== item.id; });
    state.isSample = false;
    saveState();
    renderSampleBanner();
    renderPlanned();
    updateResults();
    announce('Đã xóa ' + (item.name || 'chưa đặt tên') + ' khỏi kế hoạch.');
    focusAfterDelete(ui.planList, 'remove-plan', index, ui.planName);
  }

  function handlePlanListChange(e) {
    var sel = e.target && e.target.closest ? e.target.closest('select[data-action="set-tentative"]') : null;
    if (!sel || !ui.planList.contains(sel)) return;
    var item = findById(state.planned, sel.dataset.id);
    if (!item) return;
    item.grade = sel.value || null;
    state.isSample = false;
    saveState();
    renderSampleBanner();
    updateResults();
    announce(item.grade
      ? 'Điểm dự kiến môn ' + (item.name || 'chưa đặt tên') + ': ' + item.grade + '.'
      : 'Đã bỏ điểm dự kiến môn ' + (item.name || 'chưa đặt tên') + '.');
  }

  /* ---------- Mục tiêu ---------- */

  function clearTargetError() {
    ui.targetError.textContent = '';
    ui.targetInput.removeAttribute('aria-invalid');
  }

  function showTargetError(message) {
    ui.targetError.textContent = message;
    ui.targetInput.setAttribute('aria-invalid', 'true');
  }

  function syncTargetInput() {
    ui.targetInput.value = fmtTargetInput(state.target);
    clearTargetError();
  }

  function applyTarget(value, forceSync) {
    var res = core.validateTarget(value);
    if (!res.ok) { showTargetError(res.error); return false; }
    clearTargetError();
    if (res.value !== state.target) {
      state.target = res.value;
      state.isSample = false;
      saveState();
      renderSampleBanner();
      updateResults();
    }
    if (forceSync) syncTargetInput();
    return true;
  }

  function handleTargetInput() {
    var raw = ui.targetInput.value.trim();
    if (raw === '') {
      // Xóa trống cũng là trạng thái lỗi: báo ngay, không chờ tới blur
      // và không âm thầm hoàn về mục tiêu cũ.
      showTargetError(core.MESSAGES.targetInvalid);
      return;
    }
    applyTarget(raw, false);
  }

  function handleTargetKeydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      var ok = applyTarget(ui.targetInput.value, false);
      if (ok) ui.targetInput.blur();
    } else if (e.key === 'Escape') {
      syncTargetInput();
      ui.targetInput.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      var step = e.key === 'ArrowUp' ? 0.05 : -0.05;
      var next = core.roundTo(clamp(state.target + step, 0.05, 4), 2);
      applyTarget(next, true);
    }
  }

  /* ---------- Xóa & làm lại ---------- */

  function resetToEmpty(message) {
    state = emptyState();
    saveState();
    renderAll();
    ui.courseName.focus();
    announce(message);
  }

  function openResetDialog() {
    if (ui.confirmDialog && typeof ui.confirmDialog.showModal === 'function') {
      if (!ui.confirmDialog.open) ui.confirmDialog.showModal();
    } else if (window.confirm('Xóa toàn bộ học phần, kế hoạch và mục tiêu đã nhập?')) {
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu lại.');
    }
  }

  /* ---------- Xuất kế hoạch ---------- */

  function statusPlainText(a) {
    if (a.status === 'empty') return 'Chưa có dữ liệu.';
    if (a.status === 'no-plan') return 'Chưa có môn sắp học để tính mức điểm cần đạt. GPA hiện tại ' + fmt2(a.currentGpa) + '.';
    if (a.status === 'feasible') {
      return 'Khả thi: cần trung bình ' + fmt2(a.requiredAll) + ' ở ' + a.plannedCredits + ' tín chỉ còn lại' +
        (a.requiredGrade ? ' (tương đương ' + a.requiredGrade.id + ' trở lên).' : '.');
    }
    if (a.status === 'achieved') {
      if (a.requiredAll <= 0 || !a.requiredGrade) return 'Đã đạt mục tiêu: GPA hiện tại ' + fmt2(a.currentGpa) + '.';
      return 'Đã đạt mục tiêu: GPA hiện tại ' + fmt2(a.currentGpa) + '. Để giữ mục tiêu, cần trung bình từ ' + fmt2(a.requiredAll) + ' ở ' + a.plannedCredits + ' tín chỉ còn lại.';
    }
    var s = 'Chưa khả thi: với ' + a.plannedCredits + ' tín chỉ còn lại, GPA cao nhất đạt ' + fmt2(a.maxAchievable) + '.';
    if (a.minTotalRemainingCredits !== null) s += ' Cần tổng cộng ít nhất ' + a.minTotalRemainingCredits + ' tín chỉ còn lại (toàn điểm A) để chạm mục tiêu.';
    else s += ' Không thể đạt 4,00 tuyệt đối khi đã có môn dưới A.';
    return s;
  }

  function buildExportText() {
    var a = lastAnalysis || core.analyze({ courses: state.courses, planned: state.planned, target: state.target });
    var lines = [];
    lines.push('GPA LA BÀN — KẾ HOẠCH HỌC TẬP');
    lines.push('Xuất lúc: ' + formatNow());
    lines.push('');
    lines.push('MỤC TIÊU');
    lines.push('- GPA mục tiêu: ' + fmt2(a.target) + ' (' + targetKicker(a.target) + ')');
    lines.push('- GPA hiện tại: ' + (a.hasCurrent ? fmt2(a.currentGpa) + ' từ ' + a.currentCredits + ' tín chỉ' : 'chưa có tín chỉ'));
    lines.push('- Tín chỉ sắp học: ' + a.plannedCredits);
    lines.push('');
    lines.push('KẾT QUẢ');
    lines.push('- ' + statusPlainText(a));
    if (ui.resultSub.textContent) lines.push('- ' + ui.resultSub.textContent);
    if (lastWhatIfNote) lines.push('- Thử điểm dự kiến: ' + lastWhatIfNote);
    lines.push('');
    lines.push('HỌC BẠ HIỆN TẠI (' + a.currentCredits + ' tín chỉ)');
    if (!state.courses.length) lines.push('- (trống)');
    state.courses.forEach(function (c) {
      lines.push('- ' + (c.name || 'Học phần chưa đặt tên') + ': ' + c.credits + ' TC, điểm ' + c.grade + ' (' + fmt1(core.gradeToGpa(c.grade)) + ')');
    });
    lines.push('');
    lines.push('KẾ HOẠCH SẮP TỚI (' + a.plannedCredits + ' tín chỉ)');
    if (!state.planned.length) lines.push('- (trống)');
    state.planned.forEach(function (p) {
      lines.push('- ' + (p.name || 'Môn chưa đặt tên') + ': ' + p.credits + ' TC, ' +
        (p.grade ? 'điểm dự kiến ' + p.grade + ' (' + fmt1(core.gradeToGpa(p.grade)) + ')' : 'chưa dự kiến điểm'));
    });
    lines.push('');
    lines.push('Ghi chú: kết quả làm tròn 2 chữ số; thang điểm mang tính tham khảo, hãy đối chiếu quy chế của trường.');
    return lines.join('\r\n');
  }

  function handleExport() {
    try {
      var text = buildExportText();
      var blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'ke-hoach-gpa.txt';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      announce('Đã tạo tệp ke-hoach-gpa.txt trong thư mục Tải về.');
    } catch (e) {
      announce('Trình duyệt không cho tạo tệp tải về.');
    }
  }

  /* ---------- Gắn sự kiện & khởi động ---------- */

  function wireEvents() {
    ui.courseForm.addEventListener('submit', handleAddCourse);
    ui.planForm.addEventListener('submit', handleAddPlan);
    ui.courseForm.addEventListener('input', function () {
      if (ui.courseError.textContent) clearFormErrors(ui.courseForm, ui.courseError, [ui.courseName, ui.courseCredits, ui.courseGrade]);
    });
    ui.planForm.addEventListener('input', function () {
      if (ui.planError.textContent) clearFormErrors(ui.planForm, ui.planError, [ui.planName, ui.planCredits]);
    });
    ui.courseList.addEventListener('click', handleCourseListClick);
    ui.planList.addEventListener('click', handlePlanListClick);
    ui.planList.addEventListener('change', handlePlanListChange);

    ui.targetInput.addEventListener('input', handleTargetInput);
    ui.targetInput.addEventListener('keydown', handleTargetKeydown);
    ui.targetInput.addEventListener('blur', function () {
      var res = core.validateTarget(ui.targetInput.value);
      if (res.ok) {
        syncTargetInput();
      } else {
        // Không hoàn giá trị âm thầm: giữ nguyên nội dung đã gõ kèm lỗi
        // để người dùng biết phải sửa gì; kết quả vẫn theo mục tiêu cũ.
        showTargetError(res.error);
        announce('GPA mục tiêu chưa hợp lệ: ' + res.error + ' Mục tiêu đang áp dụng vẫn là ' + fmt2(state.target) + '.');
      }
    });
    ui.targetPresets.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-target]') : null;
      if (!btn) return;
      applyTarget(btn.dataset.target, true);
    });

    ui.whatifQuick.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button[data-whatif]') : null;
      if (!btn || btn.disabled) return;
      var val = btn.dataset.whatif || null;
      if (state.planned.length === 0) return;
      state.planned.forEach(function (p) { p.grade = val; });
      state.isSample = false;
      saveState();
      renderSampleBanner();
      renderPlanned();
      updateResults();
      announce(val ? 'Đã đặt điểm dự kiến toàn bộ là ' + val + '.' : 'Đã bỏ toàn bộ điểm dự kiến.');
    });

    ui.btnClearSample.addEventListener('click', function () {
      resetToEmpty('Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu nhập của mình.');
    });

    ui.btnReset.addEventListener('click', openResetDialog);
    ui.confirmCancel.addEventListener('click', function () { ui.confirmDialog.close(); });
    ui.confirmOk.addEventListener('click', function () {
      ui.confirmDialog.close();
      resetToEmpty('Đã xóa toàn bộ dữ liệu. Bạn có thể bắt đầu lại.');
    });
    ui.confirmDialog.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var focusables = [ui.confirmCancel, ui.confirmOk].filter(function (b) { return b && !b.disabled; });
      if (!focusables.length) return;
      var index = focusables.indexOf(document.activeElement);
      e.preventDefault();
      if (e.shiftKey) {
        focusables[index <= 0 ? focusables.length - 1 : index - 1].focus();
      } else {
        focusables[index === focusables.length - 1 || index === -1 ? 0 : index + 1].focus();
      }
    });
    ui.confirmDialog.addEventListener('click', function (e) {
      if (e.target !== ui.confirmDialog) return;
      var r = ui.confirmDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        ui.confirmDialog.close();
      }
    });

    ui.btnExport.addEventListener('click', handleExport);
  }

  function cacheUI() {
    ui = {
      statusChip: byId('status-chip'),
      targetInput: byId('target-input'),
      targetPresets: byId('target-presets'),
      targetError: byId('target-error'),
      gaugeSvg: byId('gauge-svg'),
      legendProjected: byId('legend-projected'),
      resultKicker: byId('result-kicker'),
      resultHeadline: byId('result-headline'),
      resultSub: byId('result-sub'),
      statCurrent: byId('stat-current'),
      statCredits: byId('stat-credits'),
      statPlanned: byId('stat-planned'),
      statMax: byId('stat-max'),
      whatifQuick: byId('whatif-quick'),
      whatifBody: byId('whatif-body'),
      scaleBody: byId('scale-body'),
      sampleBanner: byId('sample-banner'),
      btnClearSample: byId('btn-clear-sample'),
      courseForm: byId('course-form'),
      courseName: byId('course-name'),
      courseCredits: byId('course-credits'),
      courseGrade: byId('course-grade'),
      courseSemester: byId('course-semester'),
      courseExamDate: byId('course-examdate'),
      courseComponents: byId('course-components'),
      courseError: byId('course-error'),
      courseList: byId('course-list'),
      courseEmpty: byId('course-empty'),
      courseSummary: byId('course-summary'),
      planForm: byId('plan-form'),
      planName: byId('plan-name'),
      planCredits: byId('plan-credits'),
      planSemester: byId('plan-semester'),
      planError: byId('plan-error'),
      studyReportList: byId('study-report-list'),
      studyReportEmpty: byId('study-report-empty'),
      studyReportTotal: byId('study-report-total'),
      semesterChart: byId('semester-chart'),
      semesterChartEmpty: byId('semester-chart-empty'),
      semesterChartNote: byId('semester-chart-note'),
      scenarioForm: byId('scenario-form'),
      scenarioName: byId('scenario-name'),
      scenarioError: byId('scenario-error'),
      scenarioList: byId('scenario-list'),
      scenarioEmpty: byId('scenario-empty'),
      planList: byId('plan-list'),
      planEmpty: byId('plan-empty'),
      planSummary: byId('plan-summary'),
      btnExport: byId('btn-export'),
      btnReset: byId('btn-reset'),
      storageWarning: byId('storage-warning'),
      confirmDialog: byId('confirm-dialog'),
      confirmCancel: byId('confirm-cancel'),
      confirmOk: byId('confirm-ok'),
      srStatus: byId('sr-status')
    };
  }

  /* ---------- Mục tiêu/phút học theo môn & báo cáo dự kiến-thực tế ---------- */

  function readNhipState() {
    var nhipCore = window.NhipHocCore;
    if (!nhipCore) return null;
    var raw = null;
    try { raw = window.localStorage.getItem('nhip-hoc/v1'); } catch (e) { return null; }
    if (!raw) return { tasks: [], sessions: [], settings: { focusMin: 25 } };
    try { return nhipCore.normalizeState(JSON.parse(raw)); } catch (e) { return null; }
  }

  function renderStudyReport() {
    var list = ui.studyReportList;
    if (!list) return;
    list.textContent = '';
    var nhipState = readNhipState();
    var rows = core.subjectStudyReport(
      state.courses,
      nhipState ? nhipState.tasks : [],
      nhipState ? nhipState.sessions : [],
      state.studyGoals || [],
      nhipState && nhipState.settings ? nhipState.settings.focusMin : 25
    );
    var totalPlanned = 0;
    var totalActual = 0;
    rows.forEach(function (row) {
      totalPlanned += row.plannedMinutes;
      totalActual += row.actualMinutes;
      var li = el('li', 'item study-row');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__name', row.name || 'Học phần chưa đặt tên'));
      var meta = '';
      if (row.semester) meta += row.semester + ' · ';
      if (nhipState) {
        meta += 'Thực học ' + row.actualMinutes + ' phút · Kế hoạch ~' + row.plannedMinutes + ' phút · Chênh lệch ' +
          (row.diffMinutes > 0 ? '+' : '') + row.diffMinutes +
          (row.plannedPct === null ? ' (chưa có kế hoạch)' : ' (' + row.plannedPct + '% kế hoạch)');
      } else {
        meta += 'Chưa đọc được dữ liệu Nhịp Học.';
      }
      main.appendChild(el('span', 'item__meta', meta));
      if (row.goalMinutes !== null && row.goalMinutes > 0) {
        main.appendChild(el('span', 'item__meta',
          'Mục tiêu ' + row.goalMinutes + ' phút/tuần · Đạt ' + (row.goalPct === null ? 0 : row.goalPct) + '%'));
        var bar = el('div', 'goal-bar');
        bar.setAttribute('aria-hidden', 'true');
        var fill = el('div', 'goal-bar__fill');
        fill.style.width = Math.min(100, row.goalPct || 0) + '%';
        bar.appendChild(fill);
        main.appendChild(bar);
      }
      li.appendChild(main);
      var goalWrap = el('div', 'goal-row');
      var goalLabel = el('label', '', 'Mục tiêu phút/tuần: ');
      var goalInput = document.createElement('input');
      goalInput.type = 'number';
      goalInput.min = '0';
      goalInput.max = '100000';
      goalInput.step = '10';
      goalInput.className = 'goal-minutes';
      goalInput.value = row.goalMinutes === null ? '' : String(row.goalMinutes);
      goalInput.placeholder = 'VD: 300';
      goalInput.setAttribute('aria-label', 'Mục tiêu phút học mỗi tuần cho môn ' + row.name);
      goalLabel.appendChild(goalInput);
      goalWrap.appendChild(goalLabel);
      var saveBtn = el('button', 'btn btn--small', 'Lưu mục tiêu');
      saveBtn.type = 'button';
      saveBtn.dataset.action = 'save-goal';
      saveBtn.dataset.id = row.courseId;
      goalWrap.appendChild(saveBtn);
      li.appendChild(goalWrap);
      list.appendChild(li);
    });
    if (ui.studyReportEmpty) ui.studyReportEmpty.hidden = rows.length > 0;
    if (ui.studyReportTotal) {
      ui.studyReportTotal.textContent = rows.length
        ? (nhipState
          ? 'Tổng: thực học ' + totalActual + ' phút / kế hoạch ~' + totalPlanned + ' phút.'
          : 'Chưa đọc được dữ liệu Nhịp Học nên chưa tính được phút thực học.')
        : '';
    }
  }

  /* ---------- Đồ thị GPA theo học kỳ ---------- */

  function renderSemesterChart() {
    var wrap = ui.semesterChart;
    if (!wrap) return;
    wrap.textContent = '';
    var all = core.semesterStats(state.courses);
    var stats = all.filter(function (s) { return s.semester !== ''; });
    var unassigned = all.filter(function (s) { return s.semester === ''; });
    if (ui.semesterChartEmpty) ui.semesterChartEmpty.hidden = stats.length > 0;
    if (ui.semesterChartNote) {
      ui.semesterChartNote.textContent = unassigned.length
        ? 'Chưa vẽ ' + unassigned[0].total + ' môn chưa gắn học kỳ, và các học kỳ chưa có điểm vào đường lũy kế.'
        : '';
    }
    if (!stats.length) return;

    var W = 560;
    var H = 220;
    var left = 44;
    var right = 16;
    var top = 18;
    var baseline = 176;
    var plotW = W - left - right;
    var plotH = baseline - top;
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      class: 'chart-svg',
      role: 'img',
      'aria-label': 'Đồ thị GPA theo học kỳ'
    });
    svg.appendChild(svgEl('desc', {}, 'Cột là GPA từng học kỳ, đường màu đỏ là GPA lũy kế trên thang 4.'));
    [0, 1, 2, 3, 4].forEach(function (v) {
      var y = baseline - (v / 4) * plotH;
      svg.appendChild(svgEl('line', { x1: left, x2: W - right, y1: y, y2: y, class: 'chart-grid' }));
      svg.appendChild(svgEl('text', { x: left - 6, y: y + 4, class: 'chart-label', 'text-anchor': 'end' }, fmt1(v)));
    });
    var step = plotW / stats.length;
    var points = [];
    stats.forEach(function (s, i) {
      var cx = left + step * (i + 0.5);
      if (s.gpa !== null) {
        var h = (s.gpa / 4) * plotH;
        svg.appendChild(svgEl('rect', {
          x: cx - step * 0.22, y: baseline - h, width: step * 0.44, height: h, class: 'chart-bar'
        }));
      }
      if (s.cumulativeGpa !== null) {
        var cy = baseline - (s.cumulativeGpa / 4) * plotH;
        points.push(cx + ',' + cy);
        svg.appendChild(svgEl('circle', { cx: cx, cy: cy, r: 4, class: 'chart-point' }));
        svg.appendChild(svgEl('text', { x: cx, y: cy - 8, class: 'chart-value', 'text-anchor': 'middle' }, fmt2(s.cumulativeGpa)));
      }
      svg.appendChild(svgEl('text', { x: cx, y: baseline + 20, class: 'chart-label', 'text-anchor': 'middle' }, s.semester));
    });
    if (points.length) {
      var line = svgEl('polyline', { points: points.join(' '), class: 'chart-line' });
      svg.insertBefore(line, svg.querySelector('.chart-point'));
    }
    wrap.appendChild(svg);
  }

  /* ---------- Kịch bản GPA đã lưu ---------- */

  function renderScenarios() {
    var list = ui.scenarioList;
    if (!list) return;
    list.textContent = '';
    var scenarios = state.scenarios || [];
    scenarios.forEach(function (sc) {
      var analysis = null;
      try {
        analysis = core.analyze({ courses: sc.courses, planned: sc.planned, target: sc.target });
      } catch (e) {
        analysis = null;
      }
      var li = el('li', 'item scenario-row');
      var main = el('div', 'item__main');
      main.appendChild(el('span', 'item__name', sc.name));
      var meta = 'Mục tiêu ' + fmt2(sc.target) + ' · GPA theo kịch bản ' +
        (analysis && analysis.hasCurrent ? fmt2(analysis.currentGpa) : 'chưa có') +
        ' · Kế hoạch ' + (analysis ? analysis.plannedCredits : 0) + ' tín chỉ';
      if (analysis && isFinite(analysis.requiredAll) && analysis.requiredAll > 0) {
        meta += analysis.requiredAll > 4
          ? ' · Cần trung bình ' + fmt2(analysis.requiredAll) + ' ở môn kế hoạch (khó đạt)'
          : ' · Cần trung bình ' + fmt2(analysis.requiredAll) + ' ở môn kế hoạch';
      }
      main.appendChild(el('span', 'item__meta', meta));
      li.appendChild(main);
      var applyBtn = el('button', 'btn btn--small', 'Áp dụng');
      applyBtn.type = 'button';
      applyBtn.dataset.action = 'scenario-apply';
      applyBtn.dataset.id = sc.id;
      applyBtn.setAttribute('aria-label', 'Áp dụng kịch bản: ' + sc.name);
      li.appendChild(applyBtn);
      var delBtn = el('button', 'btn btn--ghost btn--small', 'Xóa');
      delBtn.type = 'button';
      delBtn.dataset.action = 'scenario-delete';
      delBtn.dataset.id = sc.id;
      delBtn.setAttribute('aria-label', 'Xóa kịch bản: ' + sc.name);
      li.appendChild(delBtn);
      list.appendChild(li);
    });
    if (ui.scenarioEmpty) ui.scenarioEmpty.hidden = scenarios.length > 0;
  }

  function handleScenarioSubmit(e) {
    e.preventDefault();
    var scenario = core.makeScenario({
      name: ui.scenarioName.value,
      target: state.target,
      courses: state.courses,
      planned: state.planned
    }, makeId());
    if (!scenario) {
      ui.scenarioError.textContent = 'Chưa lưu được kịch bản: hãy nhập tên kịch bản.';
      ui.scenarioName.focus();
      return;
    }
    if ((state.scenarios || []).length >= core.MAX_SCENARIOS) {
      ui.scenarioError.textContent = 'Đã đủ 20 kịch bản, hãy xóa bớt một kịch bản.';
      return;
    }
    ui.scenarioError.textContent = '';
    state.scenarios.push(scenario);
    markEdited();
    renderScenarios();
    ui.scenarioName.value = '';
    announce('Đã lưu kịch bản: ' + scenario.name + '.');
    ui.scenarioName.focus();
  }

  function handleScenarioListClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
    if (!btn || !ui.scenarioList.contains(btn)) return;
    var scenario = null;
    (state.scenarios || []).forEach(function (s) { if (s.id === btn.dataset.id) scenario = s; });
    if (!scenario) return;
    if (btn.dataset.action === 'scenario-delete') {
      state.scenarios = state.scenarios.filter(function (s) { return s.id !== scenario.id; });
      markEdited();
      renderScenarios();
      announce('Đã xóa kịch bản: ' + scenario.name + '.');
      return;
    }
    if (btn.dataset.action === 'scenario-apply') {
      if (window.confirm && !window.confirm('Áp dụng kịch bản "' + scenario.name + '" sẽ thay học bạ và mục tiêu hiện tại. Kịch bản đã lưu vẫn được giữ. Tiếp tục?')) {
        return;
      }
      var copy = JSON.parse(JSON.stringify(scenario));
      state.courses = normalizeLoaded(copy.courses, true);
      state.planned = normalizeLoaded(copy.planned, true);
      state.target = copy.target;
      markEdited();
      renderAll();
      announce('Đã áp dụng kịch bản: ' + scenario.name + '.');
    }
  }

  function handleStudyListClick(e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[data-action="save-goal"]') : null;
    if (!btn || !ui.studyReportList.contains(btn)) return;
    var row = btn.closest('.study-row');
    var input = row ? row.querySelector('.goal-minutes') : null;
    if (!input) return;
    var raw = String(input.value || '').trim();
    var minutes = raw === '' ? 0 : Number(raw);
    if (!isFinite(minutes) || Math.floor(minutes) !== minutes || minutes < 0 || minutes > 100000) {
      announce('Mục tiêu phút học không hợp lệ. Hãy nhập số nguyên từ 0 đến 100000, hoặc để trống để bỏ mục tiêu.');
      input.focus();
      return;
    }
    var courseId = btn.dataset.id;
    state.studyGoals = (state.studyGoals || []).filter(function (g) { return g.courseId !== courseId; });
    if (minutes > 0) state.studyGoals.push({ courseId: courseId, minutes: minutes });
    markEdited();
    renderStudyReport();
    announce(minutes > 0 ? 'Đã lưu mục tiêu ' + minutes + ' phút mỗi tuần.' : 'Đã bỏ mục tiêu phút học.');
  }

  function wireExtraEvents() {
    if (ui.scenarioForm) ui.scenarioForm.addEventListener('submit', handleScenarioSubmit);
    if (ui.scenarioList) ui.scenarioList.addEventListener('click', handleScenarioListClick);
    if (ui.studyReportList) ui.studyReportList.addEventListener('click', handleStudyListClick);
    if (ui.courseList) ui.courseList.addEventListener('submit', handleCourseListSubmit);
  }

  function renderAll() {
    renderSampleBanner();
    renderCourses();
    renderPlanned();
    renderScenarios();
    syncTargetInput();
    clearFormErrors(ui.courseForm, ui.courseError,
      [ui.courseName, ui.courseCredits, ui.courseGrade, ui.courseSemester, ui.courseExamDate, ui.courseComponents]);
    clearFormErrors(ui.planForm, ui.planError, [ui.planName, ui.planCredits, ui.planSemester]);
    updateResults();
  }

  function init() {
    cacheUI();
    buildGauge();
    buildStaticUI();
    state = loadInitialState();
    /* Lưu dữ liệu mẫu ngay lần mở đầu để trang chủ và Văn Phòng Hôm Nay đọc được cùng một nguồn. */
    if (state.isSample) {
      try { if (window.localStorage.getItem(STORAGE_KEY) === null) saveState(); } catch (e) { /* bỏ qua khi trình duyệt chặn lưu trữ */ }
    }
    wireEvents();
    wireExtraEvents();
    renderAll();
    var hashCourse = /^#course-(.+)$/.exec(window.location.hash || '');
    if (hashCourse && !byId('course-' + hashCourse[1])) {
      announce('Không tìm thấy môn học này (có thể đã bị xóa).');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
