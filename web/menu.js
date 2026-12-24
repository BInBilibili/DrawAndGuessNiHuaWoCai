/* 主菜单 / 创建房间 / 画廊 / 词库浏览器
 * 界面按游戏原版截图复刻；数据（词库、头像、素材）来自反编译产物。
 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function sfx(name, opts) { if (window.DG_Sound) { window.DG_Sound.play(name, opts); } }

  var SCREENS = ['screenMenu', 'screenCreate', 'screenSetup', 'screenHandover', 'screenRoundEnd',
    'screenFinal', 'screenWordPick', 'screenCollection', 'screenArtbook', 'screenGallery', 'screenSettings', 'screenActivity', 'screenProfile', 'screenRank'];

  function show(id) {
    SCREENS.forEach(function (s) {
      var el = document.getElementById(s);
      if (el) { el.hidden = s !== id; }
    });
    if (id === 'screenMenu' && window.DG_Sound) { window.DG_Sound.music(); }
    if (id === 'screenSetup') { var sb = document.getElementById('skipBtn'); if (sb) { sb.style.display = 'none'; } }
  }

  function inGame(on) {
    var app = document.getElementById('app');
    if (app) { app.setAttribute('aria-hidden', on ? 'false' : 'true'); }
    if (!on) {
      var loungeBtn = document.getElementById('loungeDrawerBtn');
      if (loungeBtn) { loungeBtn.style.display = 'none'; }
    }
  }

  function fit() {
    var menuScale = Math.min(window.innerWidth / 1694, window.innerHeight / 960);
    var setScale = Math.min(window.innerWidth / (1180 + 160), window.innerHeight / (1044 + 40), 1);
    var lobbyScale = Math.min(window.innerWidth / 1694, window.innerHeight / 936);
    document.documentElement.style.setProperty('--menu-scale', menuScale);
    document.documentElement.style.setProperty('--settings-scale', setScale);
    document.documentElement.style.setProperty('--lobby-scale', lobbyScale);
  }

  function modal(title, bodyHTML, onOpen) {
    var t = document.getElementById('modalTitle');
    if (t) { t.textContent = title; }
    var body = document.getElementById('modalBody');
    if (body) { body.innerHTML = bodyHTML; }
    var m = document.getElementById('modal');
    if (m) { m.hidden = false; }
    sfx('woosh', { volume: 0.6 });
    if (onOpen) { onOpen(body); }
    return body;
  }

  function closeModal() {
    var m = document.getElementById('modal');
    if (m) { m.hidden = true; }
  }

  var MODES = [
    { id: 'chain', name: '接龙', players: '4 - 16', min: 4, icon: 'mode-chain.png' },
    { id: 'comic', name: '漫画', players: '2 - 16', min: 2, icon: 'mode-comic.png' },
    { id: 'guess', name: '竞猜', players: '2 - 16', min: 2, icon: 'mode-guess.png' },
    { id: 'robot', name: '机器眼', players: '1 - 16', min: 1, icon: 'mode-robot.png' },
    { id: 'lounge', name: '茶绘', players: '1 - 16', min: 1, icon: 'mode-lounge.png' },
    { id: 'battle', name: '大逃杀', players: '1 - 16', min: 1, icon: 'mode-battle.png' }
  ];

  // 取值数组直接照搬反编译结果：
  // TimeSettings.cs  AvailableRoundTimeSecondsForDropdown = {15,30,60,90,120,180,300,900,9001,9001}
  //                  RoundCount 1..5，ChainLength -6..6
  // ComicSettings_D.cs AvailableConventionTimeSecondsForDropdown = {10,20,30,45,60,90,120,180,180}
  //                  PanelCount 2..8
  var TIME_OPTIONS = [15, 30, 60, 90, 120, 180, 300, 900, 9001, 9001];
  var CONVENTION_OPTIONS = [10, 20, 30, 45, 60, 90, 120, 180, 180];
  var CHAIN_OPTIONS = (function () {
    var out = [];
    for (var i = -6; i <= 6; i++) { out.push(i); }
    return out;
  })();

  function chainText(val) {
    if (val < 0) { return '最多可以为 ' + (8 + val) + ' 次'; }
    if (val === 0) { return '默认'; }
    return '最多超出 ' + val + ' 环';
  }

  var SLIDERS = {
    drawTime: {
      label: '绘画时间', values: TIME_OPTIONS, unit: ' 秒', def: 2, min: 10, max: 86400,
      text: function (v) { return v + ' 秒'; }
    },
    guessTime: {
      label: '猜测时间', values: TIME_OPTIONS, unit: ' 秒', def: 1, min: 10, max: 86400,
      text: function (v) { return v + ' 秒'; }
    },
    rounds: {
      label: '回合', values: [1, 2, 3, 4, 5], unit: '', def: 2,
      text: function (v) { return String(v); }
    },
    chainCount: {
      label: '接龙次数', values: CHAIN_OPTIONS, unit: '', def: 6,
      text: chainText
    },
    comicPanels: {
      label: '漫画格数', values: [2, 3, 4, 5, 6, 7, 8], unit: ' 格', def: 2,
      text: function (v) { return v + ' 格'; }
    },
    comicPickTime: {
      label: '每位玩家的选择时间', values: CONVENTION_OPTIONS, unit: ' 秒', def: 1, min: 5, max: 3600,
      text: function (v) { return v + ' 秒'; }
    },
    pixelGrain: {
      label: '像素艺术颗粒度', values: ['精细', '一般', '粗糙', '极粗'], unit: '', def: 1,
      text: function (v) { return String(v); }
    }
  };

  var CONFIG = {
    mode: 'guess',
    drawTime: 60,
    guessTime: 30,
    rounds: 3,
    chainCount: 0,
    comicPanels: 4,
    comicPickTime: 20,
    comicDirection: 'lr',
    disableTTS: false,
    comicShowTitle: false,
    comicShowAll: false,
    skipTransitions: false,
    modifier: 'none',
    pixelGrain: 1,
    wordlist: 'ZN',
    provideOwnWords: false,
    customWords: [],
    fastShow: false,
    anonVote: false,
    brush: 'adjustable',
    color: 'rgb'
  };

  window.DG_CFG = CONFIG;

  var WORDLISTS = window.DG_WORDLISTS || {};

  var AVA = [
    'avt_al4n_basic_head', 'avt_azrael_basic_head', 'avt_gustav_basic_head',
    'avt_hachi_basic_head', 'avt_inx_basic_head', 'avt_lucian_basic_head',
    'avt_lyndel_basic_head', 'avt_marina_basic_head', 'avt_mei_basic_head',
    'avt_metissa_basic_head', 'avt_theo_basic_head', 'avt_tomoko_basic_head'
  ].map(function (n) { return 'assets/avatars/' + n + '.png'; });

  function showModeTip(card, key) {
    var info = (window.DG_MODE_TEXT || {})[key];
    if (!info) { return; }
    var tip = $('#modeTip');
    var paper = $('.settings-paper').getBoundingClientRect();
    var rect = card.getBoundingClientRect();
    var scale = paper.width / 1180 || 1;
    $('#modeTipName').textContent = info.name;
    $('#modeTipText').textContent = info.hint;
    tip.hidden = false;
    var w = 520;
    var left = (rect.left - paper.left) / scale + rect.width / (2 * scale) - w / 2;
    var top = (rect.top - paper.top) / scale + rect.height / scale + 12;
    left = Math.max(12, Math.min(1180 - w - 12, left));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function hideModeTip() {
    $('#modeTip').hidden = true;
  }

  function openWordlistPicker() {
    var favs = favWordlists();
    var codes = Object.keys(WORDLISTS).sort(function (a, b) {
      var fa = favs.indexOf(a) !== -1 ? 0 : 1;
      var fb = favs.indexOf(b) !== -1 ? 0 : 1;
      return fa - fb;
    });
    var list = codes.map(function (code) {
      var w = WORDLISTS[code];
      var fav = favs.indexOf(code) !== -1;
      return '<div class="picker-item' + (code === CONFIG.wordlist ? ' is-on' : '') + '" data-code="' + code + '">' +
        '<span class="picker-name">' + w.label + '<small>' + code + ' · ' + w.words.length + ' 词</small></span>' +
        '<button class="picker-star' + (fav ? ' is-on' : '') + '" type="button" data-fav="' + code + '" title="收藏">★</button>' +
        '</div>';
    }).join('');
    modal('选择词库', '<input id="wordlistSearch" class="picker-search" placeholder="搜索词库…" autocomplete="off">' +
      '<div class="picker-grid">' + list + '</div>', function (body) {
      $('#wordlistSearch').addEventListener('input', function () {
        var q = this.value.trim().toLowerCase();
        $$('.picker-item', body).forEach(function (el) {
          var t = el.textContent.toLowerCase();
          el.hidden = q && t.indexOf(q) === -1;
        });
      });
      $$('.picker-item', body).forEach(function (b) {
        b.addEventListener('click', function (ev) {
          if (ev.target.dataset && ev.target.dataset.fav) { return; }
          CONFIG.wordlist = b.dataset.code;
          var setupVisible = document.getElementById('screenSetup') && !document.getElementById('screenSetup').hidden;
          if (setupVisible) {
            // 大厅眼睛按钮选词库后要同步房主配置与客机显示，不只改隐藏的设置表单。
            applyConfig();
          } else {
            renderSettings();
            syncLobbySummary();
          }
          closeModal();
        });
      });
      $$('.picker-star', body).forEach(function (star) {
        star.addEventListener('click', function (ev) {
          ev.stopPropagation();
          toggleFavWordlist(star.dataset.fav);
          sfx('toggle');
          openWordlistPicker();
        });
      });
    });
  }

  function openCustomWords() {
    var saved = '';
    try { saved = (JSON.parse(localStorage.getItem('dg_custom_words') || '[]') || []).join('、'); } catch (e) { saved = ''; }
    modal('自己出题', '<p class="empty-note">用逗号或换行分隔，至少 3 个词。</p>' +
      '<textarea id="customWordsInput" style="width:100%;height:180px;border-radius:12px;border:2px solid #ddd;padding:10px;font:inherit;">' +
      saved + '</textarea>');
    var btn = document.createElement('button');
    btn.className = 'primary';
    btn.style.marginTop = '12px';
    btn.textContent = '使用这些词';
    btn.addEventListener('click', function () {
      var words = ($('#customWordsInput').value || '').split(/[,，\n\r、]+/).map(function (t) { return t.trim(); }).filter(Boolean);
      if (words.length < 3) { alert('至少 3 个词'); return; }
      CONFIG.customWords = words;
      CONFIG.wordlist = 'custom';
      try { localStorage.setItem('dg_custom_words', JSON.stringify(words)); } catch (e) {}
      renderSettings();
      syncLobbySummary();
      closeModal();
    });
    $('#modalBody').appendChild(btn);
  }

  var MODIFIERS = { none: '无', invisible: '隐形', gravity: '重力', pixel: '像素艺术' };
  // 原版 ComicDirection 只有 LeftToRight / RightToLeft 两个枚举值。
  var DIRECTION_OPTIONS = [['lr', '左 > 右'], ['rl', '右 > 左']];
  var BRUSH_OPTIONS = [['adjustable', '可调节'], ['fixed', '固定']];
  var COLOR_OPTIONS = [['single', '单色'], ['rgb', 'RGB']];

  // 每种模式的设置面板结构（跟原版一致：不同模式 block 不同）
  var MODE_SCHEMAS = {
    guess: {
      topLeft: [{ title: '时间', items: ['drawTime', 'rounds'] }],
      topRight: [{ title: '特殊效果', items: ['fxAll', 'pixelGrain'] }],
      bottomLeft: [{ title: '词库列表', items: ['wordlist'] }],
      bottomRight: [{ title: '工具', items: ['tools'] }]
    },
    chain: {
      topLeft: [{ title: '时间', items: ['drawTime', 'guessTime', 'rounds', 'chainCount'] }],
      topRight: [{ title: '特殊效果', items: ['fxAll', 'pixelGrain'] }],
      bottomLeft: [{ title: '词库列表', items: ['wordlist'] }],
      bottomRight: [{ title: '工具', items: ['tools'] }]
    },
    comic: {
      topLeft: [{ title: '通用', items: ['drawTime', 'comicPanels', 'comicPickTime', 'comicDirection'] }],
      topRight: [{ title: '特殊效果', items: ['fxLight'] }],
      bottomLeft: [{ title: '高级', items: ['tts', 'comicTitle', 'comicShowAll', 'skipTransitions'] }],
      bottomRight: [{ title: '工具', items: ['tools'] }]
    },
    robot: {
      topLeft: [{ title: '时间', items: ['drawTime', 'rounds'] }],
      topRight: [{ title: '特殊效果', items: ['fxNoPixel'] }],
      bottomLeft: null,
      bottomRight: [{ title: '工具', items: ['tools'] }]
    },
    lounge: {
      topLeft: [{ title: '主题', items: ['loungeTopic'] }],
      topRight: null,
      bottomLeft: null,
      bottomRight: null
    },
    battle: {
      topLeft: [{ title: '', items: ['brPage'] }],
      topRight: null,
      bottomLeft: null,
      bottomRight: null
    }
  };

  function buildModeStrip() {
    var strip = $('#modeStrip');
    strip.innerHTML = '';
    var selected = MODES.filter(function (m) { return m.id === CONFIG.mode; })[0] || MODES[0];
    var rest = MODES.filter(function (m) { return m.id !== selected.id; });
    var ordered = [selected].concat(rest);
    ordered.forEach(function (m, index) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mode-card' + (m.id === CONFIG.mode ? ' is-selected' : '');
      b.dataset.mode = m.id;
      b.innerHTML = '<img src="assets/ui/' + m.icon + '" alt=""><b>' + m.name +
        '</b><small>' + m.players + '</small>';
      var text = (window.DG_MODE_TEXT || {})[m.id];
      if (text) {
        b.addEventListener('mouseenter', function () { showModeTip(b, m.id); });
        b.addEventListener('mouseleave', hideModeTip);
      }
      b.addEventListener('click', function () {
        if (CONFIG.mode !== m.id) { sfx('tab'); }
        hideModeTip();
        CONFIG.mode = m.id;
        buildModeStrip();
        renderSettings();
        syncLobbySummary();
      });
      strip.appendChild(b);
      if (index === 0) {
        var sep = document.createElement('i');
        sep.className = 'mode-sep';
        strip.appendChild(sep);
      }
    });
  }

  function srow(key) {
    var cfg = SLIDERS[key];
    if (!CONFIG.customTime) { CONFIG.customTime = {}; }
    if (key === 'pixelGrain') {
      var gIdx = Number(CONFIG.pixelGrain);
      if (!isFinite(gIdx) || gIdx < 0 || gIdx >= cfg.values.length) { gIdx = cfg.def; }
      CONFIG.pixelGrain = gIdx;
    }
    var editable = ['drawTime', 'guessTime', 'comicPickTime'].indexOf(key) !== -1;
    var isCustom = editable && !!CONFIG.customTime[key];

    if (editable && isCustom) {
      var cMin = cfg.min || 10, cMax = cfg.max || 86400;
      if (typeof CONFIG[key] !== 'number' || CONFIG[key] < cMin || CONFIG[key] > cMax) { CONFIG[key] = cMax; }
    } else if (key === 'pixelGrain') {
      /* 索引模式，不做数组兜底 */
    } else if (cfg.values.indexOf(CONFIG[key]) === -1) {
      CONFIG[key] = cfg.values[cfg.def];
    }

    var row = document.createElement('div');
    row.className = 'srow' + (key === 'pixelGrain' && CONFIG.modifier !== 'pixel' ? ' is-dim' : '');
    row.dataset.key = key;

    if (!CONFIG.idx) { CONFIG.idx = {}; }
    var grainIdx = key === 'pixelGrain' ? CONFIG.pixelGrain : 0;
    if (typeof CONFIG.idx[key] !== 'number') {
      CONFIG.idx[key] = key === 'pixelGrain' ? grainIdx : cfg.values.indexOf(CONFIG[key]);
      if (CONFIG.idx[key] < 0) { CONFIG.idx[key] = cfg.def; }
    }
    var selIdx = key === 'pixelGrain' ? grainIdx : CONFIG.idx[key];

    var head = document.createElement('div');
    head.className = 'srow-head';
    var label = document.createElement('span');
    label.textContent = cfg.label;
    head.appendChild(label);

    if (isCustom) {
      var maxBox = document.createElement('div');
      maxBox.className = 'srow-max';
      var num = document.createElement('input');
      num.type = 'number';
      num.min = String(cfg.min || 10);
      num.max = String(cfg.max || 86400);
      num.value = CONFIG[key];
      var commit = function () {
        var v = parseInt(num.value, 10);
        if (!isFinite(v)) { return; }
        var lo = cfg.min || 10, hi = cfg.max || 86400;
        v = Math.max(lo, Math.min(hi, v));
        CONFIG[key] = v;
        CONFIG.customTime[key] = true;
        num.value = v;
        renderSettings();
        syncLobbySummary();
      };
      num.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); commit(); this.blur(); }
      });
      num.addEventListener('change', commit);
      var unit = document.createElement('span');
      unit.className = 'srow-max-unit';
      unit.textContent = '秒';
      maxBox.appendChild(num);
      maxBox.appendChild(unit);
      head.appendChild(maxBox);
      row.classList.add('has-max');
    } else {
      var value = document.createElement('b');
      var current = key === 'pixelGrain' ? cfg.values[grainIdx] : CONFIG[key];
      value.textContent = cfg.text ? cfg.text(current) : String(current) + cfg.unit;
      head.appendChild(value);
    }

    var dots = document.createElement('div');
    dots.className = 'dots';
    cfg.values.forEach(function (v, i) {
      var on = !isCustom && (key === 'pixelGrain' ? i === grainIdx : i === selIdx);
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'dot' + (on ? ' is-on' : '');
      d.dataset.idx = i;
      d.title = cfg.text ? cfg.text(v) : String(v) + cfg.unit;
      dots.appendChild(d);
    });

    if (editable) {
      var slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'dot-slot' + (isCustom ? ' is-dot is-on' : ' is-square');
      slot.title = isCustom ? '自定义时间' : '自定义最大值';
      slot.addEventListener('click', function () {
        sfx('slider');
        CONFIG.customTime[key] = true;
        var cMin = cfg.min || 10, cMax = cfg.max || 86400;
        if (typeof CONFIG[key] !== 'number' || CONFIG[key] < cMin || CONFIG[key] > cMax) { CONFIG[key] = cMax; }
        renderSettings();
        syncLobbySummary();
      });
      dots.appendChild(slot);
      dots.classList.add('has-max');
    }

    row.appendChild(head);
    row.appendChild(dots);
    return row;
  }

  function brPage() {
    var txt = 'GU-355 被一种太空病毒感染了！营救它的英雄将获得丰厚的奖赏——您要做的就是成为坚持到最后的画手！' +
      '\n\n加入至少 8 名（最多 63 名）玩家的营救队，尽可能准确地画出提示词。GU-355 对您画作猜测的匹配度越高，您就越有希望进入下一轮。' +
      '\n\n您能拯救我们的机器人并在大逃杀中笑到最后吗，还是要不得不乘坐逃生舱提前逃离？';
    var wrap = document.createElement('div');
    wrap.className = 'br-page';
    wrap.innerHTML = '<div class="br-text"><p>' + txt.split('\n\n').join('</p><p>') + '</p>' +
      '<button class="br-rank" type="button">查看排行榜 ⌕</button></div>' +
      '<div class="br-art"><img src="assets/ui/br-art.png" alt="GU-355"></div>';
    var b = wrap.querySelector('.br-rank');
    if (b) {
      b.addEventListener('click', function () {
        sfx('click');
        if (window.DG_Pages && window.DG_Pages.rank) { closeModal(); window.DG_Pages.rank(); }
        else { modal('排行榜', '<p class="empty-note">排行榜需要服务器数据，本机暂未接入。</p>'); }
      });
    }
    return wrap;
  }

  function loungeTopicRow() {
    var row = document.createElement('label');
    row.className = 'lounge-topic-row';
    var span = document.createElement('span');
    span.textContent = '名称：';
    var input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 60;
    input.placeholder = '和大家一起画的主题（可留空）';
    input.value = CONFIG.loungeTopic || '';
    input.addEventListener('input', function () { CONFIG.loungeTopic = input.value; });
    row.appendChild(span);
    row.appendChild(input);
    return row;
  }

  function checkRow(key, text) {
    var label = document.createElement('label');
    label.className = 'checkline';
    var span = document.createElement('span');
    span.textContent = text;
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'sr-only';
    input.checked = !!CONFIG[key];
    input.addEventListener('change', function () {
      CONFIG[key] = input.checked;
      sfx('click');
    });
    var box = document.createElement('i');
    box.className = 'box';
    label.appendChild(span);
    label.appendChild(input);
    label.appendChild(box);
    return label;
  }

  function selectRow(key, text, options) {
    var line = document.createElement('div');
    line.className = 'selectline';
    var span = document.createElement('span');
    span.textContent = text;
    var sel = document.createElement('select');
    options.forEach(function (o) {
      var opt = document.createElement('option');
      opt.value = o[0];
      opt.textContent = o[1];
      if (String(CONFIG[key]) === o[0]) { opt.selected = true; }
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { CONFIG[key] = sel.value; sfx('click'); });
    line.appendChild(span);
    line.appendChild(sel);
    return line;
  }

  function fxGroup(light) {
    var wrap = document.createElement('div');
    wrap.className = 'radio-group';
    var keys = light === 'nopixel' ? ['none', 'invisible', 'gravity']
      : (light === true || light === 'light' ? ['none', 'invisible'] : ['none', 'invisible', 'gravity', 'pixel']);
    if (keys.indexOf(CONFIG.modifier) === -1) { CONFIG.modifier = 'none'; }
    keys.forEach(function (k) {
      var label = document.createElement('label');
      var span = document.createElement('span');
      span.textContent = MODIFIERS[k];
      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'modifier';
      input.className = 'sr-only';
      input.value = k;
      input.checked = CONFIG.modifier === k;
      input.addEventListener('change', function () {
        CONFIG.modifier = k;
        sfx('toggle');
        renderSettings();
      });
      var dot = document.createElement('i');
      dot.className = 'dot';
      label.appendChild(span);
      label.appendChild(input);
      label.appendChild(dot);
      wrap.appendChild(label);
    });
    return wrap;
  }

  function wordlistBlock() {
    var wrap = document.createElement('div');

    // 行 1：允许玩家自己出题 + 单选
    var own = document.createElement('label');
    own.className = 'radio-line';
    var ownText = document.createElement('span');
    ownText.textContent = '允许玩家自己出题';
    var ownInput = document.createElement('input');
    ownInput.type = 'radio';
    ownInput.name = 'wordlistMode';
    ownInput.className = 'sr-only';
    ownInput.checked = !!CONFIG.provideOwnWords;
    ownInput.addEventListener('change', function () {
      sfx('toggle');
      CONFIG.provideOwnWords = true;
      renderSettings();
      syncLobbySummary();
    });
    var ownDot = document.createElement('i');
    ownDot.className = 'dot' + (CONFIG.provideOwnWords ? ' is-on' : '');
    own.appendChild(ownText);
    own.appendChild(ownInput);
    own.appendChild(ownDot);
    wrap.appendChild(own);

    // 行 2：词库条 + 单选（自己出题时变灰、未选中）
    var line = document.createElement('div');
    line.className = 'wordlist-line';

    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'wordlist-chip' + (CONFIG.provideOwnWords ? ' is-disabled' : '');
    var name = document.createElement('span');
    name.textContent = wordlistLabel(CONFIG.wordlist);
    var listIcon = document.createElement('img');
    listIcon.src = 'assets/ui/wordlists-white.png';
    listIcon.alt = '';
    chip.appendChild(name);
    chip.appendChild(listIcon);
    chip.addEventListener('click', function () {
      sfx('click');
      CONFIG.provideOwnWords = false;
      openWordlistPicker();
      renderSettings();
    });
    line.appendChild(chip);

    var listRadio = document.createElement('label');
    listRadio.className = 'radio-line radio-line-tight';
    var listInput = document.createElement('input');
    listInput.type = 'radio';
    listInput.name = 'wordlistMode';
    listInput.className = 'sr-only';
    listInput.checked = !CONFIG.provideOwnWords;
    listInput.addEventListener('change', function () {
      sfx('toggle');
      CONFIG.provideOwnWords = false;
      renderSettings();
      syncLobbySummary();
    });
    var listDot = document.createElement('i');
    listDot.className = 'dot' + (!CONFIG.provideOwnWords ? ' is-on' : '');
    listRadio.appendChild(listInput);
    listRadio.appendChild(listDot);
    line.appendChild(listRadio);

    wrap.appendChild(line);
    return wrap;
  }

  function toolsBlock() {
    var wrap = document.createElement('div');
    wrap.appendChild(selectRow('brush', '笔刷', BRUSH_OPTIONS));
    wrap.appendChild(selectRow('color', '颜色', COLOR_OPTIONS));
    return wrap;
  }

  function renderItem(item) {
    if (item === 'fxAll') { return fxGroup(false); }
    if (item === 'fxLight') { return fxGroup(true); }
    if (item === 'fxNoPixel') { return fxGroup('nopixel'); }
    if (item === 'brPage') { return brPage(); }
    if (item === 'loungeTopic') { return loungeTopicRow(); }
    if (item === 'wordlist') { return wordlistBlock(); }
    if (item === 'tools') { return toolsBlock(); }
    if (item === 'fastShow') { return checkRow('fastShow', '加快画作展示环节'); }
    if (item === 'anonVote') { return checkRow('anonVote', '匿名投票'); }
    if (item === 'tts') { return checkRow('disableTTS', '禁用文本转语音功能'); }
    if (item === 'comicTitle') { return checkRow('comicShowTitle', '在第一格漫画之后仍显示标题'); }
    if (item === 'comicShowAll') { return checkRow('comicShowAll', '始终显示所有已完成的漫画格'); }
    if (item === 'skipTransitions') { return checkRow('skipTransitions', '跳过过渡动画'); }
    if (item === 'comicDirection') { return selectRow('comicDirection', '阅览方向', DIRECTION_OPTIONS); }
    if (SLIDERS[item]) { return srow(item); }
    return null;
  }

  function makeBlock(group) {
    if (!group) { return null; }
    var sec = document.createElement('section');
    sec.className = 'block';
    if (group.title) {
      var h = document.createElement('h3');
      h.className = 'chip';
      h.textContent = group.title;
      sec.appendChild(h);
    }
    group.items.forEach(function (item) {
      var el = renderItem(item);
      if (el) { sec.appendChild(el); }
    });
    return sec;
  }

  function renderSettings() {
    var grid = $('#settingsGrid');
    if (!grid) { return; }
    var schema = MODE_SCHEMAS[CONFIG.mode] || MODE_SCHEMAS.guess;
    grid.dataset.mode = CONFIG.mode;
    grid.innerHTML = '';
    [schema.topLeft, schema.topRight, schema.bottomLeft, schema.bottomRight].forEach(function (groups) {
      if (!groups || !groups.length) { return; }
      groups.forEach(function (group) {
        var sec = makeBlock(group);
        if (sec) { grid.appendChild(sec); }
      });
    });
  }

  function favWordlists() {
    try { return JSON.parse(localStorage.getItem('dg_wordlist_favs') || '[]') || []; } catch (e) { return []; }
  }

  function toggleFavWordlist(code) {
    var favs = favWordlists();
    var i = favs.indexOf(code);
    if (i === -1) { favs.push(code); } else { favs.splice(i, 1); }
    try { localStorage.setItem('dg_wordlist_favs', JSON.stringify(favs)); } catch (e) {}
    return favs;
  }

  function wordlistLabel(code) {
    var w = WORDLISTS[code];
    return 'default - ' + (w ? w.label : code);
  }

  function buildWordlistChip() { renderSettings(); }

  /* ------------------------------------------------------------------ 房间页 */
  var ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function randomCode() {
    var out = '';
    for (var i = 0; i < 4; i++) {
      out += ROOM_CODE_CHARS.charAt(Math.floor(Math.random() * ROOM_CODE_CHARS.length));
    }
    return out.charAt(0) + out.slice(1).toLowerCase();
  }

  // 照搬 EstimatedTimeSync.cs 的计算公式
  function chainTurns(players) {
    var cl = CONFIG.chainCount;
    if (cl >= 0) { return cl === 0 ? players : players + cl * 2; }
    return Math.min(players, 16 + cl * 2);
  }

  function estimateMinutes() {
    var players = 2;
    if (window.DG_App && window.DG_App.state && window.DG_App.state.players) {
      players = window.DG_App.state.players.length;
    }
    var R = CONFIG.rounds;
    var st = CONFIG.drawTime;
    var sg = CONFIG.guessTime;
    var secs;
    if (CONFIG.mode === 'chain') {
      var T = chainTurns(players);
      var base = 15 * R;
      var turns = st * T / 2 + sg * T / 2;
      secs = (base + turns * R + players * T * (CONFIG.fastShow ? 5 : 15) * R) * 0.8;
    } else if (CONFIG.mode === 'robot') {
      secs = R * st + R * players * 10;
    } else if (CONFIG.mode === 'comic') {
      secs = 45 + CONFIG.comicPanels * st + players * CONFIG.comicPanels * 9 +
        players * (10 + CONFIG.comicPanels + 3) + players * CONFIG.comicPickTime + 20;
    } else if (CONFIG.mode === 'lounge') {
      secs = 0;
    } else {
      secs = R * players * st * 0.75;
    }
    var minutes = Math.ceil(secs / 60);
    return minutes > 0 ? '~' + minutes + ' 分钟' : '—';
  }

  function saveCustomWords() {
    try { localStorage.setItem('dg_custom_words', JSON.stringify(CONFIG.customWords)); } catch (e) {}
  }

  function renderTopicPanel() {
    var panel = $('#lobbyTopic');
    if (!panel) { return; }
    var on = CONFIG.wordlist === 'custom';
    panel.hidden = !on;
    var screenEl = $('#screenSetup');
    if (screenEl) { screenEl.classList.toggle('has-topic', on); }
    if (!on) { return; }
    var chips = $('#topicChips');
    chips.innerHTML = '';
    CONFIG.customWords.forEach(function (w, i) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'lt-chip';
      chip.innerHTML = '<span>' + w + '</span><i>✕</i>';
      chip.title = '移除';
      chip.addEventListener('click', function () {
        CONFIG.customWords.splice(i, 1);
        saveCustomWords();
        renderTopicPanel();
        syncLobbySummary();
      });
      chips.appendChild(chip);
    });
    $('#topicInput').placeholder = CONFIG.customWords.length
      ? '已添加 ' + CONFIG.customWords.length + ' 个词，继续输入…'
      : '输入一个词…';
  }

  function addTopicWord() {
    var input = $('#topicInput');
    if (!input) { return; }
    var v = input.value.trim();
    if (v.length < 1 || v.length > 24) { return; }
    if (CONFIG.customWords.indexOf(v) === -1) { CONFIG.customWords.push(v); }
    input.value = '';
    saveCustomWords();
    sfx('submit', { volume: 0.5 });
    syncLobbySummary();
  }

  function bindTopic() {
    if (!$('#topicAdd')) { return; }
    $('#topicAdd').addEventListener('click', addTopicWord);
    $('#topicInput').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); addTopicWord(); }
    });
  }

  function renderLobby() {
    if ($('#skipBtn')) { $('#skipBtn').style.display = 'none'; }
    var mode = MODES.filter(function (m) { return m.id === CONFIG.mode; })[0] || MODES[0];
    var modeIcon = $('#lbModeIcon');
    var modeName = $('#lbModeName');
    if (modeIcon) { modeIcon.src = 'assets/ui/' + mode.icon; }
    if (modeName) { modeName.textContent = mode.name; }

    var count = $('#lbCount');
    if (count) { count.textContent = mode.players; }
    if (!CONFIG.roomCode) { CONFIG.roomCode = randomCode(); }
    var code = $('#lbCode');
    if (code) { code.textContent = CONFIG.roomCode; }
    var lock = $('#lockIcon');
    if (lock) { lock.src = CONFIG.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png'; }

    var ownWords = !!(CONFIG.provideOwnWords || CONFIG.wordlist === 'custom');
    var rows = [
      ['特殊效果', MODIFIERS[CONFIG.modifier] || '无'],
      ['绘画时间', CONFIG.drawTime + ' 秒'],
      [CONFIG.mode === 'comic' ? '漫画格数' : '回合', String(CONFIG.mode === 'comic' ? CONFIG.comicPanels : CONFIG.rounds)],
      ['预估时长', estimateMinutes()],
      ['词库列表', ownWords ? '玩家自己出题' : wordlistLabel(CONFIG.wordlist)]
    ];
    var dl = $('#lbRows');
    if (dl) {
      dl.innerHTML = '';
      rows.forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'lb-row';
        var key = document.createElement('span');
        key.textContent = row[0] + '：';
        line.appendChild(key);
        if (row[0] === '词库列表' && !ownWords) {
          var chip = document.createElement('span');
          chip.className = 'lb-wordlist';
          chip.innerHTML = '<img src="assets/ui/wordlists-white.png" alt="">' + row[1];
          line.appendChild(chip);
        } else {
          var val = document.createElement('b');
          val.textContent = row[1];
          line.appendChild(val);
        }
        if (row[0] === '词库列表' && !ownWords) {
          var lobbyNet = window.DG_Net && DG_Net.state;
          var canEdit = !(lobbyNet && lobbyNet.connected) || lobbyNet.isHost;
          if (canEdit) {
            var eye = document.createElement('button');
            eye.type = 'button';
            eye.className = 'lb-eye';
            eye.title = '查看词库';
            eye.addEventListener('click', function (ev) {
              // 不让点击冒泡到 #lbRows（那个处理器属于“房主修改房间设置”）。
              ev.preventDefault();
              ev.stopPropagation();
              sfx('tab');
              openWordlistPicker();
            });
            line.appendChild(eye);
          }
        }
        dl.appendChild(line);
      });
    }

    var log = $('#lobbyLog');
    if (log && !log.childElementCount) {
      lobbyLine(mode.name + '房间已创建 · 模式 ' + mode.name + ' · ' + estimateMinutes());
      lobbyLine('把房间码 ' + CONFIG.roomCode + ' 发给朋友，或者直接开局。');
    }
    syncLobbySummary();
  }

  function buildLobbyQuick() {
    var board = $('.lobby-board');
    if (!board || $('#lobbyQuick')) { return; }
    var row = document.createElement('div');
    row.className = 'lb-quick';
    row.id = 'lobbyQuick';
    ['准备好了吗？', '好画！', '笑死', '换我画', '快开始吧'].forEach(function (text) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', function () { sfx('click'); lobbySay(text); });
      row.appendChild(b);
    });
    board.appendChild(row);
  }

  function lobbyLine(text) {
    var log = $('#lobbyLog');
    if (!log) { return; }
    var line = document.createElement('div');
    line.className = 'lb-line';
    line.textContent = text;
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
  }

  function lobbySay(preset) {
    var input = $('#lobbyChatInput');
    var text = typeof preset === 'string' ? preset : (input.value || '').trim();
    if (!text) { return; }
    input.value = '';
    // 大厅的本地回声必须使用“本机玩家”的昵称。players[0] 永远是房主，
    // 客机之前把“自己刚发的消息”也显示成了房主；房主端 / 服务器里的原消息其实是对的。
    var selfName = '';
    var ns = window.DG_Net && DG_Net.state;
    if (ns && ns.connected) {
      var selfP = (ns.players || []).filter(function (p) { return p.id === ns.id; })[0];
      if (selfP && selfP.name) { selfName = selfP.name; }
    }
    if (!selfName && window.DG_App && window.DG_App.state) {
      var appSelf = (window.DG_App.state.players || []).filter(function (p) { return p.isSelf; })[0];
      if (appSelf && appSelf.name) { selfName = appSelf.name; }
    }
    if (!selfName) { selfName = myNickname(); }
    var who = selfName || '我';
    var log = $('#lobbyLog');
    if (!log) { return; }
    var line = document.createElement('div');
    line.className = 'lb-line';
    var b = document.createElement('b');
    b.textContent = who + '：';
    line.appendChild(b);
    line.appendChild(document.createTextNode(text));
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
    sfx('message', { volume: 0.6 });
    if (window.DG_Net && DG_Net.state.connected) {
      DG_Net.broadcast({ type: 'chat', name: selfName, text: text });
    }
  }

  function toast(text) {
    var tip = document.getElementById('lobbyToast');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'lobbyToast';
      tip.className = 'lobby-toast';
      document.body.appendChild(tip);
    }
    tip.innerHTML = '<i class="tick">✓</i><span>' + text + '</span>';
    tip.classList.add('is-on');
    clearTimeout(tip._t);
    tip._t = setTimeout(function () { tip.classList.remove('is-on'); }, 1600);
  }

  function copyRoomCode() {
    var code = CONFIG.roomCode || '';
    sfx('right');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(function () { toast('已添加到剪贴板'); },
        function () { toast('房间码 ' + code); });
    } else {
      toast('房间码 ' + code);
    }
  }

  function lobbyConfigPayload() {
    return {
      mode: CONFIG.mode, rounds: CONFIG.rounds, drawTime: CONFIG.drawTime,
      guessTime: CONFIG.guessTime, chainCount: CONFIG.chainCount,
      wordlist: CONFIG.wordlist, modifier: CONFIG.modifier, pixelGrain: CONFIG.pixelGrain,
      comicPanels: CONFIG.comicPanels, comicPickTime: CONFIG.comicPickTime,
      comicDirection: CONFIG.comicDirection, fastShow: CONFIG.fastShow,
      anonVote: CONFIG.anonVote, brush: CONFIG.brush, color: CONFIG.color, loungeTopic: CONFIG.loungeTopic || '', locked: !!CONFIG.locked,
      provideOwnWords: !!CONFIG.provideOwnWords, customWords: (CONFIG.customWords || []).slice(),
      disableTTS: !!CONFIG.disableTTS, comicShowTitle: !!CONFIG.comicShowTitle,
      comicShowAll: !!CONFIG.comicShowAll, skipTransitions: !!CONFIG.skipTransitions
    };
  }

  function applyRemoteConfig(cfg) {
    if (!cfg) { return; }
    Object.keys(cfg).forEach(function (k) { CONFIG[k] = cfg[k]; });
    CONFIG.roomCode = (window.DG_Net && DG_Net.state.room) || CONFIG.roomCode;
    syncLobbySummary();
    renderLobby();
  }

  function updateLobbyButtons() {
    var net = window.DG_Net && DG_Net.state;
    var online = !!(net && net.connected);
    var start = document.getElementById('lobbyStart');
    if (start) {
      start.style.display = (!online || net.isHost) ? '' : 'none';
      if (online && net.isHost) {
        var waiting = net.players.filter(function (p) { return !p.host && !p.ready && !p.offline; });
        start.disabled = waiting.length > 0;
        start.title = waiting.length ? ('等待 ' + waiting.map(function (p) { return p.name; }).join('、') + ' 准备') : '';
      } else {
        start.disabled = false;
        start.title = '';
      }
    }
    if (start) { /* 房主按钮 */ }
    ['ltLock', 'lockIcon'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) { return; }
      el.style.display = (!online || net.isHost) ? '' : 'none';
    });
    var ready = document.getElementById('lobbyReady');
    if (ready) {
      var label = ready.querySelector('span') || ready;
      if (online) {
        var me = net.players.filter(function (p) { return p.id === net.id; })[0];
        ready.classList.toggle('is-ready', !!(me && me.ready));
        label.textContent = (me && me.ready) ? '取消准备' : '准备就绪';
      } else {
        ready.classList.remove('is-ready');
        label.textContent = '准备就绪';
      }
    }
  }

  function myNickname() {
    var n = localStorage.getItem('dg_name') || '玩家1';
    return n;
  }

  function syncLobbySummary() {
    var mode = MODES.filter(function (m) { return m.id === CONFIG.mode; })[0] || MODES[0];
    var ownWords = !!(CONFIG.provideOwnWords || CONFIG.wordlist === 'custom');
    var wl = ownWords
      ? '玩家自己出题'
      : (WORDLISTS[CONFIG.wordlist] ? WORDLISTS[CONFIG.wordlist].label : CONFIG.wordlist);
    $('#lobbySummary').textContent = CONFIG.mode === 'comic'
      ? mode.name + ' · ' + CONFIG.comicPanels + ' 格 · 绘画 ' + CONFIG.drawTime + ' 秒 · ' + wl
      : mode.name + ' · ' + CONFIG.rounds + ' 回合 · 绘画 ' + CONFIG.drawTime + ' 秒 · 猜 ' + CONFIG.guessTime + ' 秒 · ' + wl;
    $('#modePill').textContent = mode.name;
    $('#wordlistInfo').textContent = ownWords ? wl : (wl + ' · ' + wordPoolSize() + ' 个词');
    var hidden = $('#lobbySummary');
    if (hidden) { hidden.textContent = mode.name + ' · ' + wl; }
  }

  function wordPoolSize() {
    if (CONFIG.wordlist === 'custom') { return CONFIG.customWords.length; }
    return WORDLISTS[CONFIG.wordlist] ? WORDLISTS[CONFIG.wordlist].words.length : 0;
  }

  /* --------------------------------------------------------------- 创建流程 */
  function openCreate() {
    if (window.DG_App && window.DG_App.refreshSetup) { window.DG_App.refreshSetup(); }
    var foot = document.querySelector('.settings-foot');
    if (foot && !document.getElementById('hostName')) {
      var wrap = document.createElement('label');
      wrap.className = 'host-name';
      wrap.innerHTML = '昵称 <input id="hostName" maxlength="12" value="' + myNickname() + '">';
      foot.insertBefore(wrap, foot.firstChild);
      document.getElementById('hostName').addEventListener('input', function () {
        try { localStorage.setItem('dg_name', this.value.trim() || '玩家1'); } catch (e) {}
      });
    }
    buildModeStrip();
    renderSettings();
    fit();
    show('screenCreate');
    inGame(false);
  }

  function applyConfig() {
    window.DG_CONFIG = {
      mode: CONFIG.mode,
    provideOwnWords: !!CONFIG.provideOwnWords,
    roomCode: CONFIG.roomCode || (CONFIG.roomCode = randomCode()),
      rounds: CONFIG.rounds,
      seconds: CONFIG.drawTime,
      guessTime: CONFIG.guessTime,
      chainCount: CONFIG.chainCount,
      wordlist: CONFIG.wordlist,
      customWords: CONFIG.customWords,
      modifier: CONFIG.modifier,
      pixelGrain: [48, 24, 12, 6][CONFIG.pixelGrain],
      comicPanels: CONFIG.comicPanels,
      comicPickTime: CONFIG.comicPickTime,
      comicDirection: CONFIG.comicDirection,
      disableTTS: !!CONFIG.disableTTS,
      comicShowTitle: !!CONFIG.comicShowTitle,
      comicShowAll: !!CONFIG.comicShowAll,
      skipTransitions: !!CONFIG.skipTransitions,
      fastShow: CONFIG.fastShow,
      anonVote: CONFIG.anonVote,
      brush: CONFIG.brush,
      color: CONFIG.color,
      loungeTopic: CONFIG.loungeTopic || '',
      locked: !!CONFIG.locked
    };
    renderLobby();
    show('screenSetup');
    inGame(false);
    updateLobbyButtons();
    if (window.DG_Net && DG_Net.state.connected && DG_Net.state.isHost) {
      DG_Net.broadcast({ type: 'roomConfig', config: lobbyConfigPayload() });
    }
    if (window.DG_Net && !DG_Net.state.connected) {
      DG_Net.setUrl(DG_Net.defaultUrl());
      DG_Net.create(myNickname());
    }
  }

  /* ----------------------------------------------------------------- 画廊 */
  function savedDrawings() {
    try { return JSON.parse(localStorage.getItem('dg_drawings') || '[]') || []; } catch (e) { return []; }
  }

  function openGallery(title) {
    var items = savedDrawings();
    if (!items.length) {
      modal(title, '<p class="empty-note">还没有画作。完成一局后，每回合的画会自动收进这里。</p>');
      return;
    }
    var html = '<div class="gallery-grid">' + items.map(function (it) {
      return '<div class="gallery-item"><img src="' + it.img + '" alt=""><time>' +
        new Date(it.t).toLocaleString('zh-CN') + ' · ' + (it.word || '') + '</time></div>';
    }).join('') + '</div>';
    modal(title + '（' + items.length + '）', html);
  }

  /* ------------------------------------------------------------- 其它弹窗 */
  function openFriendChat(item) {
    var chat = $('#fpChat');
    if (!chat) { return; }
    chat.hidden = false;
    var msgs = [{ me: false, t: '在吗？来一局？' }];
    function paint() {
      chat.innerHTML = '<div class="fpc-head"><button id="fpcBack" type="button">‹</button><b>' + item.n + '</b></div>' +
        '<div class="fpc-body">' + msgs.map(function (m) {
          return '<div class="fpc-msg' + (m.me ? ' is-me' : '') + '">' + m.t + '</div>';
        }).join('') + '</div>' +
        '<form class="fpc-form" id="fpcForm"><input id="fpcInput" placeholder="发消息…" autocomplete="off"><button type="submit">发送</button></form>';
      $('#fpcBack').addEventListener('click', function () { chat.hidden = true; });
      $('#fpcForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = $('#fpcInput').value.trim();
        if (!v) { return; }
        msgs.push({ me: true, t: v });
        $('#fpcInput').value = '';
        paint();
      });
    }
    paint();
  }

  function netFriendList() {
    var st = window.DG_Net && DG_Net.state;
    if (!st || !st.connected) { return []; }
    return st.players.filter(function (p) { return p.id !== st.id; }).map(function (p, i) {
      return { a: AVA[(i + 2) % AVA.length], n: p.name };
    });
  }

  function openFriends() {
    var body = $('#fpBody');
    var online = netFriendList();
    var offline = [];
    function row(item, isOnline) {
      return '<button class="fp-row" type="button" data-friend="' + item.n + '"><img src="' + item.a + '" alt=""><span>' + item.n +
        '</span><i class="dot' + (isOnline ? '' : ' off') + '"></i></button>';
    }
    body.innerHTML =
      '<div class="fp-group"><div class="fp-group-title">在线（' + online.length + '）</div>' +
      (online.length ? online.map(function (i) { return row(i, true); }).join('') : '<p class="fp-empty">暂时没有好友在线</p>') +
      '</div>' +
      '<div class="fp-group"><div class="fp-group-title">离线（' + offline.length + '）</div>' +
      (offline.length ? offline.map(function (i) { return row(i, false); }).join('') : '<p class="fp-empty">局域网房间里的其他玩家会显示在这里</p>') + '</div>';
    $('#friendsPanel').hidden = false;
    var chat = $('#fpChat');
    if (chat) { chat.hidden = true; }
    $$('.fp-row', body).forEach(function (b) {
      var name = b.dataset.friend;
      var src = b.querySelector('img').getAttribute('src');
      b.addEventListener('click', function () { openFriendChat({ n: name, a: src }); });
    });
    sfx('woosh', { volume: 0.6 });
  }

  function closeFriends() {
    $('#friendsPanel').hidden = true;
    sfx('click');
  }

  function openInvite() {
    var friends = netFriendList();
    if (!friends.length) {
      modal('邀请好友', '<p class="empty-note">当前没有联机房间内的玩家。先创建/加入局域网房间，房间里的其他玩家会出现在这里。</p>');
      return;
    }
    modal('邀请好友', '<div class="invite-list">' + friends.map(function (f, i) {
      return '<div class="invite-row"><img src="' + f.a + '" alt=""><b>' + f.n + '</b>' +
        '<button class="page-btn" type="button" data-invite="' + i + '">邀请</button></div>';
    }).join('') + '</div>', function (body) {
      $$('[data-invite]', body).forEach(function (b) {
        b.addEventListener('click', function () {
          var f = friends[parseInt(b.dataset.invite, 10)];
          b.textContent = '已邀请';
          b.disabled = true;
          sfx('right');
          if (typeof lobbyLine === 'function') { lobbyLine('已邀请 ' + f.n + ' 加入房间 ' + (CONFIG.roomCode || '')); }
        });
      });
    });
  }

  function openActivity() {
    modal('活动', [
      '<div class="score-row"><img src="' + AVA[3] + '" alt=""><span>冬季创作祭</span><span class="pts">进行中</span></div>',
      '<div class="score-row"><img src="' + AVA[6] + '" alt=""><span>本周主题词库：食物</span><span class="pts">4 天</span></div>',
      '<div class="score-row"><img src="' + AVA[9] + '" alt=""><span>排行榜重置</span><span class="pts">周日</span></div>'
    ].join(''));
  }

  function openGameSettings() {
    var st = window.DG_Sound ? window.DG_Sound.state : { sound: true, music: true, volume: 0.8 };
    var LANGS = (window.DG_I18N && DG_I18N.meta) || [{ code: 'zh-Hans', label: '简体中文' }];
    var FLAGS = { 'zh-Hans': '🇨🇳', 'zh-TW': '🇹🇼', en: '🇬🇧', ja: '🇯🇵', ko: '🇰🇷', de: '🇩🇪', fr: '🇫🇷', es: '🇪🇸', it: '🇮🇹', pl: '🇵🇱', pt: '🇧🇷', ru: '🇷🇺' };
    var tab = 'lang';

    function langPage() {
      return '<div class="gs-langs">' + LANGS.map(function (l) {
        var on = window.DG_Lang && DG_Lang.get() === l.code;
        return '<button class="gs-lang no-i18n' + (on ? ' is-on' : '') + '" type="button" data-lang="' + l.code + '">' +
          '<span class="gs-flag">' + (FLAGS[l.code] || '🌐') + '</span>' +
          '<span class="gs-lang-name">' + l.label + '</span></button>';
      }).join('') + '</div>' +
      '<p class="empty-note" style="margin-top:14px">' + L('语言') + ' · localisation tables</p>';
    }

    function soundPage() {
      return '<div class="gs-rows">' +
        '<label class="gs-row"><span>音效</span><select id="optSound"><option value="1">开</option><option value="0">关</option></select></label>' +
        '<label class="gs-row"><span>音乐</span><select id="optMusic"><option value="1">开</option><option value="0">关</option></select></label>' +
        '<label class="gs-row"><span>' + L('音量') + '</span><input id="optVolume" type="range" min="0" max="100" step="5"></label>' +
        '<label class="gs-row"><span>' + L('试听') + '</span><button class="ghost" id="testSfx" type="button">播放界面音</button></label>' +
        '</div>';
    }

    function videoPage() {
      return '<div class="gs-rows">' +
        '<label class="gs-row"><span>' + L('全屏') + '</span><button class="ghost" id="optFull" type="button">切换全屏</button></label>' +
        '<label class="gs-row"><span>' + L('显示帧率') + '</span><select><option>关</option><option>开</option></select></label>' +
        '</div>';
    }

    function controlPage() {
      return '<div class="gs-rows"><p class="empty-note">本作为鼠标 / 触屏操作，暂无自定义键位。</p></div>';
    }

    function pageHtml() {
      if (tab === 'sound') { return soundPage(); }
      if (tab === 'video') { return videoPage(); }
      if (tab === 'control') { return controlPage(); }
      return langPage();
    }

    function L(zh) {
      var dict = window.DG_I18N && DG_I18N.dict;
      var lang = window.DG_Lang ? DG_Lang.get() : 'zh-Hans';
      var row = dict && dict[zh];
      return row && row[lang] ? row[lang] : zh;
    }

    function shell() {
      var tabs = [['sound', L('音效')], ['video', L('画面')], ['lang', L('语言')], ['control', L('控制')]];
      return '<div class="gs">' +
        '<div class="gs-tabs">' + tabs.map(function (t) {
          return '<button class="gs-tab' + (tab === t[0] ? ' is-on' : '') + '" type="button" data-tab="' + t[0] + '">' + t[1] + '</button>';
        }).join('') + '</div>' +
        '<div class="gs-body" id="gsBody">' + pageHtml() + '</div></div>';
    }

    modal('设置', shell(), function (body) {
    function bind() {
        $$('[data-tab]', body).forEach(function (b) {
          b.addEventListener('click', function () {
            tab = b.dataset.tab;
            sfx('click');
            body.innerHTML = shell();
            bind();
          });
        });
        $$('[data-lang]', body).forEach(function (b) {
          b.addEventListener('click', function () {
            if (window.DG_Lang) { DG_Lang.set(b.dataset.lang); }
            sfx('right');
            body.innerHTML = shell();
            bind();
          });
        });
        var s = $('#optSound', body);
        var m = $('#optMusic', body);
        var v = $('#optVolume', body);
        if (s) {
          s.value = st.sound ? '1' : '0';
          s.addEventListener('change', function () { if (window.DG_Sound) { window.DG_Sound.setSound(s.value === '1'); } sfx('click'); });
        }
        if (m) {
          m.value = st.music ? '1' : '0';
          m.addEventListener('change', function () { if (window.DG_Sound) { window.DG_Sound.setMusic(m.value === '1'); } sfx('click'); });
        }
        if (v) {
          v.value = String(Math.round(st.volume * 100));
          v.addEventListener('input', function () { if (window.DG_Sound) { window.DG_Sound.setVolume(v.value / 100); } });
        }
        var test = $('#testSfx', body);
        if (test) { test.addEventListener('click', function () { sfx('right'); }); }
        var full = $('#optFull', body);
        if (full) {
          full.addEventListener('click', function () {
            if (!document.fullscreenElement) { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
            else { document.exitFullscreen && document.exitFullscreen(); }
          });
        }
      }
      bind();
    });
  }

  function openProfile() {
    var grid = '<div class="picker-grid" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">' +
      AVA.map(function (a) { return '<button class="picker-item" data-ava="' + a + '" style="text-align:center"><img src="' + a + '" style="width:56px;height:56px;border-radius:50%"></button>'; }).join('') + '</div>';
    modal('个人资料', grid, function (body) {
      $$('[data-ava]', body).forEach(function (b) {
        b.addEventListener('click', function () {
          $('.profile-chip img').src = b.dataset.ava;
          closeModal();
        });
      });
    });
  }

  function openCredits() {
    modal('制作团队', [
      '<p><b>你画我猜 / Draw &amp; Guess</b> — Acureus</p>',
      '<p class="empty-note">本网页版由反编译产物重建：素材、词库、界面文案均来自 Steam 版游戏文件，' +
      '代码为同机静态分析与重写。仅供个人学习研究。</p>',
      '<p class="empty-note">素材版权归 Acureus 所有。</p>'
    ].join(''));
  }

  function openJoin() {
    var url = (window.DG_Net && DG_Net.defaultUrl()) || 'ws://127.0.0.1:8787/ws';
    modal('加入游戏', [
      '<p class="empty-note">输入 4 位房间号即可加入；同一局域网自动连本机服务器。</p>',
      '<div class="join-row"><span>房间号</span><input id="joinCode" maxlength="6" placeholder="例如 8953" style="letter-spacing:3px"></div>' +
      '<div class="join-row"><span>昵称</span><input id="joinName" maxlength="12" value="' + myNickname() + '"></div>' +
      '<details class="join-advanced"><summary>服务器设置（一般不用改）</summary>' +
      '<div class="join-row"><span>服务器</span><input id="joinUrl" value="' + url + '"></div></details>' +
      '<div class="join-rooms"><div class="join-rooms-head"><b>可用房间</b><button class="page-btn" id="roomRefresh" type="button">刷新</button></div><div id="roomList" class="room-list">加载中…</div></div>' +
      '<div id="joinStatus" class="join-status"></div>'
    ].join(''), function () {
      var st = $('#joinStatus');
      DG_Net.on('welcome', function (state) {
        st.textContent = '已连接：房间 ' + state.room + '（' + state.players.length + ' 人）';
        CONFIG.roomCode = state.room;
        if (window.DG_CONFIG) { DG_CONFIG.roomCode = state.room; }
        renderNetRoster();
        closeModal();
        show('screenSetup');
        $('#lobbySummary').textContent = '房间 ' + state.room;
        var lb = document.getElementById('lbCode');
        if (lb) { lb.textContent = state.room; }
      });
      DG_Net.on('players', renderNetRoster);
      DG_Net.on('error', function (e) { st.textContent = '错误：' + (e.message || '连接失败'); });
      DG_Net.on('close', function () { st.textContent = '连接已断开'; });
    });
    function urlToHttp(u) {
      return String(u || '').replace(/^ws/, 'http').replace(/\/ws.*$/, '');
    }
    function refreshRooms() {
      var box = $('#roomList');
      if (!box) { return; }
      box.textContent = '加载中…';
      var base = urlToHttp(($('#joinUrl').value || '').trim());
      fetch(base + '/rooms').then(function (r) { return r.json(); }).then(function (list) {
        if (!Array.isArray(list) || !list.length) {
          box.innerHTML = '<p class="empty-note">当前没有可加入的房间</p>';
          return;
        }
        box.innerHTML = list.map(function (r) {
          return '<button class="room-item" type="button" data-room="' + r.code + '">' +
            '<b>房间 ' + r.code + '</b><span>' + r.players.length + ' 人 · ' + (r.players.join('、') || '空') + '</span>' +
            '<i>点击填入</i></button>';
        }).join('');
        $$('.room-item', box).forEach(function (b) {
          b.addEventListener('click', function () {
            $('#joinCode').value = b.dataset.room;
            sfx('click');
          });
        });
      }).catch(function () {
        box.innerHTML = '<p class="empty-note">无法获取房间列表：请确认服务器已启动、地址填写正确</p>';
      });
    }
    var row = document.createElement('div');
    row.className = 'join-actions';
    row.innerHTML = '<button class="primary" id="joinGo" type="button">加入房间</button>';
    $('#modalBody').appendChild(row);
    $('#joinGo').addEventListener('click', function () {
      var name = ($('#joinName').value || '玩家').trim();
      try { localStorage.setItem('dg_name', name); } catch (e) {}
      DG_Net.setUrl(($('#joinUrl').value || '').trim());
      DG_Net.join(($('#joinCode').value || '').trim(), name);
    });
    if ($('#roomRefresh')) { $('#roomRefresh').addEventListener('click', function () { sfx('click'); refreshRooms(); }); }
    refreshRooms();
  }

  function renderNetRoster() {
    var state = window.DG_Net && DG_Net.state;
    var box = $('#lobbyPlayers');
    if (!state || !state.connected || !box) { return; }
    box.hidden = false;
    box.innerHTML = state.players.map(function (p) {
      return '<div class="net-player' + (p.host ? ' is-host' : '') + '">' +
        '<b>' + p.name + '</b>' + (p.host ? '<i>房主</i>' : '') +
        '<span>' + (p.ready ? '已准备' : '未准备') + '</span></div>';
    }).join('');
  }

  // 权威名册来自服务器。只要当前不在正式对局中（大厅、创建设置页、茶绘等待画布），
  // 玩家离开/重进都应重建 S.players；否则茶绘中离队后重进的人不会出现在房主房间页。
  function syncLobbyAppPlayers(list) {
    if (!window.DG_App || typeof window.DG_App.setLobbyPlayers !== 'function') { return; }
    var all = Array.isArray(list) ? list : ((window.DG_Net && DG_Net.state.players) || []);
    var active = all.filter(function (p) { return !p.offline; });
    if (!active.length) { return; }
    var ns = window.DG_Net && DG_Net.state;
    var selfP = active.filter(function (p) { return ns && p.id === ns.id; })[0];
    var hostP = active.filter(function (p) { return p.host; })[0];
    window.DG_App.setLobbyPlayers(active.map(function (p) { return p.name; }), (selfP && selfP.name) || myNickname(), (hostP && hostP.name) || '');
    if (window.DG_App.setLobbyReady) { window.DG_App.setLobbyReady(all); }
  }

  function openExit() {
    modal('退出游戏', '<p>确定要退出到桌面吗？</p>', null);
    var btn = document.createElement('button');
    btn.className = 'primary';
    btn.style.marginTop = '12px';
    btn.textContent = '确认退出';
    btn.addEventListener('click', function () {
      closeModal();
      var veil = document.createElement('div');
      veil.style.cssText = 'position:fixed;inset:0;z-index:99;background:#0d0c0b;color:#e8e2d6;display:grid;place-items:center;font:700 20px/1.6 "PingFang SC","Microsoft YaHei",sans-serif;text-align:center;';
      veil.innerHTML = '<div><div style="font-size:34px;margin-bottom:10px">已退出</div>' +
        '<div style="font-weight:500;opacity:.75">网页版无法关闭窗口，请直接关掉标签页。</div>' +
        '<button id="veilBack" style="margin-top:22px;padding:12px 26px;border:none;border-radius:12px;background:#f0616b;color:#fff;font:inherit;cursor:pointer">回到主菜单</button></div>';
      document.body.appendChild(veil);
      veil.querySelector('#veilBack').addEventListener('click', function () {
        veil.remove();
        show('screenMenu');
      });
    });
    $('#modalBody').appendChild(btn);
  }

  function loungeActive() {
    var app = document.getElementById('app');
    var setup = document.getElementById('screenSetup');
    return !!(window.DG_App && DG_App.state && DG_App.state.mode === 'lounge' && app && app.getAttribute('aria-hidden') === 'false' && setup && setup.hidden);
  }
  function resetLoungeOverlays() {
    var chat = $('#chatPanel');
    if (chat) { chat.classList.remove('is-open'); }
    var btn = $('#loungeChatBtn');
    if (btn) { btn.setAttribute('aria-expanded', 'false'); }
    ['ltPlayersDialog', 'ltSaveDialog'].forEach(function (id) {
      var d = document.getElementById(id);
      if (d) { d.hidden = true; }
    });
  }
  function defaultLoungeSaveName() {
    var d = new Date();
    function two(n) { return String(n).padStart(2, '0'); }
    return '茶绘_' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) +
      '_' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
  }
  function openLoungeSaveDialog() {
    var dlg = $('#ltSaveDialog');
    var input = $('#ltSaveName');
    var msg = $('#ltSaveMsg');
    if (!dlg || !input) { toast('导出失败'); return; }
    input.value = defaultLoungeSaveName();
    if (msg) { msg.textContent = ''; }
    dlg.hidden = false;
    sfx('tab', { volume: 0.5 });
    setTimeout(function () { input.focus(); input.select(); }, 0);
  }
  function closeLoungeSaveDialog() {
    var dlg = $('#ltSaveDialog');
    if (dlg) { dlg.hidden = true; }
  }
  function loungeSaveName() {
    var input = $('#ltSaveName');
    return ((input && input.value) || '').trim() || defaultLoungeSaveName();
  }
  function saveLoungeToArtbook() {
    var msg = $('#ltSaveMsg');
    var name = loungeSaveName();
    var data = window.DG_App && DG_App.getLoungePngData ? DG_App.getLoungePngData() : '';
    if (!data || !window.DG_Artbook || !DG_Artbook.addDrawing) {
      if (msg) { msg.textContent = '保存失败'; }
      return;
    }
    var id = DG_Artbook.addDrawing(name, data);
    if (!id) {
      if (msg) { msg.textContent = '保存失败'; }
      return;
    }
    if (msg) { msg.textContent = '已保存到佳作簿'; }
    closeLoungeSaveDialog();
    toast('已保存到佳作簿');
    if (window.DG_Sound) { window.DG_Sound.play('right'); }
  }
  function requestEnterLounge() {
    if (loungeActive()) { return; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { DG_Net.broadcast({ type: 'loungeRequest' }); toast('已请房主开启茶绘'); return; }
    enterLoungeHost();
  }
  function enterLoungeHost() {
    if (CONFIG.mode !== 'lounge') { CONFIG.prevLoungeMode = CONFIG.mode; }
    CONFIG.mode = 'lounge';
    window.DG_CONFIG = window.DG_CONFIG || {};
    window.DG_CONFIG.mode = 'lounge';
    window.DG_CONFIG.rounds = 1;
    if (window.DG_Sound) { window.DG_Sound.stopMusic(); }
    resetLoungeOverlays();
    $('#startBtn').click();
    setTimeout(function () { var lc = document.querySelector('.lounge-bar .lb-chip'); if (lc && lc.childNodes.length) { lc.childNodes[0].nodeValue = '1 - 16 '; } }, 50);
  }
  function applyLobbyAfterLounge(cfg) {
    if (cfg) { Object.keys(cfg).forEach(function (k) { CONFIG[k] = cfg[k]; }); }
    if (window.DG_App && DG_App.quit) { DG_App.quit(); }
    resetLoungeOverlays();
    var app = document.getElementById('app');
    if (app) { app.classList.remove('is-lounge'); }
    show('screenSetup');
    inGame(false);
    if (window.DG_Net && DG_Net.state.connected) { syncLobbyAppPlayers(DG_Net.state.players); }
    renderLobby();
    updateLobbyButtons();
    if ($('#tabRoom')) { $('#tabRoom').classList.add('is-on'); }
    if ($('#tabLounge')) { $('#tabLounge').classList.remove('is-on'); }
  }
  function requestExitLounge() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { DG_Net.broadcast({ type: 'loungeExitRequest' }); toast('已请房主切回房间'); return; }
    exitLoungeHost();
  }
  function exitLoungeHost() {
    var prev = CONFIG.prevLoungeMode || 'guess';
    CONFIG.mode = prev;
    window.DG_CONFIG = window.DG_CONFIG || {};
    window.DG_CONFIG.mode = prev;
    var cfg = lobbyConfigPayload();
    if (window.DG_Net && DG_Net.state.connected) { DG_Net.broadcast({ type: 'loungeExit', config: cfg }); }
    applyLobbyAfterLounge(cfg);
  }

  function bindLounge() {
    if ($('#tabLounge')) {
      $('#tabLounge').addEventListener('click', function () {
        sfx('tab');
        requestEnterLounge();
      });
    }
    if ($('#ltLounge')) {
      $('#ltLounge').addEventListener('click', function () { sfx('tab'); requestEnterLounge(); });
    }
    if ($('#ltPlayers')) {
      $('#ltPlayers').addEventListener('click', function () {
        var box = $('#ltPlayersList'); if (!box) { return; }
        box.textContent = '';
        (DG_Net.state.players || []).forEach(function (p) {
          var row = document.createElement('div'); row.className = 'lt-player-row';
          row.textContent = p.name + (p.host ? ' （房主）' : '') + (p.offline ? ' （掉线）' : '');
          box.appendChild(row);
        });
        var dlg = $('#ltPlayersDialog'); if (dlg) { dlg.hidden = false; }
      });
    }
    if ($('#ltPlayersClose')) { $('#ltPlayersClose').addEventListener('click', function () { var d = $('#ltPlayersDialog'); if (d) { d.hidden = true; } }); }
    if ($('#ltExport')) {
      $('#ltExport').addEventListener('click', function () {
        openLoungeSaveDialog();
      });
    }
    if ($('#ltSaveClose')) { $('#ltSaveClose').addEventListener('click', closeLoungeSaveDialog); }
    if ($('#ltSaveDialog')) {
      $('#ltSaveDialog').addEventListener('click', function (ev) {
        if (ev.target === this) { closeLoungeSaveDialog(); }
      });
    }
    if ($('#ltSaveSketchbook')) { $('#ltSaveSketchbook').addEventListener('click', saveLoungeToArtbook); }
    if ($('#ltSavePng')) {
      $('#ltSavePng').addEventListener('click', function () {
        var ok = window.DG_App && DG_App.exportLoungePng && DG_App.exportLoungePng(loungeSaveName());
        var msg = $('#ltSaveMsg');
        if (msg) { msg.textContent = ok ? '已导出 PNG' : '导出失败'; }
      });
    }
    if ($('#ltSaveSvg')) {
      $('#ltSaveSvg').addEventListener('click', function () {
        var ok = window.DG_App && DG_App.exportLoungeSvg && DG_App.exportLoungeSvg(loungeSaveName());
        var msg = $('#ltSaveMsg');
        if (msg) { msg.textContent = ok ? '已导出 SVG' : '导出失败'; }
      });
    }
    if ($('#ltSaveName')) {
      $('#ltSaveName').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); saveLoungeToArtbook(); }
      });
    }
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') { return; }
      if ($('#ltSaveDialog') && !$('#ltSaveDialog').hidden) { closeLoungeSaveDialog(); }
      if ($('#ltPlayersDialog') && !$('#ltPlayersDialog').hidden) { $('#ltPlayersDialog').hidden = true; }
    });
    if ($('#ltRoom')) {
      $('#ltRoom').addEventListener('click', function () {
        sfx('click');
        requestExitLounge();
      });
    }
    if ($('#ltBack')) {
      $('#ltBack').addEventListener('click', function () {
        sfx('click');
        requestExitLounge();
      });
    }
    if ($('#ltLeave')) {
      $('#ltLeave').addEventListener('click', function () {
        sfx('click');
        if (window.DG_Net && DG_Net.state.connected) { DG_Net.leave(); }
        if (window.DG_App && window.DG_App.quit) { window.DG_App.quit(); }
        var ale = document.getElementById('app');
        if (ale) { ale.classList.remove('is-lounge'); }
        show('screenMenu');
        inGame(false);
      });
    }
    if ($('#ltLock')) {
      $('#ltLock').addEventListener('click', function () {
        if (window.DG_Net && DG_Net.state.connected && !DG_Net.state.isHost) { return; }
        CONFIG.locked = !CONFIG.locked;
        sfx('toggle');
        if (window.DG_Net && DG_Net.state.connected) { DG_Net.broadcast({ type: 'lock', locked: CONFIG.locked }); }
        $('#ltLock img').src = CONFIG.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png';
      });
    }
    if ($('#ltCode')) {
      $('#ltCode').addEventListener('click', copyRoomCode);
    }
    if ($('#loungeChatBtn')) {
      $('#loungeChatBtn').addEventListener('click', function () {
        var chat = $('#chatPanel');
        var open = !!(chat && chat.classList.toggle('is-open'));
        this.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          setTimeout(function () { var inp = $('#hudChatInput'); if (inp) { inp.focus(); } }, 200);
        }
        sfx('tab', { volume: 0.5 });
      });
    }
    if ($('#loungeUndo')) {
      $('#loungeUndo').addEventListener('click', function () { $('#undoBtn').click(); });
    }
    if ($('#loungeClear')) {
      $('#loungeClear').addEventListener('click', function () { $('#clearBtn').click(); });
    }
  }

  /* ------------------------------------------------------------------ 绑定 */
  function bind() {
    $$('[data-menu]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var action = btn.dataset.menu;
        sfx(action === 'exit' ? 'toggle' : 'click');
        if (action === 'create') { openCreate(); }
        else if (action === 'join') { openJoin(); }
        else if (action === 'gallery' && window.DG_Gallery) { window.DG_Gallery.open('gallery'); }
        else if (action === 'collection' && window.DG_Collection) { window.DG_Collection.open(); }
        else if (action === 'gallery') { openGallery('画廊'); }
        else if (action === 'collection') { openGallery('收藏簿'); }
        else if (action === 'artbook' && window.DG_Artbook) { window.DG_Artbook.open(); }
        else if (action === 'artbook') { openGallery('佳作簿'); }
        else if (action === 'wordlists') { openWordlistPicker(); }
        else if (action === 'rank' && window.DG_Pages && window.DG_Pages.rank) { window.DG_Pages.rank(); }
        else if (action === 'friends') { openFriends(); }
        else if (action === 'activity' && window.DG_Pages) { window.DG_Pages.activity(); }
        else if (action === 'activity') { openActivity(); }
        else if (action === 'settings' && window.DG_Pages) { window.DG_Pages.settings(); }
        else if (action === 'settings') { openGameSettings(); }
        else if (action === 'profile' && window.DG_Pages && window.DG_Pages.profile) { window.DG_Pages.profile(); }
        else if (action === 'profile') { openProfile(); }
        else if (action === 'credits') { openCredits(); }
        else if (action === 'exit') { openExit(); }
      });
    });

    $('#modalClose').addEventListener('click', function () { sfx('click'); closeModal(); });
    if ($('#fpClose')) { $('#fpClose').addEventListener('click', closeFriends); }
    if ($('#inviteBtn')) { $('#inviteBtn').addEventListener('click', openInvite); }
    if ($('#fpAdd')) {
      $('#fpAdd').addEventListener('click', function () {
        sfx('click');
        modal('添加好友', '<p class="empty-note">好友系统未接入：局域网模式下，房间内的玩家会显示在好友面板，可在此邀请。</p>');
      });
    }
    $('#modal').addEventListener('click', function (ev) { if (ev.target === $('#modal')) { closeModal(); } });

    $('#createConfirm').addEventListener('click', function () { sfx('right'); applyConfig(); });
    $('#createCancel').addEventListener('click', function () { sfx('click'); show('screenMenu'); });
    $('#floaterOpts').addEventListener('click', function () { openGameSettings(); });
    $('#floaterHelp').addEventListener('click', function () {
      modal('玩法说明', '<p>接龙：每人画上一张的猜词，传给下一位继续猜。<br>竞猜：一人画，其他人抢答。<br>本网页版以「竞猜」规则运行，其余模式界面已还原。</p>');
    });




    if ($('#lobbyBack')) {
      $('#lobbyBack').addEventListener('click', function () { sfx('click'); if (window.DG_Net && DG_Net.state.connected) { DG_Net.leave(); } show('screenMenu'); inGame(false); });
    }
    if ($('#leaveBtn')) {
      $('#leaveBtn').addEventListener('click', function () { sfx('click'); if (window.DG_Net && DG_Net.state.connected) { DG_Net.leave(); } show('screenMenu'); inGame(false); });
    }
    if ($('#lockBtn')) {
      $('#lockBtn').addEventListener('click', function () {
        if (window.DG_Net && DG_Net.state.connected && !DG_Net.state.isHost) { return; }
        CONFIG.locked = !CONFIG.locked;
        sfx('toggle');
        if (window.DG_Net && DG_Net.state.connected) { DG_Net.broadcast({ type: 'lock', locked: CONFIG.locked }); }
        $('#lockIcon').src = CONFIG.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png';
        lobbyLine(CONFIG.locked ? '房间已上锁，只有房间码能加入' : '房间已解锁');
      });
    }
    if ($('#lbCodeBtn')) {
      $('#lbCodeBtn').addEventListener('click', copyRoomCode);
    }
    if ($('#tabRoom')) {
      $('#tabRoom').addEventListener('click', function () {
        if (CONFIG.mode === 'lounge') { CONFIG.mode = 'guess'; }
        $('#tabRoom').classList.add('is-on');
        $('#tabLounge').classList.remove('is-on');
        sfx('tab');
        renderLobby();
      });
    }
    if ($('#tabLounge')) {
      $('#tabLounge').addEventListener('click', function () { sfx('tab'); requestEnterLounge(); });
    }
    if ($('#lbRows')) {
      $('#lbRows').style.cursor = 'pointer';
      $('#lbRows').title = '房主点击修改房间设置';
      $('#lbRows').addEventListener('click', function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('button')) { return; }
        var nn = window.DG_Net && DG_Net.state;
        if (nn && nn.connected && !nn.isHost) { toast('只有房主可以修改房间设置'); return; }
        buildModeStrip(); renderSettings(); show('screenCreate'); inGame(false);
      });
    }
    if ($('#lobbyChatForm')) {
      $('#lobbyChatForm').addEventListener('submit', function (ev) { ev.preventDefault(); lobbySay(); });
    }
    if ($('#lobbyReady')) {
      $('#lobbyReady').addEventListener('click', function () {
        sfx('right');
        if (window.DG_Net && DG_Net.state.connected) {
          var me = DG_Net.state.players.filter(function (p) { return p.id === DG_Net.state.id; })[0];
          DG_Net.ready(!(me && me.ready));
          setTimeout(updateLobbyButtons, 250);
          return;
        }
        inGame(true);
        $('#screenSetup').hidden = true;
        $('#startBtn').click();
      });
    }
    if (window.DG_Net) {
      DG_Net.on('welcome', function (st) {
        var selfP = (st.players || []).filter(function (p) { return p.id === st.id; })[0];
        if (selfP && selfP.name) { try { localStorage.setItem('dg_name', selfP.name); } catch (e) {} }
        CONFIG.roomCode = st.room;
        if (window.DG_CONFIG) { DG_CONFIG.roomCode = st.room; }
        if (window.DG_App && DG_App.setLobbyPlayers) {
          var hostName = (st.players.filter(function (p) { return p.host; })[0] || {}).name || '';
          DG_App.setLobbyPlayers(st.players.filter(function (p) { return !p.offline; }).map(function (p) { return p.name; }), myNickname(), hostName);
          if (DG_App.setLobbyReady) { DG_App.setLobbyReady(st.players); }
          if (DG_App.broadcastMyAvatar) { setTimeout(DG_App.broadcastMyAvatar, 120); }
        }
        var logEl = document.getElementById('lobbyLog');
        if (logEl) { logEl.innerHTML = ''; }
        lobbyLine('房间 ' + st.room + ' 已连接 · 把房号 ' + st.room + ' 发给朋友');
        ['lbCode', 'ltCode', 'lobbySummary'].forEach(function (id) {
          var el = document.getElementById(id);
          if (!el) { return; }
          if (id === 'lobbySummary') { el.textContent = '房间 ' + st.room; }
          else { el.textContent = st.room; }
        });
        renderNetRoster();
        updateLobbyButtons();
        try { sessionStorage.setItem('dg_rejoin', JSON.stringify({ url: DG_Net.state.url || '', id: st.id, room: st.room })); } catch (e) {}
        if (window.__rejoining) {
          window.__rejoining = false;
          if (st.inGame && window.DG_App && DG_App.beginReconnect) {
            DG_App.beginReconnect();
          } else {
            show('screenSetup'); inGame(false); renderLobby(); updateLobbyButtons();
            toast('已重新连接房间 ' + st.room);
          }
        }
      });
      DG_Net.on('kicked', function (d) {
        try { DG_Net.leave(); } catch (e) {}
        show('screenMenu'); inGame(false);
        toast((d && d.message) || '你已被房主移出房间');
      });
      DG_Net.on('error', function (e) {
        if (window.__rejoining) { window.__rejoining = false; toast((e && e.message) || '重连失败'); try { sessionStorage.removeItem('dg_rejoin'); } catch (x) {} }
        var el = document.getElementById('lobbySummary');
        if (el && !DG_Net.state.connected) { el.textContent = '本地模式（未连接服务器）'; }
      });
      DG_Net.on('players', function (list) {
        renderNetRoster(list);
        updateLobbyButtons();
        var setupForRoster = document.getElementById('screenSetup');
        var appForRoster = document.getElementById('app');
        var inLoungeRoster = window.DG_App && DG_App.state && DG_App.state.mode === 'lounge';
        var appHiddenForRoster = appForRoster && appForRoster.getAttribute('aria-hidden') !== 'false';
        if (window.DG_App && DG_App.setLobbyPlayers && ((setupForRoster && !setupForRoster.hidden) || inLoungeRoster || appHiddenForRoster)) {
          syncLobbyAppPlayers(list);
          if (DG_App.broadcastMyAvatar) { setTimeout(DG_App.broadcastMyAvatar, 120); }
        } else if (window.DG_App && DG_App.handleOfflinePlayers) {
          DG_App.handleOfflinePlayers(list);
        }
        if (DG_Net.state.isHost) {
          DG_Net.broadcast({ type: 'roomConfig', config: lobbyConfigPayload() });
        }
      });
      DG_Net.on('roomConfig', function (d) { applyRemoteConfig(d && d.config ? d.config : d); });
      DG_Net.on('loungeRequest', function () { if (DG_Net.state.isHost) { enterLoungeHost(); } });
      DG_Net.on('loungeExitRequest', function () { if (DG_Net.state.isHost) { exitLoungeHost(); } });
      DG_Net.on('loungeExit', function (d) { applyLobbyAfterLounge(d && d.config); });
      DG_Net.on('lock', function (d) {
        if (!d) { return; }
        CONFIG.locked = !!d.locked;
        if ($('#lockIcon')) { $('#lockIcon').src = CONFIG.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png'; }
        if ($('#ltLock img')) { $('#ltLock img').src = CONFIG.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png'; }
        lobbyLine(CONFIG.locked ? '房主已上锁房间' : '房主已解锁房间');
      });
      DG_Net.on('chat', function (d, env) {
        if (!d || !d.text) { return; }
        var lg = document.getElementById('lobbyLog');
        if (!lg) { return; }
        var ln = document.createElement('div');
        ln.className = 'lb-line';
        var bb = document.createElement('b');
        bb.textContent = ((env && env.name) || d.name || '玩家') + '：';
        ln.appendChild(bb);
        ln.appendChild(document.createTextNode(d.text));
        lg.appendChild(ln);
        lg.scrollTop = lg.scrollHeight;
      });
      DG_Net.on('host', function (d) {
        if (d && d.config) { applyRemoteConfig(d.config); }
        updateLobbyButtons(); renderNetRoster();
        if (d && d.id) { lobbyLine('房主已变更，新房主接管房间'); }
        var setupEl2 = document.getElementById('screenSetup');
        if (window.DG_App && DG_App.setLobbyPlayers && setupEl2 && !setupEl2.hidden) {
          var hn = (DG_Net.state.players.filter(function (p) { return p.id === DG_Net.state.hostId; })[0] || {}).name || '';
          DG_App.setLobbyPlayers(DG_Net.state.players.filter(function (p) { return !p.offline; }).map(function (p) { return p.name; }), myNickname(), hn);
        }
      });
      DG_Net.on('start', function (data) {
        if (data && data.config && data.config.mode === 'lounge') { var lcx = document.querySelector('.lounge-bar .lb-chip'); if (lcx && lcx.childNodes.length) { lcx.childNodes[0].nodeValue = '1 - 16 '; } }
        if (window.DG_App && DG_App.startNet) { DG_App.startNet(data.config || {}, data.players || []); }
      });
    }
    if ($('#lobbyStart')) {
      $('#lobbyStart').addEventListener('click', function () {
        sfx('right');
        $('#startBtn').click();
      });
    }
    $('#startBtn').addEventListener('click', function () {
      sfx('right');
      var online = window.DG_Net && DG_Net.state.connected;
      var startPlayers = null;
      if (online) {
        var mm = MODES.filter(function (x) { return x.id === CONFIG.mode; })[0] || {};
        var need = mm.min || 1;
        var activeCount = DG_Net.state.players.filter(function (p) { return !p.offline; }).length;
        if (activeCount < need) {
          toast('此模式至少需要 ' + need + ' 人（当前在线 ' + activeCount + ' 人）');
          return;
        }
      }
      if (online) {
        if (!DG_Net.state.isHost) { return; }
        syncLobbySummary();
        startPlayers = DG_Net.state.players.filter(function (p) { return !p.offline; }).map(function (p) { return { name: p.name }; });
        DG_Net.broadcast({
          type: 'start',
          config: window.DG_CONFIG || {},
          players: startPlayers
        });
      }
      if (window.DG_Sound) { window.DG_Sound.stopMusic(); }
      // 旧代码由 app.js 先于本处理器直接监听 #startBtn，导致模式人数校验还没跑，
      // 房主就已经本地 startGame()（客机收不到 start）。现在统一在 menu 校验通过后启动：
      // 房主本地调用 startNet，客机由 DG_Net.on('start') 调用 startNet。
      if (window.DG_App && DG_App.startNet) {
        DG_App.startNet(window.DG_CONFIG || {}, startPlayers);
      }
      inGame(true);
      $('#screenSetup').hidden = true;
    });
    $('#backToMenuBtn').addEventListener('click', function () {
      if (window.DG_Net && DG_Net.state.connected) { DG_Net.leave(); }
      show('screenMenu');
      inGame(false);
    });
    $('#toMenuBtn').addEventListener('click', function () {
      sfx('click');
      var ns = window.DG_Net && DG_Net.state;
      var online = !!(ns && ns.connected);
      var isHost = online && ns.isHost;
      var note = online
        ? (isHost
          ? '“返回等候房间”会结束本局并通知所有玩家；“退出到主菜单”会离开房间。'
          : '退出后将离开房间，且无法重新连接本局。')
        : '当前对局进度会丢失。';
      modal('退出游戏',
        '<p class="empty-note">确定要退出当前对局吗？</p>' +
        '<p class="empty-note">' + note + '</p>' +
        '<div class="leave-actions" id="leaveActions"></div>', function (body) {
        var box = $('#leaveActions', body);
        function addAction(label, cls, fn) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = cls; b.textContent = label;
          b.addEventListener('click', fn);
          box.appendChild(b);
        }
        if (isHost) {
          addAction('返回等候房间', 'ghost', function () {
            closeModal();
            if (window.DG_Net && DG_Net.state.connected) {
              DG_Net.broadcast({ type: 'abortLobby', reason: '房主结束了本局，返回房间' });
            }
            if (window.DG_App && window.DG_App.quit) { window.DG_App.quit(); }
            try {
              window.dispatchEvent(new CustomEvent('dg-abort-lobby', { detail: { msg: '房主结束了本局，返回房间' } }));
            } catch (e) {}
          });
        }
        addAction('退出到主菜单', 'primary', function () {
          closeModal();
          if (window.DG_Net && DG_Net.state.connected) { DG_Net.leave(); }
          if (window.DG_App && window.DG_App.quit) { window.DG_App.quit(); }
          show('screenMenu');
          inGame(false);
        });
        addAction('取消', 'ghost', function () { sfx('click'); closeModal(); });
      });
    });
    $('#soundBtn').addEventListener('click', function () {
      if (!window.DG_Sound) { return; }
      var on = window.DG_Sound.toggleMute();
      $('#soundIcon').src = on ? 'assets/ui/mute-off.png' : 'assets/ui/mute-on.png';
      $('#soundBtn').title = on ? '音效：开' : '音效：关';
    });
    $('#backSetupBtn').addEventListener('click', function () {
      sfx('click');
      if (window.DG_Net && DG_Net.state.connected) {
        DG_Net.broadcast({ type: 'abortLobby', reason: '本局结束，返回等候房间' });
      }
      if (window.DG_App && window.DG_App.quit) { window.DG_App.quit(); }
      try {
        window.dispatchEvent(new CustomEvent('dg-abort-lobby', { detail: { msg: '本局结束，返回等候房间' } }));
      } catch (e) {}
    });
    if ($('#endingMenuBtn')) {
      $('#endingMenuBtn').addEventListener('click', function () {
        sfx('click');
        if (window.DG_App && window.DG_App.quit) { window.DG_App.quit(); }
        show('screenMenu');
        inGame(false);
      });
    }

    document.addEventListener('mouseover', function (ev) {
      var hit = ev.target && ev.target.closest ? ev.target.closest('button, .dot, .picker-item, .mode-card') : null;
      if (hit && window.DG_Sound) { window.DG_Sound.hover(); }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        if (!$('#modal').hidden) { closeModal(); return; }
        if (!$('#screenCreate').hidden) { show('screenMenu'); }
      }
    });

    window.addEventListener('resize', fit);
  }

  /* -------------------------------------------------------------------- 启动 */
  // 全局兜底：任何滑条圆点点击都直接改配置（避免局部绑定失效）
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('.srow .dot') : null;
    if (!b) { return; }
    var row = b.closest('.srow');
    var key = row && row.dataset ? row.dataset.key : null;
    var cfg = key && SLIDERS[key];
    if (!cfg) { return; }
    var i = Number(b.dataset.idx);
    if (!isFinite(i)) { return; }
    if (key === 'pixelGrain') {
      CONFIG.pixelGrain = i;
    } else if (key === 'drawTime' || key === 'guessTime' || key === 'comicPickTime') {
      CONFIG.customTime[key] = false;
      CONFIG[key] = cfg.values[i];
    } else {
      CONFIG[key] = cfg.values[i];
    }
    CONFIG.idx[key] = i;
    renderSettings();
    try { syncLobbySummary(); } catch (e) {}
    try { sfx('slider'); } catch (e) {}
  }, true);

  // 捕获阶段拦截齿轮按钮，避免被页面路由抢先打开旧设置页
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-menu="settings"]') : null;
    if (!b) { return; }
    ev.preventDefault();
    ev.stopPropagation();
    openGameSettings();
  }, true);
  window.DG_SETTINGS_CAPTURE = true;

  window.DG_openSettings = openGameSettings;

  window.addEventListener('dg-abort-lobby', function (ev) {
    var fin = document.getElementById('screenFinal');
    if (fin) { fin.hidden = true; }
    show('screenSetup');
    if (window.DG_App && DG_App.setLobbyPlayers && DG_Net.state.players && DG_Net.state.players.length) {
      var hn = (DG_Net.state.players.filter(function (p) { return p.id === DG_Net.state.hostId; })[0] || {}).name || '';
      DG_App.setLobbyPlayers(DG_Net.state.players.filter(function (p) { return !p.offline; }).map(function (p) { return p.name; }), myNickname(), hn);
    }
    renderLobby(); updateLobbyButtons(); inGame(false);
    if (ev && ev.detail && ev.detail.msg) { lobbyLine(ev.detail.msg); toast(ev.detail.msg); }
  });

  function updateMenuAvatar() {
    var img = document.querySelector('.profile-chip img');
    if (!img) { return; }
    var cur = 'splash-al4n';
    try {
      var st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {};
      cur = st.current || cur;
    } catch (e) {}
    var name = String(cur).replace(/^(full|splash)-/, '');
    var head = 'assets/avatars/avt_' + name + '_basic_head.png';
    var splash = 'assets/ui/' + cur + '.png';
    img.onerror = function () {
      if (this.getAttribute('src').indexOf('/ui/') === -1) { this.onerror = null; this.src = splash; }
      else { this.onerror = null; this.src = 'assets/avatars/avt_al4n_basic_head.png'; }
    };
    img.src = head;
  }
  window.addEventListener('dg-skin-changed', updateMenuAvatar);
  setTimeout(updateMenuAvatar, 500);

  (function tryReconnect() {
    try {
      var j = JSON.parse(sessionStorage.getItem('dg_rejoin') || 'null');
      if (j && j.room && j.id && window.DG_Net) {
        window.__rejoining = true;
        if (j.url) { DG_Net.setUrl(j.url); }
        DG_Net.rejoin(j.id, j.room);
      }
    } catch (e) {}
  })();

  window.DG_Menu = {
    openLobby: function () { renderLobby(); show('screenSetup'); inGame(false); },
    toast: toast
  };

  fit();
  bind();
  bindTopic();
  bindLounge();
  syncLobbySummary();
  show('screenMenu');
  if (window.DG_Sound) { window.DG_Sound.music(); }
  window.DG_MENU = { openCreate: openCreate, openGallery: openGallery, config: CONFIG };
})();
