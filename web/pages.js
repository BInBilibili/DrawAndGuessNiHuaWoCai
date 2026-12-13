/* 设置页 / 活动页（整页） */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var SETTINGS = { tab: 'sound', fps: false, fullscreen: false, quality: 'high', lang: 'zh' };
  var LANGS = [
    ['zh', '简体中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'],
    ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'], ['it', 'Italiano'],
    ['po', 'Polski'], ['ru', 'Русский'], ['br', 'Português']
  ];
  var KEYS = [
    ['画笔', 'B'], ['橡皮', 'E'], ['填充', 'F'], ['撤销', 'Z'], ['清空', 'C'], ['偷看', 'P']
  ];

  function sfx(name, opts) { if (window.DG_Sound) { window.DG_Sound.play(name, opts); } }

  function fit() {
    var s = Math.min(window.innerWidth / 1694, window.innerHeight / 936);
    document.documentElement.style.setProperty('--page-scale', s);
  }

  function close(id) {
    var el = document.getElementById(id);
    if (el) { el.hidden = true; }
    sfx('click');
  }

  /* ------------------------------------------------------------------ 设置 */
  function switchRow(label, checked, onChange) {
    var row = document.createElement('label');
    row.className = 'set-row';
    var span = document.createElement('span');
    span.textContent = label;
    var sw = document.createElement('i');
    sw.className = 'switch' + (checked ? ' is-on' : '');
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'sr-only';
    input.checked = checked;
    input.addEventListener('change', function () {
      sw.classList.toggle('is-on', input.checked);
      onChange(input.checked);
      sfx('toggle');
    });
    row.appendChild(span);
    row.appendChild(input);
    row.appendChild(sw);
    return row;
  }

  function selectRow(label, value, options, onChange) {
    var line = document.createElement('div');
    line.className = 'set-row';
    var span = document.createElement('span');
    span.textContent = label;
    var sel = document.createElement('select');
    options.forEach(function (o) {
      var opt = document.createElement('option');
      opt.value = o[0];
      opt.textContent = o[1];
      if (o[0] === value) { opt.selected = true; }
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { onChange(sel.value); sfx('click'); });
    line.appendChild(span);
    line.appendChild(sel);
    return line;
  }

  function renderSound(body) {
    var st = window.DG_Sound ? window.DG_Sound.state : { sound: true, music: true, volume: 0.8 };

    var volRow = document.createElement('div');
    volRow.className = 'set-row';
    var volLabel = document.createElement('span');
    volLabel.textContent = '主音量';
    var range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.value = String(Math.round(st.volume * 100));
    range.className = 'set-range';
    var out = document.createElement('b');
    out.textContent = range.value;
    range.addEventListener('input', function () {
      if (window.DG_Sound) { window.DG_Sound.setVolume(range.value / 100); }
      out.textContent = range.value;
    });
    range.addEventListener('change', function () { sfx('click'); });
    volRow.appendChild(volLabel);
    volRow.appendChild(range);
    volRow.appendChild(out);
    body.appendChild(volRow);

    body.appendChild(switchRow('音效', st.sound, function (on) { if (window.DG_Sound) { window.DG_Sound.setSound(on); } }));
    body.appendChild(switchRow('背景音乐', st.music, function (on) { if (window.DG_Sound) { window.DG_Sound.setMusic(on); } }));

    var test = document.createElement('button');
    test.type = 'button';
    test.className = 'page-btn';
    test.textContent = '试听界面音';
    test.addEventListener('click', function () { sfx('right'); });
    body.appendChild(test);
  }

  function renderVideo(body) {
    body.appendChild(switchRow('显示帧率', SETTINGS.fps, function (on) { SETTINGS.fps = on; }));
    body.appendChild(switchRow('全屏', SETTINGS.fullscreen, function (on) {
      SETTINGS.fullscreen = on;
      if (on) {
        var el = document.documentElement;
        if (el.requestFullscreen) { el.requestFullscreen().catch(function () {}); }
      } else if (document.exitFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(function () {});
      }
    }));
    body.appendChild(selectRow('画质', SETTINGS.quality, [['low', '低'], ['mid', '中'], ['high', '高']], function (v) { SETTINGS.quality = v; }));
    var note = document.createElement('p');
    note.className = 'page-note';
    note.textContent = '网页版：画质与帧率显示为界面还原，实际由浏览器渲染。';
    body.appendChild(note);
  }

  function renderLang(body) {
    var grid = document.createElement('div');
    grid.className = 'lang-grid';
    LANGS.forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-item' + (SETTINGS.lang === pair[0] ? ' is-on' : '');
      b.innerHTML = '<img src="assets/ui/flag-' + pair[0] + '.png" alt=""><span>' + pair[1] + '</span>';
      b.addEventListener('click', function () {
        SETTINGS.lang = pair[0];
        renderSettings();
        sfx('tab');
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    var note = document.createElement('p');
    note.className = 'page-note';
    note.textContent = '界面文案取自游戏简中资源；切换语言目前只改选中状态。';
    body.appendChild(note);
  }

  function renderKeys(body) {
    var list = document.createElement('div');
    list.className = 'key-list';
    KEYS.forEach(function (pair) {
      var row = document.createElement('div');
      row.className = 'key-row';
      row.innerHTML = '<span>' + pair[0] + '</span><kbd>' + pair[1] + '</kbd>';
      list.appendChild(row);
    });
    body.appendChild(list);
    var note = document.createElement('p');
    note.className = 'page-note';
    note.textContent = '对局中随时可用；输入框聚焦时不触发。';
    body.appendChild(note);
  }

  function renderSettings() {
    $$('.page-nav-btn').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.stab === SETTINGS.tab);
    });
    var body = $('#settingsBody');
    body.innerHTML = '';
    if (SETTINGS.tab === 'sound') { renderSound(body); }
    else if (SETTINGS.tab === 'video') { renderVideo(body); }
    else if (SETTINGS.tab === 'lang') { renderLang(body); }
    else { renderKeys(body); }
  }

  /* ------------------------------------------------------------------ 活动 */
  function playStats() {
    try { return JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { return {}; }
  }

  function quests() {
    var st = playStats();
    return [
      { title: '本周主题：食物', desc: '累计完成 5 个回合', now: Math.min(st.rounds || 0, 5), need: 5, reward: '金币 ×50' },
      { title: '接力大师', desc: '在接龙模式里猜对 3 次', now: Math.min(st.chainCorrect || 0, 3), need: 3, reward: '头像框 · 冬日' },
      { title: '夜猫子', desc: '晚上 22 点后完成一局', now: Math.min(st.night || 0, 1), need: 1, reward: '称号 · 夜行' }
    ];
  }

  function renderActivity() {
    var list = $('#activityList');
    if (!list) { return; }
    list.innerHTML = '';
    quests().forEach(function (q) {
      var card = document.createElement('div');
      card.className = 'act-card';
      var pct = Math.min(100, Math.round(q.now / q.need * 100));
      card.innerHTML =
        '<img class="act-icon" src="assets/ui/trophy.png" alt="">' +
        '<div class="act-main"><b>' + q.title + '</b><span>' + q.desc + '</span>' +
        '<div class="act-bar"><i style="width:' + pct + '%"></i></div></div>' +
        '<div class="act-side"><span class="act-progress">' + q.now + '/' + q.need + '</span>' +
        '<span class="act-reward">' + q.reward + '</span>' +
        '<button class="page-btn act-claim" type="button"' + (pct < 100 ? ' disabled' : '') + '>' +
        (pct < 100 ? '进行中' : '领取') + '</button></div>';
      list.appendChild(card);
    });
  }

  /* ------------------------------------------------------------------ 打开 */
  function show(id) {
    fit();
    document.getElementById(id).hidden = false;
    sfx('woosh', { volume: 0.6 });
  }

  function openSettings() {
    renderSettings();
    show('screenSettings');
  }

  function openActivity() {
    renderActivity();
    show('screenActivity');
  }

  function bind() {
    $$('.page-nav-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        SETTINGS.tab = b.dataset.stab;
        sfx('tab');
        renderSettings();
      });
    });
    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { close(b.dataset.close); });
    });
    $$('[data-rtab]').forEach(function (b) {
      b.addEventListener('click', function () {
        RANK.tab = b.dataset.rtab;
        sfx('tab');
        renderRank();
      });
    });
    window.addEventListener('resize', fit);
    bindProfileExtras();
  }

  /* ---------------------------------------------------------------- 个人资料 */
  var PROFILE = { tab: 'profile', edit: false };

  function firstSeen() {
    var v = localStorage.getItem('dg_first_seen');
    if (!v) {
      v = new Date().toISOString().slice(0, 10);
      localStorage.setItem('dg_first_seen', v);
    }
    return v;
  }

  function currentAvatarArt() {
    var cur = 'splash-al4n';
    try {
      var st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {};
      cur = st.current || cur;
    } catch (e) {}
    return 'assets/ui/' + cur + '.png';
  }

  function profileData() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem('dg_profile') || '{}') || {}; } catch (e) { p = {}; }
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { st = {}; }
    return {
      games: Math.max(p.games || 0, st.games || 0),
      guesses: Math.max(p.guesses || 0, st.guesses || 0),
      correct: Math.max(p.correct || 0, st.correct || 0),
      strokes: Math.max(p.strokes || 0, st.strokes || 0),
      best: p.best || st.best || null,
      night: st.night || 0,
      summary: p.summary || '',
      visibility: p.visibility || 'public',
      stars: (function () {
        try {
          var g = JSON.parse(localStorage.getItem('dg_gallery') || '[]') || [];
          return g.filter(function (x) { return x.starred; }).length;
        } catch (e) { return 0; }
      })()
    };
  }

  function renderProfile() {
    var data = profileData();
    var level = 1 + Math.floor(data.games / 3);
    var name = '玩家1';
    if (window.DG_App && window.DG_App.state && window.DG_App.state.players[0]) {
      name = window.DG_App.state.players[0].name;
    }
    var root = $('#profileRoot');
    if (!root) { return; }

    var joined = firstSeen().split('-');
    var joinedTxt = joined.length === 3 ? (joined[0] + '/' + joined[1] + '/' + joined[2]) : firstSeen();
    var summary = data.summary || '';
    var badgeSlots = '';
    for (var i = 0; i < 8; i++) { badgeSlots += '<span class="prof-badge-slot"></span>'; }

    var mainProfile =
      '<h4 class="prof-sec">玩家概览</h4>' +
      '<div class="prof-summary' + (PROFILE.edit ? ' is-edit' : '') + '">' +
      (PROFILE.edit
        ? '<textarea id="profSummary" maxlength="240" placeholder="写点自我介绍…">' + summary + '</textarea>' +
          '<button class="prof-save" id="profSave" type="button">保存</button>'
        : '<p>' + (summary || '没有玩家概览') + '</p>') +
      '</div>' +
      '<h4 class="prof-sec">徽章</h4>' +
      '<div class="prof-badges">' + badgeSlots + '</div>' +
      '<h4 class="prof-sec">最爱画作</h4>' +
      '<div class="prof-fav"><p class="prof-empty">无最爱画作</p></div>';

    var mainBook =
      '<h4 class="prof-sec">画册</h4>' +
      '<div class="prof-fav prof-book">' +
      '<p class="prof-empty">' + (data.stars > 0 ? '收藏画册 ' + data.stars + ' 本' : '没有画册') + '</p>' +
      '<button class="prof-open-book" id="profOpenBook" type="button">打开佳作簿</button>' +
      '</div>';

    root.innerHTML =
      '<nav class="prof-tabs">' +
      '<button class="prof-tab' + (PROFILE.tab === 'profile' ? ' is-on' : '') + '" data-ptab="profile" type="button">个人资料</button>' +
      '<button class="prof-tab' + (PROFILE.tab === 'book' ? ' is-on' : '') + '" data-ptab="book" type="button">画册</button>' +
      '</nav>' +
      '<div class="prof-card">' +
      '<div class="prof-photo-wrap">' +
      '<button class="prof-ava" id="profAva" type="button" title="更换角色形象">' +
      '<img src="' + currentAvatarArt() + '" alt="">' +
      '<span class="prof-ava-hover"><img class="pah-mag" src="assets/ui/icon-search-blue.png" alt=""><img class="pah-slide" src="assets/ui/slider-blue.png" alt=""><i class="pah-dash"></i></span>' +
      '</button>' +
      '<button class="prof-trust" type="button" title="信任评分">?</button>' +
      '<span class="prof-namebar"><i class="prof-badge">' + level + '</i><b>' + name + '</b></span>' +
      '<button class="prof-change" id="profAva2" type="button" title="更换角色形象"></button>' +
      '</div>' +
      '<div class="prof-meta"><span>加入日期</span><b>' + joinedTxt + '</b></div>' +
      '<div class="prof-meta"><span>上次在线</span><b>今天</b></div>' +
      '<div class="prof-meta"><span>个人资料可见性：</span><b><i class="prof-globe">🌐</i>' + (data.visibility === 'private' ? '私密' : '公开') + '</b></div>' +
      '</div>' +
      '<div class="prof-main">' +
      (PROFILE.tab === 'profile' ? mainProfile : mainBook) +
      '</div>';

    $$('[data-ptab]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        PROFILE.tab = b.dataset.ptab;
        sfx('tab');
        renderProfile();
      });
    });
    ['profAva', 'profAva2'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) { return; }
      el.addEventListener('click', function () {
        sfx('click');
        if (window.DG_Collection && window.DG_Collection.openAvatarPicker) {
          window.DG_Collection.openAvatarPicker();
        }
      });
    });
    var save = document.getElementById('profSave');
    if (save) {
      save.addEventListener('click', function () {
        var box = document.getElementById('profSummary');
        var p = {};
        try { p = JSON.parse(localStorage.getItem('dg_profile') || '{}') || {}; } catch (e) { p = {}; }
        p.summary = box ? box.value : '';
        try { localStorage.setItem('dg_profile', JSON.stringify(p)); } catch (e) {}
        PROFILE.edit = false;
        sfx('right');
        renderProfile();
      });
    }
    var book = document.getElementById('profOpenBook');
    if (book) {
      book.addEventListener('click', function () {
        sfx('click');
        if (window.DG_Artbook && window.DG_Artbook.open) { window.DG_Artbook.open(); }
      });
    }
  }

  function bindProfileExtras() {
    var edit = document.getElementById('profEdit');
    if (!edit) { return; }
    edit.addEventListener('click', function () {
      PROFILE.edit = !PROFILE.edit;
      PROFILE.tab = 'profile';
      sfx('toggle');
      renderProfile();
    });
    window.addEventListener('dg-skin-changed', function () { PROFILE.tab = 'profile'; renderProfile(); });
  }

  /* ------------------------------------------------------------ 排行榜 / 任务 */
  var RANK = { tab: 'board', claimed: {} };
  var FAKE_BOARD = [
    ['AL4N 的猫', 'avt_al4n_basic_head', 4820, '钻石'],
    ['雨果', 'avt_theo_basic_head', 4310, '钻石'],
    ['小满', 'avt_mei_basic_head', 3980, '铂金'],
    ['老周', 'avt_lucian_basic_head', 3560, '铂金'],
    ['阿岚', 'avt_azrael_basic_head', 3120, '黄金'],
    ['米娅', 'avt_marina_basic_head', 2870, '黄金'],
    ['阿米尔', 'avt_hachi_basic_head', 2450, '黄金'],
    ['小林', 'avt_lyndel_basic_head', 2100, '白银'],
    ['柚子', 'avt_inx_basic_head', 1780, '白银'],
    ['阿豆', 'avt_tomoko_basic_head', 1450, '青铜']
  ];
  var DAILY = [
    { id: 'd1', title: '完成 1 局游戏', target: 1, field: 'games', reward: '金币 ×30' },
    { id: 'd2', title: '猜中 3 次', target: 3, field: 'correct', reward: '金币 ×60' },
    { id: 'd3', title: '完成 3 局游戏', target: 3, field: 'games', reward: '墨水 ×1' }
  ];

  function rankOf(games) {
    if (games >= 15) { return '钻石'; }
    if (games >= 10) { return '铂金'; }
    if (games >= 6) { return '黄金'; }
    if (games >= 3) { return '白银'; }
    return '青铜';
  }

  function rankBadge(rank) {
    var color = { '钻石': '#7ad0f5', '铂金': '#9fd9c7', '黄金': '#f2b01e', '白银': '#c9c9c9', '青铜': '#c98b5b' }[rank] || '#c9c9c9';
    return '<i class="rank-badge" style="background:' + color + '">' + rank + '</i>';
  }

  function renderRank() {
    var root = $('#rankRoot');
    if (!root) { return; }
    $$('.rank-tab').forEach(function (b) { b.classList.toggle('is-on', b.dataset.rtab === RANK.tab); });

    if (RANK.tab === 'board') {
      var pr = profileData();
      var mine = 12 * pr.games + 40 * pr.correct;
      var rows = FAKE_BOARD.map(function (r, i) {
        return { name: r[0], avatar: 'assets/avatars/' + r[1] + '.png', score: r[2], rank: r[3], rankNo: i + 1 };
      });
      rows.push({ name: '你', avatar: 'assets/avatars/avt_al4n_basic_head.png', score: mine, rank: rankOf(pr.games), rankNo: 0, me: true });
      rows.sort(function (a, b) { return b.score - a.score; });
      var html = rows.map(function (r, i) {
        var medal = i === 0 ? 'gold' : (i === 1 ? 'silver' : (i === 2 ? 'bronze' : null));
        return '<div class="rank-row' + (r.me ? ' is-me' : '') + (i < 3 ? ' is-top' : '') + '">' +
          '<span class="rank-no">' + (i + 1) + '</span>' +
          (medal ? '<img class="rank-medal" src="assets/ui/medal-' + medal + '.png" alt="">' : '<span class="rank-medal-holder"></span>') +
          '<img class="rank-avatar" src="' + r.avatar + '" alt="">' +
          '<span class="rank-name">' + r.name + '</span>' +
          rankBadge(r.rank) +
          '<span class="rank-score">' + r.score + '</span>' +
          '</div>';
      }).join('');
      root.innerHTML = '<div class="rank-list">' + html + '</div>' +
        '<p class="page-note">分数 = 局数 × 12 + 猜中次数 × 40；段位按总局数划分（青铜 &lt; 3 局 &lt; 白银 &lt; 6 &lt; 黄金 &lt; 10 &lt; 铂金 &lt; 15 &lt; 钻石）。</p>';
      return;
    }

    if (RANK.tab === 'br') {
      // BRLeaderboard：大逃杀按「吃鸡次数 → 淘汰数」排名
      var st = {};
      try { st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { st = {}; }
      var brRows = FAKE_BOARD.map(function (r, i) {
        return { name: r[0], avatar: 'assets/avatars/' + r[1] + '.png', wins: Math.max(0, 9 - i * 2), kills: Math.max(0, 26 - i * 3) };
      });
      brRows.push({ name: '你', avatar: 'assets/avatars/avt_al4n_basic_head.png', wins: st.brWins || 0, kills: st.brKills || 0, me: true });
      brRows.sort(function (a, b) { return (b.wins - a.wins) || (b.kills - a.kills); });
      var brHtml = brRows.map(function (r, i) {
        return '<div class="rank-row' + (r.me ? ' is-me' : '') + (i < 3 ? ' is-top' : '') + '">' +
          '<span class="rank-no">' + (i + 1) + '</span>' +
          '<span class="rank-medal-holder"></span>' +
          '<img class="rank-avatar" src="' + r.avatar + '" alt="">' +
          '<span class="rank-name">' + r.name + '</span>' +
          '<span class="rank-score">🍗 ' + r.wins + '</span>' +
          '<span class="rank-score">💀 ' + r.kills + '</span>' +
          '</div>';
      }).join('');
      root.innerHTML = '<div class="rank-list">' + brHtml + '</div>' +
        '<p class="page-note">大逃杀：先比吃鸡次数，再比淘汰数（原版 BRLeaderboard 同口径）。</p>';
      return;
    }

    // 任务
    var data = profileData();
    var claimed = RANK.claimed;
    var cards = DAILY.map(function (q) {
      var now = Math.min(q.target, data[q.field] || 0);
      var pct = Math.round(now / q.target * 100);
      var done = now >= q.target;
      var got = !!claimed[q.id];
      return '<div class="task-card">' +
        '<img src="assets/ui/trophy.png" alt="">' +
        '<div class="task-main"><b>' + q.title + '</b>' +
        '<div class="act-bar"><i style="width:' + pct + '%"></i></div>' +
        '<span class="task-progress">' + now + '/' + q.target + ' · ' + q.reward + '</span></div>' +
        '<button class="page-btn task-claim" type="button" data-task="' + q.id + '"' +
        (done && !got ? '' : ' disabled') + '>' + (got ? '已领取' : (done ? '领取' : '进行中')) + '</button>' +
        '</div>';
    }).join('');
    root.innerHTML = '<div class="task-list">' + cards + '</div>' +
      '<p class="page-note">任务进度来自本地战绩（每局结束累计）；领取后奖励记入钱包。</p>';

    $$('[data-task]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var q = DAILY.filter(function (x) { return x.id === b.dataset.task; })[0];
        if (!q || RANK.claimed[q.id]) { return; }
        RANK.claimed[q.id] = true;
        try { localStorage.setItem('dg_tasks', JSON.stringify(RANK.claimed)); } catch (e) {}
        if (/金币/.test(q.reward)) {
          try {
            var w = JSON.parse(localStorage.getItem('dg_wallet') || '{}') || {};
            w.coins = (w.coins || 800) + parseInt(q.reward.replace(/[^0-9]/g, ''), 10);
            localStorage.setItem('dg_wallet', JSON.stringify(w));
          } catch (e) {}
        }
        sfx('right');
        renderRank();
      });
    });
  }

  function openRank(tab) {
    RANK.tab = tab === 'tasks' ? 'tasks' : 'board';
    try { RANK.claimed = JSON.parse(localStorage.getItem('dg_tasks') || '{}') || {}; } catch (e) { RANK.claimed = {}; }
    renderRank();
    show('screenRank');
  }

  function openProfile() {
    renderProfile();
    show('screenProfile');
  }

  window.DG_Pages = { settings: openSettings, activity: openActivity, profile: openProfile, rank: openRank };
  if (document.getElementById('screenSettings')) { bind(); }
})();
