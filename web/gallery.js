/* 画廊：木质两层展示架 + 竖版画作卡（还原原版布局），并保留收藏 / 皮肤 / 商店 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var STORE = 'dg_gallery';
  var AUTHORS = ['阿岚', '雨果', '小满', '老周', '米娅', '阿米尔', '小林', '柚子'];
  var TITLES = ['深夜食堂的猫', '办公室的周一', '雨天的公交站', '山顶的信号塔', '火锅与月亮', '会飞的鲸鱼',
    '夏天的风扇', '迟到的早班车', '阳台的猫', '便利店关东煮', '楼下的樱花', '通宵的台灯',
    '海边的信号', '雪天的热可可'];

  var SKINS = [
    ['full-al4n', 'AL4N'], ['full-azrael', 'Azrael'], ['full-gustav', 'Gustav'],
    ['full-hachi', 'Hachi'], ['full-inx', 'Inx'], ['full-lucian', 'Lucian'],
    ['full-lyndel', 'Lyndel'], ['full-marina', 'Marina'], ['full-mei', 'Mei'],
    ['full-metissa', 'Metissa'], ['full-theo', 'Theo'], ['full-tomoko', 'Tomoko']
  ];
  var SHOP_SKINS = [
    ['full-lyndel', 'Lyndel', 320], ['full-marina', 'Marina', 480],
    ['full-mei', 'Mei', 320], ['full-metissa', 'Metissa', 620],
    ['full-theo', 'Theo', 320], ['full-tomoko', 'Tomoko', 480]
  ];
  var INKS = [
    ['金色墨', 120, '#f2b01e'], ['霓虹墨', 220, '#3fa9f5'],
    ['樱花墨', 320, '#f06292'], ['翡翠墨', 420, '#2ecc71']
  ];

  var state = { tab: 'gallery', sort: 'new', items: [] };

  function makeArt(title, seed) {
    var c = document.createElement('canvas');
    c.width = 360;
    c.height = 480;
    var x = c.getContext('2d');
    x.fillStyle = '#fffdf8';
    x.fillRect(0, 0, 360, 480);
    x.strokeStyle = 'rgba(63,143,208,.10)';
    for (var y = 24; y < 480; y += 28) {
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(360, y);
      x.stroke();
    }
    var hues = ['#e05555', '#3aa76d', '#f2b01e', '#3fa9f5', '#7c5cbf', '#e84393'];
    var col = hues[seed % hues.length];
    x.strokeStyle = col;
    x.lineWidth = 10;
    x.beginPath();
    x.arc(120 + (seed * 23) % 130, 170 + (seed * 31) % 90, 52 + (seed % 4) * 9, 0, Math.PI * 2);
    x.stroke();
    x.beginPath();
    x.moveTo(50, 380);
    x.quadraticCurveTo(180, 300 + (seed * 17) % 60, 320, 372);
    x.stroke();
    x.fillStyle = 'rgba(0,0,0,.35)';
    x.font = 'bold 17px "PingFang SC","Microsoft YaHei",sans-serif';
    x.fillText(title, 22, 448);
    return c.toDataURL('image/jpeg', 0.8);
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state.items)); } catch (e) {}
  }

  function ensureData() {
    try { state.items = JSON.parse(localStorage.getItem(STORE) || '[]') || []; } catch (e) { state.items = []; }
    // 补足到 14 张，保证两层架子都排满
    while (state.items.length < 14) {
      var i = state.items.length;
      var title = TITLES[i % TITLES.length];
      state.items.push({
        id: 'g' + i + '_' + Date.now(),
        title: title,
        author: AUTHORS[i % AUTHORS.length],
        likes: 3 + ((i * 37) % 120),
        starred: i % 5 === 0,
        cover: makeArt(title, i),
        pages: [makeArt(title + ' · 1', i), makeArt(title + ' · 2', i + 3)]
      });
    }
    save();
  }

  function fit() {
    var s = Math.min(window.innerWidth / 1694, window.innerHeight / 936);
    document.documentElement.style.setProperty('--gallery-scale', s);
  }

  function sortedItems() {
    var items = state.items.slice();
    if (state.likedOnly) { items = items.filter(function (it) { return it.liked; }); }
    if (state.tab === 'collection') { items = items.filter(function (it) { return it.starred; }); }
    if (state.sort === 'hot') {
      items.sort(function (a, b) { return b.likes - a.likes; });
    } else {
      items.sort(function (a, b) { return String(b.id).localeCompare(String(a.id)); });
    }
    return items;
  }

  /* ---------------------------------------------------------------- 卡片 */
  function cardFor(it, rank) {
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'g-card';
    card.innerHTML =
      '<span class="g-art"><img src="' + it.cover + '" alt=""></span>' +
      '<span class="g-bar"><img src="assets/ui/like-icon.png" alt=""><b>' + it.likes + '</b></span>' +
      '<i class="g-star' + (it.starred ? ' is-on' : '') + '" title="收藏">★</i>';
    card.addEventListener('click', function (ev) {
      if (ev.target.classList.contains('g-star')) {
        it.starred = !it.starred;
        save();
        if (window.DG_Sound) { window.DG_Sound.play('toggle'); }
        render();
        return;
      }
      if (ev.target.closest('.g-bar')) {
        likeItem(it);
        return;
      }
      if (window.DG_Sound) { window.DG_Sound.play('paper', { volume: 0.5 }); }
      openDetail(it);
    });
    return card;
  }

  /* ---------------------------------------------------------------- 架子 */
  function renderShelf() {
    var items = sortedItems();
    if (state.likedOnly) { items = items.filter(function (it) { return it.liked; }); }
    $('#gbCount').textContent = state.tab === 'collection'
      ? items.length + ' 张收藏'
      : (state.sort === 'hot' ? '热门' : '最新');
    var rows = $('#gbShelf');
    rows.innerHTML = '';
    if (!items.length) {
      rows.innerHTML = '<p class="gb-empty">这里还空着——点画作右上角的星标收藏几张吧。</p>';
      return;
    }
    for (var r = 0; r < 2; r++) {
      var row = document.createElement('div');
      row.className = 'shelf-row';
      var strip = document.createElement('div');
      strip.className = 'shelf-cards';
      items.slice(r * 7, r * 7 + 7).forEach(function (it, i) { strip.appendChild(cardFor(it, r * 7 + i)); });
      row.appendChild(strip);
      var board = document.createElement('img');
      board.className = 'shelf-board';
      board.src = 'assets/ui/shelf.png';
      board.alt = '';
      row.appendChild(board);
      rows.appendChild(row);
    }
  }

  function likeItem(it) {
    if (it.liked) { return; }
    try {
      var ps = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {};
      ps.likesGiven = (ps.likesGiven || 0) + 1;
      localStorage.setItem('dg_play_stats', JSON.stringify(ps));
    } catch (e) {}
    it.liked = true;
    it.likes = (it.likes || 0) + 1;
    save();
    if (window.DG_Sound) { window.DG_Sound.play('right', { volume: 0.6 }); }
    render();
  }

  /* ---------------------------------------------------------------- 详情 */
  function openDetail(it) {
    var detail = $('#gbDetail');
    detail.hidden = false;
    detail.innerHTML =
      '<div class="gb-sheet">' +
      '<div class="page-sheet-bg" aria-hidden="true"></div>' +
      '<button class="gb-close" type="button" title="关闭">✕</button>' +
      '<div class="gb-sheet-left">' +
      '<img class="gb-sheet-cover" src="' + it.cover + '" alt="">' +
      '<b>' + it.title + '</b>' +
      '<span>' + it.author + ' · ' + it.likes + ' 赞</span>' +
      '<button class="gb-fav' + (it.starred ? ' is-on' : '') + '" type="button">' + (it.starred ? '★ 已收藏' : '☆ 收藏') + '</button>' +
      '<button class="gb-like' + (it.liked ? ' is-on' : '') + '" type="button">♥ ' + it.likes + '</button>' +
      '</div>' +
      '<div class="gb-sheet-right">' +
      it.pages.map(function (p, i) {
        return '<figure class="gb-page"><img src="' + p + '" alt=""><figcaption>第 ' + (i + 1) + ' 张</figcaption></figure>';
      }).join('') +
      '</div></div>';
    $('.gb-close', detail).addEventListener('click', function () {
      detail.hidden = true;
      if (window.DG_Sound) { window.DG_Sound.play('click'); }
    });
    $('.gb-like', detail).addEventListener('click', function () {
      likeItem(it);
      openDetail(it);
    });
    $('.gb-fav', detail).addEventListener('click', function () {
      it.starred = !it.starred;
      save();
      if (window.DG_Sound) { window.DG_Sound.play('right'); }
      openDetail(it);
      render();
    });
  }

  /* ---------------------------------------------------------------- 皮肤 / 商店 */
  function wallet() {
    var w = {};
    try { w = JSON.parse(localStorage.getItem('dg_wallet') || '{}') || {}; } catch (e) { w = {}; }
    if (typeof w.coins !== 'number') { w.coins = 800; }
    if (typeof w.ink !== 'number') { w.ink = 5; }
    if (!w.inkOwned) { w.inkOwned = []; }
    return w;
  }

  function saveWallet(w) {
    try { localStorage.setItem('dg_wallet', JSON.stringify(w)); } catch (e) {}
    var coins = $('#gbCoins');
    var ink = $('#gbInk');
    if (coins) { coins.textContent = String(w.coins); }
    if (ink) { ink.textContent = String(w.ink); }
  }

  function skinState() {
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {}; } catch (e) { st = {}; }
    if (!st.owned) { st.owned = SKINS.slice(0, 6).map(function (s) { return s[0]; }); }
    if (!st.current) { st.current = st.owned[0]; }
    return st;
  }

  function openSkinDetail(skin, owned, current) {
    var old = document.getElementById('skinDetail');
    if (old) { old.remove(); }
    var box = document.createElement('div');
    box.id = 'skinDetail';
    box.className = 'skin-detail';
    box.innerHTML = '<div class="sd-card">' +
      '<button class="sd-close" type="button">✕</button>' +
      '<img class="sd-art" src="assets/ui/' + skin[0] + '.png" alt="">' +
      '<div class="sd-info"><b>' + skin[1] + '</b>' +
      '<span class="sd-state">' + (current ? '使用中' : (owned ? '已拥有' : '未拥有')) + '</span>' +
      '<p class="sd-desc">全身角色立绘，可在对局中替换玩家 1 的头像与房间卡立绘。</p>' +
      (owned && !current ? '<button class="sd-use" type="button">使用这个角色</button>' : '') +
      '</div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (ev) {
      if (ev.target === box || ev.target.classList.contains('sd-close')) { box.remove(); }
    });
    var use = $('.sd-use', box);
    if (use) {
      use.addEventListener('click', function () {
        var st = skinState();
        st.current = skin[0];
        try { localStorage.setItem('dg_skins', JSON.stringify(st)); } catch (e) {}
        if (window.DG_Sound) { window.DG_Sound.play('right'); }
        box.remove();
        render();
      });
    }
  }

  function gridBox() {
    var grid = $('#gbGrid');
    grid.innerHTML = '';
    grid.hidden = false;
    $('#gbShelf').hidden = true;
    return grid;
  }

  function renderSkins() {
    var grid = gridBox();
    var st = skinState();
    $('#gbCount').textContent = st.owned.length + '/' + SKINS.length + ' 已拥有';
    SKINS.forEach(function (skin) {
      var owned = st.owned.indexOf(skin[0]) !== -1;
      var current = st.current === skin[0];
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'skin-card' + (owned ? '' : ' is-locked') + (current ? ' is-current' : '');
      card.innerHTML = '<img src="assets/ui/' + skin[0] + '.png" alt=""><b>' + skin[1] + '</b>' +
        '<span>' + (owned ? (current ? '使用中' : '已拥有') : '未拥有') + '</span>';
      card.addEventListener('click', function () {
        openSkinDetail(skin, owned, current);
      });
      grid.appendChild(card);
    });
  }

  /* ------------------------------------------------- 商店（照搬原版结构） */
  // 原版：角色 / 皮肤 / 墨水 三个标签，价格来自服务端，购买走 确认 → 购买中 → 成功/失败
  // 原版商店只卖「限时购买」的角色/皮肤，其余靠任务与等级解锁
  var SHOP_CHARS = [
    { id: 'splash-wildbark', name: '野吠 · 春节限定', price: 880, limited: '春节限定' },
    { id: 'splash-zoey', name: '佐伊 · 节日限定', price: 640, limited: '节日限定' }
  ];
  var SHOP_SKINS2 = [
    { id: 'full-al4n', name: 'AL4N · 基础', price: 180 },
    { id: 'full-hachi', name: 'Hachi · 基础', price: 180 },
    { id: 'full-mei', name: 'Mei · 基础', price: 180 },
    { id: 'full-theo', name: 'Theo · 基础', price: 180 },
    { id: 'full-metissa', name: 'Metissa · 金色', price: 260, sale: 200 },
    { id: 'full-marina', name: 'Marina · 金色', price: 260, sale: 200 },
    { id: 'full-tomoko', name: 'Tomoko · 圣诞', price: 320, limited: '节日限定' },
    { id: 'full-azrael', name: 'Azrael · 暗夜', price: 320 }
  ];
  var SHOP_INKS = [
    { name: '金色墨', price: 120, color: '#f2b01e' },
    { name: '霓虹墨', price: 220, color: '#3fa9f5' },
    { name: '樱花墨', price: 320, color: '#f06292' },
    { name: '翡翠墨', price: 420, color: '#2ecc71' }
  ];
  var SHOP_LEVEL = 1;
  var shopTab = 'chars';

  function shopLevel() {
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { st = {}; }
    return 1 + Math.floor((st.games || 0) / 3);
  }

  function shopPrice(item) {
    return item.sale || item.price;
  }

  function ownedIn(kind, id) {
    var st = skinState();
    if (kind === 'chars') { return st.owned.indexOf(id) !== -1; }
    if (kind === 'skins') { return st.owned.indexOf(id) !== -1; }
    var w = wallet();
    return w.inkOwned.indexOf(id) !== -1;
  }

  function shopSeen() {
    try { return localStorage.getItem('dg_shop_seen') === '1'; } catch (e) { return false; }
  }

  function markShopSeen() {
    try { localStorage.setItem('dg_shop_seen', '1'); } catch (e) {}
    var dot = document.querySelector('.gb-tab[data-gtab="shop"] .gb-dot');
    if (dot) { dot.remove(); }
  }

  function hasUnseenShopItems() {
    if (shopSeen()) { return false; }
    return SHOP_CHARS.some(function (it) { return !ownedIn('chars', it.id); });
  }

  function coinDrop() {
    var layer = document.createElement('div');
    layer.className = 'coin-drop-layer';
    for (var i = 0; i < 18; i++) {
      var c = document.createElement('img');
      c.src = 'assets/ui/coin.png';
      c.style.left = (8 + Math.random() * 84) + '%';
      c.style.animationDelay = (Math.random() * 0.5) + 's';
      c.style.animationDuration = (0.9 + Math.random() * 0.7) + 's';
      layer.appendChild(c);
    }
    document.body.appendChild(layer);
    setTimeout(function () { layer.remove(); }, 2200);
  }

  function buyConfirm(kind, item) {
    var price = shopPrice(item);
    var art = kind === 'inks'
      ? '<i class="ink-dot big" style="background:' + item.color + '"></i>'
      : '<img class="sd-art" src="assets/ui/' + item.id + '.png" alt="">';
    var box = document.createElement('div');
    box.className = 'skin-detail';
    box.id = 'buyBox';
    box.innerHTML = '<div class="sd-card buy-card">' +
      '<button class="sd-close" type="button">✕</button>' +
      art +
      '<div class="sd-info"><b>' + item.name + '</b>' +
      '<p class="sd-desc">你确定要购买 <b>' + item.name + '</b> 吗？</p>' +
      '<p class="buy-price"><img src="assets/ui/coin.png" alt=""> ' + price + '</p>' +
      '<button class="sd-use" type="button" id="buyConfirmBtn">确认购买</button>' +
      '<p class="buy-state" id="buyState"></p>' +
      '</div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (ev) {
      if (ev.target === box || ev.target.classList.contains('sd-close')) { box.remove(); }
    });
    $('#buyConfirmBtn', box).addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = '正在购买…';
      $('#buyState', box).textContent = '';
      setTimeout(function () {
        var w = wallet();
        if (w.coins < price) {
          $('#buyState', box).textContent = '购买失败：金币不足。';
          btn.textContent = '确认购买';
          btn.disabled = false;
          if (window.DG_Sound) { window.DG_Sound.play('wrong'); }
          return;
        }
        w.coins -= price;
        if (kind === 'inks') {
          w.inkOwned.push(item.name);
          w.ink = (w.ink || 0) + 1;
        } else {
          var st = skinState();
          st.owned.push(item.id);
          saveWallet(w);
          try { localStorage.setItem('dg_skins', JSON.stringify(st)); } catch (e) {}
        }
        saveWallet(w);
        $('#buyState', box).textContent = '购买成功！';
        btn.textContent = '已购买';
        coinDrop();
        if (window.DG_Sound) { window.DG_Sound.play('right'); }
        setTimeout(function () { box.remove(); render(); }, 900);
      }, 700);
    });
  }

  function renderShop() {
    var grid = gridBox();
    $('#gbCount').textContent = '商店';
    SHOP_LEVEL = shopLevel();
    var w = wallet();
    saveWallet(w);

    var head = document.createElement('div');
    head.className = 'shop-head';
    head.innerHTML =
      '<div class="shop-tabs">' +
      '<button class="shop-tab' + (shopTab === 'chars' ? ' is-on' : '') + '" data-shop="chars" type="button">角色</button>' +
      '<button class="shop-tab' + (shopTab === 'skins' ? ' is-on' : '') + '" data-shop="skins" type="button">皮肤</button>' +
      '<button class="shop-tab' + (shopTab === 'inks' ? ' is-on' : '') + '" data-shop="inks" type="button">墨水</button>' +
      '</div>' +
      '<div class="shop-wallet"><img src="assets/ui/coin.png" alt=""><b>' + w.coins + '</b>' +
      '<img src="assets/ui/ink.png" alt=""><b>' + w.ink + '</b></div>';
    grid.appendChild(head);
    $$('.shop-tab', head).forEach(function (b) {
      b.addEventListener('click', function () {
        shopTab = b.dataset.shop;
        markShopSeen();
        render();
      });
    });

    var wrap = document.createElement('div');
    wrap.className = 'shop-items';
    grid.appendChild(wrap);

    var items = shopTab === 'chars' ? SHOP_CHARS : (shopTab === 'skins' ? SHOP_SKINS2 : SHOP_INKS);
    items.forEach(function (item) {
      var id = item.id || item.name;
      var owned = item.free ? true : ownedIn(shopTab, shopTab === 'inks' ? item.name : id);
      var price = shopPrice(item);
      var locked = item.level && SHOP_LEVEL < item.level;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card2' + (owned ? ' is-owned' : '') + (item.limited ? ' is-limited' : '');
      var art = shopTab === 'inks'
        ? '<i class="ink-dot big" style="background:' + item.color + '"></i>'
        : '<img src="assets/ui/' + id + '.png" alt="">';
      card.innerHTML = art +
        '<b>' + item.name + '</b>' +
        (item.limited ? '<span class="shop-limited">' + item.limited + '</span>' : '') +
        (item.sale ? '<span class="shop-sale">特惠</span>' : '') +
        (owned
          ? '<span class="shop-owned2">已拥有</span>'
          : (locked
            ? '<span class="shop-lock2">Lv.' + item.level + ' 解锁</span>'
            : '<span class="shop-price2"><img src="assets/ui/coin.png" alt="">' + price + '</span>'));
      card.addEventListener('click', function () {
        if (locked) {
          if (window.DG_Sound) { window.DG_Sound.play('wrong', { volume: 0.4 }); }
          toast('需要 Lv.' + item.level + ' 解锁（当前 Lv.' + SHOP_LEVEL + '）');
          return;
        }
        if (owned) {
          if (shopTab === 'inks') {
            w.inkSelected = (w.inkSelected === item.name) ? '' : item.name;
            saveWallet(w);
            render();
            return;
          }
          var st = skinState();
          st.current = id;
          try { localStorage.setItem('dg_skins', JSON.stringify(st)); } catch (e) {}
          if (window.DG_Sound) { window.DG_Sound.play('toggle'); }
          render();
          return;
        }
        buyConfirm(shopTab, item);
      });
      wrap.appendChild(card);
    });
  }

  /* 旧的商店（仅保留在下面，不再调用） */
  function renderShopLegacy() {
    var grid = gridBox();
    var st = skinState();
    var w = wallet();
    saveWallet(w);
    $('#gbCount').textContent = '商店';
    SHOP_SKINS.forEach(function (item) {
      var owned = st.owned.indexOf(item[0]) !== -1;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card' + (owned ? ' is-owned' : '');
      card.innerHTML = '<img src="assets/ui/' + item[0] + '.png" alt=""><b>' + item[1] + '</b>' +
        (owned ? '<span class="shop-owned">已拥有</span>'
          : '<span class="shop-price"><img src="assets/ui/coin.png" alt="">' + item[2] + '</span>' +
            '<span class="shop-buy">购买</span>');
      card.addEventListener('click', function () {
        if (owned) { return; }
        if (w.coins < item[2]) {
          if (window.DG_Sound) { window.DG_Sound.play('wrong', { volume: 0.5 }); }
          toast('金币不够，先去多玩几局');
          return;
        }
        w.coins -= item[2];
        st.owned.push(item[0]);
        try { localStorage.setItem('dg_skins', JSON.stringify(st)); } catch (e) {}
        saveWallet(w);
        if (window.DG_Sound) { window.DG_Sound.play('right'); }
        render();
      });
      grid.appendChild(card);
    });
    INKS.forEach(function (item) {
      var owned = w.inkOwned.indexOf(item[0]) !== -1;
      var active = w.inkSelected === item[0];
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'shop-card shop-ink' + (owned ? ' is-owned' : '') + (active ? ' is-current' : '');
      card.innerHTML = '<i class="ink-dot" style="background:' + item[2] + '"></i><b>' + item[0] + '</b>' +
        (owned ? '<span class="shop-owned">' + (active ? '使用中' : '点击使用') + '</span>'
          : '<span class="shop-price"><img src="assets/ui/coin.png" alt="">' + item[1] + '</span>' +
            '<span class="shop-buy">购买</span>');
      card.addEventListener('click', function () {
        if (owned) {
          w.inkSelected = (w.inkSelected === item[0]) ? '' : item[0];
          saveWallet(w);
          if (window.DG_Sound) { window.DG_Sound.play('toggle'); }
          render();
          return;
        }
        if (w.coins < item[1]) { if (window.DG_Sound) { window.DG_Sound.play('wrong', { volume: 0.5 }); } toast('金币不够'); return; }
        w.coins -= item[1];
        w.inkOwned.push(item[0]);
        saveWallet(w);
        if (window.DG_Sound) { window.DG_Sound.play('right'); }
        render();
      });
      grid.appendChild(card);
    });
  }

  function toast(text) {
    var tip = document.getElementById('gbToast');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'gbToast';
      tip.className = 'gb-toast';
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    tip.classList.add('is-on');
    clearTimeout(tip._t);
    tip._t = setTimeout(function () { tip.classList.remove('is-on'); }, 1800);
  }

  /* ---------------------------------------------------------------- 渲染 */
  function render() {
    $$('.gb-sort').forEach(function (b) { b.classList.toggle('is-on', b.dataset.sort === state.sort); });
    $$('.gb-tab').forEach(function (b) { b.classList.toggle('is-on', b.dataset.gtab === state.tab); });
    var isShelf = true;
    $('#gbShelf').hidden = !isShelf;
    $('#gbGrid').hidden = isShelf;
    var count = $('#gbCount');
    if (count) { count.style.display = isShelf ? 'none' : 'block'; }
    saveWallet(wallet());
    renderShelf();
  }

  function open(tab) {
    ensureData();
    state.tab = (tab === 'collection' || tab === 'skins' || tab === 'shop') ? tab : 'gallery';
    fit();
    render();
    $('#screenGallery').hidden = false;
    if (window.DG_Sound) { window.DG_Sound.play('woosh'); }
  }

  function close() {
    $('#screenGallery').hidden = true;
    var detail = $('#gbDetail');
    if (detail) { detail.hidden = true; }
    if (window.DG_Sound) { window.DG_Sound.play('click'); }
  }

  function bind() {
    $('#galleryBack').addEventListener('click', close);
    $$('.gb-tab').forEach(function (tab) {
      tab.addEventListener('click', function () { open(tab.dataset.gtab); });
    });
    $$('.gb-sort').forEach(function (b) {
      b.addEventListener('click', function () {
        state.sort = b.dataset.sort;
        if (window.DG_Sound) { window.DG_Sound.play('tab', { volume: 0.5 }); }
        render();
      });
    });
    var fav = $('#gbFav');
    if (fav) {
      fav.addEventListener('click', function () {
        state.likedOnly = !state.likedOnly;
        fav.classList.toggle('is-on', state.likedOnly);
        if (window.DG_Sound) { window.DG_Sound.play('tab', { volume: 0.5 }); };
        render();
      });
    }
    window.addEventListener('resize', fit);
  }

  window.DG_Gallery = { open: open, close: close };
  if (document.getElementById('screenGallery')) { bind(); }
})();
