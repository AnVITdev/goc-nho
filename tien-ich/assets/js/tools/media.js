/* Hộp Tiện Ích — nhóm ảnh & chia nhóm (tải lười). Ảnh chỉ xử lý cục bộ; object URL được thu hồi khi đổi/đóng ảnh. */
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

  window.TienIchTools.anh = function () {
    var fileInput = byId('img-file');
    var processBtn = byId('btn-img-process');
    var status = byId('img-status');
    var info = byId('img-info');
    var preview = byId('img-preview');
    var download = byId('img-download');
    var source = null;
    var sourceName = '';
    var sourceSize = 0;
    var objectUrl = null;
    var tempUrl = null;

    function revokeAll() {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
      if (tempUrl) {
        URL.revokeObjectURL(tempUrl);
        tempUrl = null;
      }
    }

    function sourceSizeOf(img) {
      return { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
    }

    function decode(file) {
      if (typeof createImageBitmap === 'function') {
        return createImageBitmap(file);
      }
      return new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        tempUrl = url;
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error('decode')); };
        img.src = url;
      });
    }

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      revokeAll();
      preview.hidden = true;
      download.hidden = true;
      source = null;
      processBtn.disabled = true;
      info.textContent = '';
      if (!file) return;
      status.textContent = 'Đang đọc ảnh…';
      decode(file).then(function (img) {
        source = img;
        sourceName = file.name || 'anh';
        sourceSize = file.size || 0;
        var size = sourceSizeOf(img);
        if (!size.width || !size.height) throw new Error('kích thước');
        processBtn.disabled = false;
        status.textContent = 'Đã đọc được ảnh.';
        info.textContent = file.name + ' · ' + size.width + '×' + size.height + 'px · ' +
          Math.round(sourceSize / 1024) + ' KB';
      }).catch(function () {
        source = null;
        processBtn.disabled = true;
        status.style.color = '#b14325';
        status.textContent = 'Không đọc được ảnh này (tệp hỏng hoặc không phải ảnh).';
      });
    });

    processBtn.addEventListener('click', function () {
      if (!source) return;
      var size = sourceSizeOf(source);
      var fit = core.fitWithin(size.width, size.height, byId('img-maxw').value, byId('img-maxh').value, false);
      if (!fit) {
        status.style.color = '#b14325';
        status.textContent = 'Kích thước tối đa không hợp lệ.';
        return;
      }
      var quality = Number(byId('img-quality').value);
      if (!isFinite(quality) || quality < 5 || quality > 100) quality = 82;
      var type = byId('img-format').value;
      var canvas = document.createElement('canvas');
      canvas.width = fit.width;
      canvas.height = fit.height;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, fit.width, fit.height);

      function finish(blob, usedType) {
        if (!blob) {
          if (usedType !== 'image/png') {
            canvas.toBlob(function (b) { finish(b, 'image/png'); }, 'image/png');
            return;
          }
          status.style.color = '#b14325';
          status.textContent = 'Không tạo được ảnh từ trình duyệt này.';
          return;
        }
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(blob);
        preview.src = objectUrl;
        preview.hidden = false;
        var ext = usedType === 'image/png' ? 'png' : usedType === 'image/webp' ? 'webp' : 'jpg';
        var base = sourceName.replace(/\.[^.]+$/, '') || 'anh';
        download.href = objectUrl;
        download.download = 'goc-nho-' + base + '_nho.' + ext;
        download.hidden = false;
        status.style.color = '';
        status.textContent = 'Đã xử lý xong' + (usedType !== type ? ' (trình duyệt không hỗ trợ định dạng đã chọn nên dùng PNG)' : '') + '.';
        info.textContent = 'Gốc: ' + size.width + '×' + size.height + 'px, ' + Math.round(sourceSize / 1024) +
          ' KB → Mới: ' + fit.width + '×' + fit.height + 'px, ' + Math.round(blob.size / 1024) + ' KB.';
        announce(status.textContent);
      }

      canvas.toBlob(function (blob) { finish(blob, type); }, type, quality / 100);
    });

    window.addEventListener('beforeunload', revokeAll);
  };

  window.TienIchTools['chia-nhom'] = function () {
    var area = byId('group-names');
    var countInput = byId('group-count');
    var seedInput = byId('group-seed');
    var errorEl = byId('group-error');
    var result = byId('group-result');

    function hashSeed(text) {
      var h = 2166136261;
      for (var i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }

    byId('btn-group-split').addEventListener('click', function () {
      errorEl.textContent = '';
      result.textContent = '';
      var names = core.parseNameList(area.value);
      var seedText = seedInput.value.trim();
      var rng = seedText === ''
        ? Math.random
        : core.createSeededRandom(/^[+-]?\d+$/.test(seedText) ? Number(seedText) : hashSeed(seedText));
      var res = core.splitBalanced(names, countInput.value, rng);
      if (!res.ok) {
        errorEl.textContent = res.error;
        return;
      }
      res.groups.forEach(function (group, idx) {
        var box = el('div', 'group-box');
        box.appendChild(el('h3', '', 'Nhóm ' + (idx + 1) + ' (' + group.length + ' người)'));
        var ul = el('ul', '');
        group.forEach(function (name) { ul.appendChild(el('li', '', name)); });
        box.appendChild(ul);
        result.appendChild(box);
      });
      announce('Đã chia ' + names.length + ' người thành ' + res.groups.length + ' nhóm cân bằng.');
    });
  };
})();
