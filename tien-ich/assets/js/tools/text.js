/* Hộp Tiện Ích — nhóm văn bản & JSON (tải lười). */
(function () {
  'use strict';
  var core = window.TienIchCore;
  if (!core) return;
  window.TienIchTools = window.TienIchTools || {};

  function byId(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function announce(msg) {
    if (window.TienIchAnnounce) window.TienIchAnnounce(msg);
  }
  function copyText(text, statusEl, okMessage) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      statusEl.textContent = ok ? okMessage : 'Không sao chép được, hãy chọn văn bản và sao chép thủ công.';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        statusEl.textContent = okMessage;
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  window.TienIchTools['dem-tu'] = function () {
    var area = byId('wc-text');
    var result = byId('wc-result');
    function run() {
      var s = core.textStats(area.value);
      result.textContent = area.value
        ? 'Từ: ' + s.words + ' · Ký tự: ' + s.chars + ' (grapheme: ' + s.graphemes + ') · ' +
          'Không khoảng trắng: ' + s.charsNoSpaces + ' · Dòng: ' + s.lines +
          ' · Đọc ~' + s.readingMinutes + ' phút · Nói ~' + s.speakingMinutes + ' phút.'
        : 'Chưa có chữ nào.';
    }
    area.addEventListener('input', run);
    run();
  };

  window.TienIchTools['lam-sach-van-ban'] = function () {
    var input = byId('clean-text');
    var output = byId('clean-output');
    var status = byId('clean-status');
    byId('btn-clean-apply').addEventListener('click', function () {
      var cleaned = core.cleanTextWhitespace(input.value, {
        trimLines: byId('clean-trim').checked,
        collapseSpaces: byId('clean-collapse').checked,
        removeEmptyLines: byId('clean-empty').checked
      });
      if (byId('clean-dedupe').checked) {
        cleaned = core.dedupeLines(cleaned, { ignoreCase: byId('clean-dedupe-fold').checked });
      }
      output.value = cleaned;
      status.textContent = 'Đã làm sạch: còn ' + (cleaned ? cleaned.split(/\r\n|\r|\n/).length : 0) + ' dòng.';
    });
    byId('btn-clean-copy').addEventListener('click', function () {
      copyText(output.value, status, 'Đã sao chép kết quả vào bộ nhớ tạm.');
    });
  };

  window.TienIchTools['so-sanh-dong'] = function () {
    byId('btn-diff').addEventListener('click', function () {
      var before = byId('diff-before').value;
      var after = byId('diff-after').value;
      var result = core.diffLines(before, after);
      var wrap = byId('diff-result');
      wrap.textContent = '';
      byId('diff-error').textContent = '';
      if (!result.ok) {
        byId('diff-error').textContent = result.error;
        return;
      }
      result.rows.forEach(function (row) {
        var prefix = row.type === 'add' ? '+ ' : row.type === 'del' ? '− ' : '  ';
        wrap.appendChild(el('div', 'diff-row diff-row--' + row.type, prefix + row.text));
      });
      if (!result.rows.length) wrap.textContent = 'Cả hai bản đều trống.';
    });
  };

  window.TienIchTools.json = function () {
    var input = byId('json-text');
    var output = byId('json-output');
    var status = byId('json-status');
    byId('btn-json-format').addEventListener('click', function () {
      var res = core.formatJson(input.value, {
        indent: Number(byId('json-indent').value),
        sortKeys: byId('json-sort').checked
      });
      if (res.ok) {
        output.value = res.text;
        status.style.color = '';
        status.textContent = 'JSON hợp lệ.';
      } else {
        output.value = '';
        status.style.color = '#b14325';
        status.textContent = res.error;
      }
    });
    byId('btn-json-copy').addEventListener('click', function () {
      copyText(output.value, status, 'Đã sao chép JSON vào bộ nhớ tạm.');
    });
  };
})();
