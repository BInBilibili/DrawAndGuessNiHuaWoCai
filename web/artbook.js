/* 佳作簿：摊开的画册（还原截图布局），带编辑器与导出 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var STORE = 'dg_artbook';
  var PER_PAGE = 9;
  var PAGE_COUNT = 2;

  var state = {
    tab: 'works',
    page: 0,
    items: [],
    selected: null
  };

  var COLORS = ['#232323', '#e74c3c', '#f39c12', '#f1c40f', '#2ecc71', '#16a085', '#3498db', '#7c5cbf', '#e84393', '#8b5e34'];

  function load() {
    try {
      state.items = JSON.parse(localStorage.getItem(STORE) || '[]') || [];
    } catch (e) {
      state.items = [];
    }
    if (!state.items.length) {
      // 首次打开：把对局里存下的画作导进来
      try {
        var draws = JSON.parse(localStorage.getItem('dg_drawings') || '[]') || [];
        state.items = draws.map(function (d, i) {
          return { id: 'd' + i + '_' + d.t, title: d.word || '画作', t: d.t, img: d.img };
        });
        save();
      } catch (e) { /* ignore */ }
    }
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state.items.slice(0, 200))); } catch (e) { /* quota */ }
  }

  function pages() {
    return Math.max(1, Math.ceil(state.items.length / (PER_PAGE * PAGE_COUNT)));
  }

  function fit() {
    var scale = Math.min(window.innerWidth / 1694, window.innerHeight / 900);
    document.documentElement.style.setProperty('--artbook-scale', scale);
  }

  function render() {
    if (state.page >= pages()) { state.page = pages() - 1; }
    var wrap = $('#abPages');
    wrap.innerHTML = '';
    var start = state.page * PER_PAGE * PAGE_COUNT;
    for (var p = 0; p < PAGE_COUNT; p++) {
      var page = document.createElement('div');
      page.className = 'ab-page';
      for (var i = 0; i < PER_PAGE; i++) {
        var idx = start + p * PER_PAGE + i;
        var item = state.items[idx];
        var cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'ab-cell' + (item ? '' : ' is-empty') + (item && state.selected === item.id ? ' is-selected' : '');
        if (item) {
          cell.innerHTML = '<img src="' + item.img + '" alt=""><b>' + (idx + 1) + '</b>';
          cell.addEventListener('click', function (id) {
            return function () {
              state.selected = state.selected === id ? null : id;
              if (window.DG_Sound) { window.DG_Sound.play('toggle'); }
              render();
            };
          }(item.id));
        }
        page.appendChild(cell);
      }
      wrap.appendChild(page);
    }
    $('#abCounter').textContent = (state.page + 1) + '/' + pages();
    if ($('#abPrev')) { $('#abPrev').disabled = state.page <= 0; }
    if ($('#abNext')) { $('#abNext').disabled = state.page >= pages() - 1; }
    var has = !!state.selected;
    ['abClone', 'abEdit', 'abSvg', 'abPng', 'abDelete'].forEach(function (id) {
      $('#' + id).disabled = !has;
    });
  }

  function current() {
    return state.items.filter(function (it) { return it.id === state.selected; })[0];
  }

  function download(name, href) {
    var a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------------------------------------------------------------- 编辑器 */
  function openEditor(baseImg, onSave) {
    var shell = document.createElement('div');
    shell.className = 'ab-editor';
    shell.innerHTML = [
      '<div class="ab-editor-bar" id="abBar"></div>',
      '<canvas id="abCanvas" width="900" height="540"></canvas>',
      '<p class="empty-note" style="margin:0">画出你的佳作，保存后会出现在画册里。</p>'
    ].join('');
    $('#modalTitle').textContent = baseImg ? '编辑画作' : '创建画作';
    $('#modalBody').innerHTML = '';
    $('#modalBody').appendChild(shell);
    $('#modal').hidden = false;

    var canvas = $('#abCanvas');
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    var color = COLORS[0];
    var weight = 10;
    var drawing = false;
    var last = null;

    if (baseImg) {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(canvas.width / img.width, canvas.height / img.height);
        ctx.drawImage(img, (canvas.width - img.width * k) / 2, (canvas.height - img.height * k) / 2,
          img.width * k, img.height * k);
      };
      img.src = baseImg;
    }

    var bar = $('#abBar');
    COLORS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (i === 0 ? ' is-active' : '');
      b.style.background = c;
      b.addEventListener('click', function () {
        color = c;
        $$('.swatch', bar).forEach(function (n) { n.classList.remove('is-active'); });
        b.classList.add('is-active');
      });
      bar.appendChild(b);
    });
    var size = document.createElement('input');
    size.type = 'range';
    size.min = '2';
    size.max = '40';
    size.value = '10';
    size.addEventListener('input', function () { weight = parseInt(size.value, 10); });
    bar.appendChild(size);

    var clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'ghost';
    clear.textContent = '清空';
    clear.addEventListener('click', function () {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    });
    bar.appendChild(clear);

    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'primary';
    ok.style.width = '160px';
    ok.style.marginTop = '0';
    ok.textContent = '保存';
    ok.addEventListener('click', function () {
      onSave(canvas.toDataURL('image/png'));
      $('#modal').hidden = true;
      load();
      render();
    });
    bar.appendChild(ok);

    function pos(ev) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - r.left) * canvas.width / r.width,
        y: (ev.clientY - r.top) * canvas.height / r.height
      };
    }
    canvas.addEventListener('pointerdown', function (ev) {
      canvas.setPointerCapture(ev.pointerId);
      drawing = true;
      last = pos(ev);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.arc(last.x, last.y, weight / 2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!drawing) { return; }
      var pt = pos(ev);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      last = pt;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) {
      canvas.addEventListener(n, function () { drawing = false; });
    });
  }

  /* ---------------------------------------------------------------- 动作 */
  function create() {
    openEditor(null, function (dataUrl) {
      state.items.unshift({ id: 'a' + Date.now(), title: '新画作', t: Date.now(), img: dataUrl });
      state.page = 0;
      state.selected = state.items[0].id;
      save();
    });
  }

  function clone() {
    var it = current();
    if (!it) { return; }
    state.items.unshift({ id: 'a' + Date.now(), title: it.title + ' 副本', t: Date.now(), img: it.img });
    state.page = 0;
    state.selected = state.items[0].id;
    save();
    render();
  }

  function edit() {
    var it = current();
    if (!it) { return; }
    openEditor(it.img, function (dataUrl) {
      it.img = dataUrl;
      it.t = Date.now();
      save();
    });
  }

  function exportPng() {
    var it = current();
    if (!it) { return; }
    download((it.title || 'drawing') + '.png', it.img);
  }

  function exportSvg() {
    var it = current();
    if (!it) { return; }
    var img = new Image();
    img.onload = function () {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + img.width + '" height="' + img.height + '">' +
        '<image href="' + it.img + '" width="' + img.width + '" height="' + img.height + '"/></svg>';
      download((it.title || 'drawing') + '.svg', 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    };
    img.src = it.img;
  }

  function remove() {
    var it = current();
    if (!it) { return; }
    if (!window.confirm('删除这张画作？')) { return; }
    state.items = state.items.filter(function (x) { return x.id !== it.id; });
    state.selected = null;
    save();
    render();
  }

  function open() {
    load();
    state.page = 0;
    state.selected = null;
    fit();
    render();
    $('#screenArtbook').hidden = false;
    if (window.DG_Sound) { window.DG_Sound.play('woosh'); }
  }

  function close() {
    $('#screenArtbook').hidden = true;
    if (window.DG_Sound) { window.DG_Sound.play('click'); }
  }

  // 茶绘的“保存到佳作簿”直接调用；与手动创建使用同一份本地数据。
  function addDrawing(title, dataUrl) {
    if (!dataUrl) { return null; }
    load();
    var id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    state.items.unshift({
      id: id,
      title: String(title || '茶绘').trim() || '茶绘',
      t: Date.now(),
      img: dataUrl
    });
    state.page = 0;
    state.selected = id;
    save();
    render();
    return id;
  }

  function bind() {
    $('#abBack').addEventListener('click', close);
    $('#abCreate').addEventListener('click', create);
    $('#abClone').addEventListener('click', clone);
    $('#abEdit').addEventListener('click', edit);
    $('#abSvg').addEventListener('click', exportSvg);
    $('#abPng').addEventListener('click', exportPng);
    $('#abDelete').addEventListener('click', remove);

    $$('.ab-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.tab = tab.dataset.tab;
        $$('.ab-tab').forEach(function (n) { n.classList.toggle('is-on', n === tab); });
        if (state.tab === 'comps') {
          $('#abPages').innerHTML = '<div class="ab-page" style="grid-template-columns:1fr;grid-template-rows:1fr;grid-column:span 2">' +
            '<p class="empty-note" style="align-self:center;justify-self:center;font-size:18px">本周比赛还没开始，先画几张佳作吧。</p></div>';
          $('#abCounter').textContent = '0/0';
          if ($('#abPrev')) { $('#abPrev').disabled = true; }
          if ($('#abNext')) { $('#abNext').disabled = true; }
        } else {
          render();
        }
      });
    });

    if ($('#abPrev')) {
      $('#abPrev').addEventListener('click', function () {
        if (state.tab !== 'works' || state.page <= 0) { return; }
        state.page -= 1; state.selected = null; render();
      });
      $('#abNext').addEventListener('click', function () {
        if (state.tab !== 'works' || state.page >= pages() - 1) { return; }
        state.page += 1; state.selected = null; render();
      });
    }

    window.addEventListener('resize', fit);
  }

  window.DG_Artbook = { open: open, close: close, addDrawing: addDrawing };
  bind();
})();
