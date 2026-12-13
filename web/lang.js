/* 界面多语言：中文原文 -> 目标语言（数据来自游戏内置本地化表） */
(function () {
  var data = window.DG_I18N;
  if (!data || !data.dict) { return; }
  var LANGS = data.meta || [];
  var DICT = data.dict;
  var cur = localStorage.getItem('dg_lang') || 'zh-Hans';
  var originals = new WeakMap();

  function tr(text) {
    var key = String(text).replace(/\s+/g, ' ').trim();
    if (!key) { return text; }
    var row = DICT[key];
    if (!row) { return text; }
    return row[cur] || text;
  }

  function walk(root) {
    if (!root) { return; }
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = tw.nextNode())) {
      var p = n.parentElement;
      if (!p) { continue; }
      var tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') { continue; }
      if (p.closest && p.closest('.no-i18n')) { continue; }
      var base = originals.has(n) ? originals.get(n) : n.nodeValue;
      if (!originals.has(n)) { originals.set(n, base); }
      var out = tr(base);
      if (out !== n.nodeValue) { n.nodeValue = out; }
    }
    var nodes = root.querySelectorAll ? root.querySelectorAll('[title],[placeholder]') : [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      ;['title', 'placeholder'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) { return; }
        var k = 'dg' + attr;
        if (!el.dataset[k]) { el.dataset[k] = el.getAttribute(attr); }
        var val = tr(el.dataset[k]);
        if (val !== el.getAttribute(attr)) { el.setAttribute(attr, val); }
      });
    }
  }

  function setLang(code) {
    if (!LANGS.some(function (l) { return l.code === code; })) { return; }
    cur = code;
    try { localStorage.setItem('dg_lang', code); } catch (e) {}
    document.documentElement.setAttribute('lang', code);
    var titleRow = DICT['你画我猜'];
    if (titleRow && titleRow[code]) { document.title = titleRow[code] + ' · Draw & Guess Web'; }
    walk(document.body);
  }

  function injectPicker() {
    if (document.getElementById('langSelect')) { return true; }
    var foot = document.querySelector('.settings-foot');
    if (!foot) { return false; }
    var wrap = document.createElement('label');
    wrap.className = 'lang-pick';
    wrap.title = 'Language';
    var sel = document.createElement('select');
    sel.id = 'langSelect';
    LANGS.forEach(function (l) {
      var o = document.createElement('option');
      o.value = l.code;
      o.textContent = l.label;
      if (l.code === cur) { o.selected = true; }
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () { setLang(sel.value); });
    wrap.appendChild(sel);
    foot.insertBefore(wrap, foot.firstChild);
    return true;
  }

  window.DG_Lang = { get: function () { return cur; }, set: setLang, list: LANGS, apply: function () { walk(document.body); } };

  function boot() {
    document.documentElement.setAttribute('lang', cur);
    walk(document.body);
    injectPicker();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      walk(document.body);
      injectPicker();
      if (tries > 240) { clearInterval(timer); }
    }, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();