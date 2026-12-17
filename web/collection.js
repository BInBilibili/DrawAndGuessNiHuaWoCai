/* 收藏簿：原版是角色收集册（任务/等级解锁），不是商店货架 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // 16 个角色：免费 1 个，其余按原版「任务解锁 / 等级解锁 / 限时购买」分配
  // 解锁文案全部来自游戏本地化 Rew.Unlock_* / Smart.Unlock*，不是自编
  var CHARS = [
    { id: 'splash-al4n', name: 'AL4N', free: true, quest: '购买完整版游戏后即可解锁（网页版默认开放）' },
    { id: 'splash-lyndel', name: '林德', quest: '使用自定义词库列表玩 10 轮游戏', field: 'customRounds', need: 10 },
    { id: 'splash-marina', name: '玛丽娜', quest: '以接龙模式完成 30 轮游戏', field: 'roundsChain', need: 30 },
    { id: 'splash-mei', name: '梅', quest: '以机器眼模式完成 30 轮游戏', field: 'roundsRobot', need: 30 },
    { id: 'splash-scarlet', name: '斯卡莱特', quest: '以竞猜模式完成 30 轮游戏', field: 'roundsGuess', need: 30 },
    { id: 'splash-wanderer', name: '流浪者', quest: '给至少 10 本画册点赞', field: 'likesGiven', need: 10 },
    { id: 'splash-lucian', name: '卢西恩', quest: '在结束环节发送派对拉花 1000 次', field: 'emotes', need: 1000 },
    { id: 'splash-metissa', name: '梅蒂莎', quest: '在接龙模式中，作为最后一个猜词者猜中起始词 25 次', field: 'metissa', need: 25 },
    { id: 'splash-zoey', name: '佐伊', free: true, quest: '默认开放（原版需信任评分 4）' },
    { id: 'splash-azrael', name: '阿兹拉尔', free: true, quest: '默认开放（原版：呼朋引伴欢乐多）' },
    { id: 'splash-hachi', name: '哈奇', free: true, quest: '默认开放（原版：为一周画上完美的句号）' },
    { id: 'splash-theo', name: '西奥', free: true, quest: '默认开放（原版：手感真的软敷敷欸！）' },
    { id: 'splash-inx', name: '英克斯', free: true, quest: '默认开放（原版：一个也不能少…）' },
    { id: 'splash-wildbark', name: '野吠', free: true, quest: '默认开放（原版：这么多轮下来…）' },
    { id: 'splash-gus', name: '格斯', free: true, quest: '默认开放（原版：节日活动任务）' },
    { id: 'splash-tomoko', name: '知子', free: true, quest: '默认开放（原版：官方活动任务）' }
  ];
  var VARIANTS = {
    'splash-lyndel': [['林德', null], ['圣林守卫-林德', 10], ['赛博行者-林德', 15], ['月府王爷-林德', 20]],
    'splash-al4n': [['AL4N', null], ['太空行者-AL4N', 10], ['霓虹-AL4N', 15], ['月府-AL4N', 20]],
    'splash-mei': [['梅', null], ['圣诞-梅', 10], ['赛博-梅', 15], ['月府-梅', 20]]
  };
  var LEVEL_REWARDS = [
    ['画册', 5], ['角色皮肤', 10], ['画册页面', 15], ['徽章', 20]
  ];
  var TOTAL_CELLS = 18;

  function stats() {
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { st = {}; }
    return st;
  }

  function level() {
    return 1 + Math.floor((stats().games || 0) / 3);
  }

  function ownedSkins() {
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {}; } catch (e) { st = {}; }
    if (!st.owned) { st.owned = []; }
    if (st.owned.indexOf('splash-al4n') === -1) { st.owned.push('splash-al4n'); }
    return st;
  }

  function saveSkins(st) {
    try { localStorage.setItem('dg_skins', JSON.stringify(st)); } catch (e) {}
  }

  function currentSkin() {
    var st = ownedSkins();
    return st.current || 'splash-al4n';
  }

  // 解锁状态（原版 CharSkinAvailability：Free / Quest / Level / TimedEventPurchase）
  function unlockState(ch) {
    var st = stats();
    var lv = level();
    if (ch.free) { return { ok: true, note: ch.quest, label: '免费' }; }
    if (ch.quest) {
      var now = st[ch.field] || 0;
      return {
        ok: now >= ch.need,
        quest: ch.quest,
        now: Math.min(now, ch.need),
        need: ch.need,
        label: ch.quest
      };
    }
    if (ch.special) {
      return { ok: false, special: ch.special, label: ch.special };
    }
    if (ch.buy) {
      return { ok: ownedSkins().owned.indexOf(ch.id) !== -1, buy: ch.buy, label: '限时购买' };
    }
    return { ok: false, label: '未解锁' };
  }

  function fit() {
    var stage = document.getElementById('collectionStage');
    if (!stage) { return; }
    var s = Math.min(window.innerWidth / 1694, window.innerHeight / 936);
    stage.style.setProperty('--collection-scale', s);
  }

  function toast(text) {
    var tip = document.getElementById('collectToast');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'collectToast';
      tip.className = 'gb-toast';
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    tip.classList.add('is-on');
    clearTimeout(tip._t);
    tip._t = setTimeout(function () { tip.classList.remove('is-on'); }, 1800);
  }

  function slot(ch) {
    var cell = document.createElement('button');
    cell.type = 'button';
    if (!ch) {
      cell.className = 'col-slot is-empty';
      cell.disabled = true;
      var ghost = ['full-al4n', 'full-azrael', 'full-hachi', 'full-mei', 'full-theo'][(Math.random() * 5) | 0];
      cell.innerHTML = '<img class="col-ghost" src="assets/ui/' + ghost + '.png" alt="">';
      return cell;
    }
    var state = unlockState(ch);
    var owned = state.ok;
    cell.className = 'col-slot' + (owned ? ' is-owned' : ' is-locked') +
      (ch.id === currentSkin() ? ' is-current' : '');
    cell.innerHTML =
      '<span class="col-art"><img src="assets/ui/' + ch.id + '.png" alt=""></span>' +
      (owned
        ? '<span class="col-level">1级</span>'
        : '<span class="col-lock"><img src="assets/ui/lock-on.png" alt=""></span>');
    cell.title = ch.name;
    cell.addEventListener('click', function () {
      if (window.DG_Sound) { window.DG_Sound.play('paper', { volume: 0.5 }); }
      openDetail(ch);
    });
    return cell;
  }

  /* 角色详情：照原版「卡片 + 收纳柜」布局 */
  var VARIANT_CN = {
    base: '默认', beta: '贝塔', grovewarden: '圣林守卫', lunarprince: '月府王爷',
    lunarprincess: '月府公主', cyberwave: '赛博行者', santa: '圣诞老人', seaking: '海王',
    summerparty: '夏日派对', viking: '维京', h4ck3r: '黑客', spacevirus: '太空病毒',
    impostor: '伪装者', madscientist: '疯狂科学家', pumpking: '南瓜王', ramenchef: '拉面师傅',
    gemgala: '宝石晚宴', trickster: '诡术师', steampunk: '蒸汽朋克', horsespirit: '马灵',
    pjparty: '睡衣派对', reindeer: '驯鹿', flamekeeper: '守焰人', medusa: '美杜莎',
    demon: '恶魔', punkmetal: '朋克金属', mischievous: '顽皮', nightlynx: '夜猫',
    golden: '黄金', robot: '机器人', snakespirit: '蛇灵', witch: '女巫',
    kendo: '剑道', winterwarrior: '冬战士', elder: '长者', nightblossom: '夜花',
    ornament: '装饰', inkmaster_blue: '墨匠·蓝', inkmaster_silver: '墨匠·银', inkmaster_bronze: '墨匠·铜'
  };

  function cnVariant(ch, v) {
    var cn = VARIANT_CN[v.skin] || v.name;
    return cn === '默认' ? ch.name : (cn + '-' + ch.name);
  }

  function skinVariants(ch) {
    var all = (window.DG_SKIN_VARIANTS || {})[ch.id] || (window.DG_SKIN_VARIANTS || {})['splash-' + charKey(ch)] || [];
    var base = all.filter(function (v) { return v.skin === 'base'; })[0] || all[0];
    var others = all.filter(function (v) { return v !== base; });
    var out = [{ name: ch.name, art: base ? base.art : ('assets/ui/' + ch.id + '.png'), level: 0 }];
    [10, 15, 20].forEach(function (lv, i) {
      if (others[i]) { out.push({ name: cnVariant(ch, others[i]), art: others[i].art, level: lv }); }
    });
    return out;
  }

  var REWARDS = [
    { name: '画册', level: 5 },
    { name: '角色皮肤', level: 10 },
    { name: '画册页面', level: 15 },
    { name: '徽章', level: 20 }
  ];

  // 皮肤 id 与角色英文名不一致时的别名
  var CHAR_ALIAS = { gus: 'gustav' };

  function charKey(ch) {
    var k = ch.id.replace(/^splash-/, '');
    return CHAR_ALIAS[k] || k;
  }

  function rewardArt(r, ch) {
    var key = charKey(ch);
    if (r.name === '画册') { return { art: 'assets/ui/reward-artbook-lv5.png', tint: 'none' }; }
    if (r.name === '角色皮肤') {
      return { art: 'assets/ui/headicon-' + key + '-normal-1.png', tint: 'none',
               fallback: 'assets/avatars/avt_' + key + '_basic_head.png' };
    }
    if (r.name === '画册页面') { return { art: 'assets/ui/reward-artbookpage-lv15.png', tint: 'none' }; }
    return { art: 'assets/ui/charbadge-' + key + '.png', tint: 'none' };
  }

  function openDetail(ch, opts) {
    opts = opts || {};
    var old = document.getElementById('collectDetail');
    if (old) { old.remove(); }
    var state = unlockState(ch);
    var lv = level();
    var variants = skinVariants(ch);
    var box = document.createElement('div');
    box.id = 'collectDetail';
    box.className = 'char-detail';

    var quest = '';
    if (state.ok) { quest = ''; }
    else if (state.quest) {
      quest = '<div class="cd-quest"><i>i</i><span>' + state.quest + '</span><b>' + state.now + ' / ' + state.need + '</b></div>';
    } else if (state.special) {
      quest = '<div class="cd-quest"><i>i</i><span>' + state.special + '</span><b>特殊任务</b></div>';
    } else {
      quest = '<div class="cd-quest"><i>i</i><span>' + (state.note || '限时购买解锁') + '</span><b>已开放</b></div>';
    }

    var rewardHtml = REWARDS.map(function (r) {
      var on = lv >= r.level;
      var ra = rewardArt(r, ch, variants);
      return '<div class="cd-reward' + (on ? ' is-on' : '') + '">' +
        '<span class="cd-reward-name">' + r.name + '</span>' +
        '<span class="cd-reward-art"><img src="' + ra.art + '" data-fallback="' + (ra.fallback || '') + '" alt=""></span>' +
        '<b>' + r.level + ' 级</b></div>';
    }).join('');

    var skinHtml = variants.map(function (v, i) {
      var isBase = v.level === 0;
      var ok = isBase || lv >= v.level;
      var timed = /圣诞|月府|夏日|春节|节日|派对|新年|万圣/.test(v.name);
      var tag = isBase ? '<b class="cd-skin-tag"><img src="assets/ui/trophy.png" alt=""></b>'
        : (timed
          ? '<b class="cd-skin-timed"><img src="assets/ui/timer-white.png" alt="">' + (ok ? '已拥有' : '') + '</b>'
          : '<b>' + v.level + ' 级</b>');
      return '<div class="cd-skin' + (ch.id === (window.__curSkin || ch.id) && i === 0 ? ' is-selected' : '') + (i === 0 ? ' is-selected' : '') + (ok ? ' is-on' : '') + '" data-skin-idx="' + i + '">' +
        '<span class="cd-skin-name">' + v.name + '</span>' +
        '<img src="' + v.art + '" alt="">' +
        tag + '</div>';
    }).join('');

    box.innerHTML =
      '<div class="cd-book">' +
      '<div class="cd-card-wrap">' +
      '<div class="cd-name">' + ch.name + '</div>' +
      '<div class="cd-card"><img class="cd-static" src="' + (variants[0].art || ('assets/ui/' + ch.id + '.png')) + '" alt="">' +
      '<canvas class="cd-spine"></canvas></div>' +
      quest +
      '<div class="cd-state">' +
      (state.ok
        ? '<span class="cd-lv">第 ' + level() + ' 级</span><b>0 / 200 EXP</b>'
        : '<span class="cd-lv is-locked">🔒 已锁定</span><b>0 EXP</b>') +
      '</div>' +
      '<div class="cd-expbar"><i style="width:0%"></i></div>' +
      (opts.equip ? '<button class="cd-equip" id="cdEquip" type="button">使用此装扮</button>' : '') +
      '</div>' +
      '<div class="cd-cabinet">' +
      '<button class="cd-close" type="button">✕</button>' +
      '<div class="cd-deck"><i></i><i></i><i></i></div>' +
      '<div class="cd-panel">' +
      '<h4>已解锁</h4>' +
      '<div class="cd-rewards">' + rewardHtml + '</div>' +
      '<h4>皮肤</h4>' +
      '<div class="cd-skins-wrap">' +
      '<button class="cd-skins-arrow is-left" type="button" hidden>‹</button>' +
      '<div class="cd-skins">' + skinHtml + '</div>' +
      '<button class="cd-skins-arrow is-right" type="button">›</button>' +
      '</div>' +
      '</div></div>' +
      '</div>';
    document.body.appendChild(box);
    if (opts.equip) {
      var eq = document.getElementById('cdEquip');
      if (eq) {
        eq.addEventListener('click', function () {
          var st = ownedSkins();
          if (!st.owned) { st.owned = []; }
          if (st.owned.indexOf(ch.id) === -1) { st.owned.push(ch.id); }
          st.current = ch.id;
          saveSkins(st);
          box.remove();
          if (window.DG_Sound) { window.DG_Sound.play('right'); }
          window.dispatchEvent(new Event('dg-skin-changed'));
        });
      }
    }

    var scroller = $('.cd-skins', box);
    var leftArrow = $('.cd-skins-arrow.is-left', box);
    var rightArrow = $('.cd-skins-arrow.is-right', box);
    function syncArrows() {
      if (!scroller) { return; }
      var max = scroller.scrollWidth - scroller.clientWidth - 4;
      if (leftArrow) { leftArrow.hidden = scroller.scrollLeft <= 4; }
      if (rightArrow) { rightArrow.hidden = scroller.scrollLeft >= max; }
    }
    if (scroller) {
      scroller.addEventListener('scroll', syncArrows);
      [leftArrow, rightArrow].forEach(function (btn, i) {
        if (!btn) { return; }
        btn.addEventListener('click', function () {
          scroller.scrollBy({ left: (i === 0 ? -1 : 1) * Math.max(240, scroller.clientWidth * 0.8), behavior: 'smooth' });
        });
      });
      setTimeout(syncArrows, 60);
    }
    $$('.cd-reward-art img', box).forEach(function (img) {
      img.onerror = function () {
        img.onerror = null;
        img.src = 'assets/avatars/avt_' + charKey(ch) + '_basic_head.png';
      };
    });
    box.addEventListener('click', function (ev) {
      if (ev.target === box || ev.target.classList.contains('cd-close')) { box.remove(); }
    });
    var spineKey = ch.id.replace(/^splash-/, '');
    var cv = $('.cd-spine', box);
    var st0 = $('.cd-static', box);
    if (cv && window.DG_Spine && window.DG_SPINE_ENABLED) {
      var mounted = window.DG_Spine.mount(cv, spineKey, {
        fallback: function () { cv.style.display = 'none'; if (st0) { st0.style.display = 'block'; } }
      });
      if (mounted) { cv.style.display = 'block'; if (st0) { st0.style.display = 'none'; } }
    }
    $$('.cd-skin', box).forEach(function (card, i) {
      card.addEventListener('click', function () {
        if (i === 0) {
          var s2 = ownedSkins();
          if (s2.owned.indexOf(ch.id) === -1) { s2.owned.push(ch.id); }
          s2.current = ch.id;
          saveSkins(s2);
      window.dispatchEvent(new Event('dg-skin-changed'));
          if (window.DG_Sound) { window.DG_Sound.play('right'); }
          box.remove();
          render();
        } else {
          toast('这个皮肤需要 Lv.' + (i === 1 ? 10 : i === 2 ? 15 : 20) + ' 解锁');
        }
      });
    });
    var use = $('.cd-use', box);
    if (use && !use.disabled) {
      use.addEventListener('click', function () {
        var s2 = ownedSkins();
        if (s2.owned.indexOf(ch.id) === -1) { s2.owned.push(ch.id); }
        s2.current = ch.id;
        saveSkins(s2);
      window.dispatchEvent(new Event('dg-skin-changed'));
        if (window.DG_Sound) { window.DG_Sound.play('right'); }
        box.remove();
        render();
      });
    }
  }

  function render() {
    var list = CHARS.slice();
    while (list.length < TOTAL_CELLS) { list.push(null); }
    var pages = [$('#collectPageL'), $('#collectPageR')];
    pages.forEach(function (page, pi) {
      if (!page) { return; }
      page.innerHTML = '';
      for (var i = 0; i < 9; i++) {
        page.appendChild(slot(list[pi * 9 + i]));
      }
    });
    fit();
  }

  function open() {
    var el = $('#screenCollection');
    if (!el) { return; }
    render();
    el.hidden = false;
    if (window.DG_Sound) { window.DG_Sound.play('woosh'); }
  }

  function close() {
    var el = $('#screenCollection');
    if (el) { el.hidden = true; }
    if (window.DG_Sound) { window.DG_Sound.play('click'); }
  }

  function bind() {
    if (!$('#screenCollection')) { return; }
    $('#collectBack').addEventListener('click', close);
    var x = document.getElementById('collectClose');
    if (x) { x.addEventListener('click', close); }
    window.addEventListener('resize', fit);
  }


  function openAvatarPicker() {
    var old = document.getElementById('avatarBook');
    if (old) { old.remove(); }
    var cur = currentSkin();
    var box = document.createElement('div');
    box.id = 'avatarBook';
    box.className = 'avatar-book';
    var cards = CHARS.map(function (ch, i) {
      var state = unlockState(ch);
      var on = cur === ch.id;
      return '<button class="ab-card' + (state.ok ? ' is-owned' : ' is-locked') + (on ? ' is-on' : '') +
        '" type="button" data-ch="' + i + '">' +
        '<img src="assets/ui/' + ch.id + '.png" alt="' + ch.name + '">' +
        (state.ok ? '' : '<i class="ab-lock">🔒</i>') + '</button>';
    }).join('');
    box.innerHTML = '<div class="ab-paper"><button class="ab-close" type="button" title="关闭">✕</button>' +
      '<h3>头像</h3><div class="ab-grid">' + cards + '</div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (ev) {
      if (ev.target === box || ev.target.classList.contains('ab-close')) {
        box.remove();
        return;
      }
      var card = ev.target.closest ? ev.target.closest('.ab-card') : null;
      if (!card) { return; }
      var ch = CHARS[Number(card.dataset.ch)];
      if (!ch) { return; }
      var state = unlockState(ch);
      if (!state.ok) {
        if (window.DG_Sound) { window.DG_Sound.play('wrong'); }
        return;
      }
      box.remove();
      openDetail(ch, { equip: true });
    });
  }

  window.DG_Collection = { open: open, close: close, openDetail: openDetail, openAvatarPicker: openAvatarPicker };
  if (document.getElementById('screenCollection')) { bind(); }
})();
