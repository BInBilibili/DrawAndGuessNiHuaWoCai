/* 你画我猜 · 网页版
 * 纯静态：双击 index.html 即可玩（素材与词库均来自 Steam 版反编译产物）
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  function sfx(name, opts) { if (window.DG_Sound) { window.DG_Sound.play(name, opts); } }
  var DATA = window.DG_WORDS || { words: [], titles: [] };
var TITLES = [];
  var WORDS = (DATA.words || []).slice();

  var AVATARS = [
    'avt_al4n_basic_head', 'avt_azrael_basic_head', 'avt_gustav_basic_head',
    'avt_hachi_basic_head', 'avt_inx_basic_head', 'avt_lucian_basic_head',
    'avt_lyndel_basic_head', 'avt_marina_basic_head', 'avt_mei_basic_head',
    'avt_metissa_basic_head', 'avt_theo_basic_head', 'avt_tomoko_basic_head'
  ].map(function (n) { return 'assets/avatars/' + n + '.png'; });

  // 皮肤页选中的角色会换成对局里玩家1的头像
  // 称号：按徽章进度给一个（原版称号是成就/任务奖励）
  function myStats() {
    try { return JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { return {}; }
  }

  function myTitle() {
    var st = myStats();
    var games = st.games || 0;
    if (games >= 15) { return '常客'; }
    if (games >= 5) { return '老手'; }
    if (games >= 1) { return '初来乍到'; }
    return '新人';
  }

  function myFrameLevel() {
    var st = myStats();
    return 1 + Math.floor((st.games || 0) / 3);
  }

  function selectedSkinAvatar() {
    var skin = '';
    try {
      var st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {};
      skin = st.current || '';
    } catch (e) { skin = ''; }
    if (!skin) { return ''; }
    var name = String(skin).replace(/^(full|splash)-/, '');
    var idx = AVATARS.indexOf('assets/avatars/avt_' + name + '_basic_head.png');
    return idx === -1 ? '' : AVATARS[idx];
  }

  var COLORS = ['#232323', '#ffffff', '#e74c3c', '#f39c12', '#f1c40f', '#2ecc71',
    '#16a085', '#3498db', '#7c5cbf', '#e84393', '#8b5e34', '#95a5a6'];

  var S = {
    players: [],
    rounds: 5,
    seconds: 80,
    round: 0,
    drawer: 0,
    word: '',
    revealed: [],
    hints: 0,
    skips: 1,
    deadline: 0,
    total: 80,
    tick: null,
    running: false,
    paused: false,
    pausedAt: 0,
    recent: [],
    peekTimer: null
  };

  /* ------------------------------------------------------------------ canvas */
  var canvas = $('#board');
  var ctx = canvas.getContext('2d', { willReadFrequently: true });
  var tool = 'brush';
  var color = COLORS[0];
  var weight = 10;
  var drawing = false;
  var lastPt = null;
  var undoStack = [];
  var redoStack = [];
  var UNDO_MAX = 8;

  function fitCanvas() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) { return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.round(rect.width * dpr);
    var h = Math.round(rect.height * dpr);
    if (w === canvas.width && h === canvas.height) { return; }
    if (gravityBase) { gravityFreezeAndStop(); }

    var keep = null;
    if (canvas.width > 1 && canvas.height > 1) {
      keep = document.createElement('canvas');
      keep.width = canvas.width;
      keep.height = canvas.height;
      keep.getContext('2d').drawImage(canvas, 0, 0);
    }
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (keep) { ctx.drawImage(keep, 0, 0, keep.width, keep.height, 0, 0, w, h); }
    undoStack = [];
    redoStack = [];
  }

  function scaleFactor() {
    var rect = canvas.getBoundingClientRect();
    return rect.width > 0 ? canvas.width / rect.width : 1;
  }

  function pushUndo() {
    try {
      undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (undoStack.length > UNDO_MAX) { undoStack.shift(); }
      redoStack = []; // 原版 UndoSystem：撤销后执行新操作会清空 redo 分支
    } catch (e) { /* canvas too big for the browser: undo silently disabled */ }
  }

  function undo() {
    if (gravityBase) { gravityCommitObject(); }
    var shot = undoStack.pop();
    if (!shot) { return; }
    try {
      redoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (redoStack.length > UNDO_MAX) { redoStack.shift(); }
    } catch (e) {}
    ctx.globalCompositeOperation = 'source-over';
    ctx.putImageData(shot, 0, 0);
    if (gravityBase) {
      if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
      gravityObj = null;
      gravitySyncBaseFromCanvas();
    }
  }

  function redo() {
    if (gravityBase) { gravityCommitObject(); }
    var shot = redoStack.pop();
    if (!shot) { return; }
    try {
      undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (undoStack.length > UNDO_MAX) { undoStack.shift(); }
    } catch (e) {}
    ctx.globalCompositeOperation = 'source-over';
    ctx.putImageData(shot, 0, 0);
    if (gravityBase) {
      if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
      gravityObj = null;
      gravitySyncBaseFromCanvas();
    }
  }
  function broadcastCanvasState() {
    if (!canvasSyncedMode()) { return; }
    try { netSend({ type: 'canvasSnapshot', data: canvas.toDataURL('image/png') }); } catch (e) {}
  }

  function clearBoard() {
    pushUndo();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (gravityBase) {
      if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
      gravityObj = null;
      gravityStrokeBefore = null;
      gravitySyncBaseFromCanvas();
    }
  }

  /* 重力（近似原版 Weight 模式）：新画笔迹成为独立位图，按重力下落并在 2.5 秒后冻结。
   * 原版是每笔 Rigidbody2D/碰撞体刚体（可同时多个、会反弹）；网页只保留本地最近一笔做近似。 */
  var gravityBase = null;
  var gravityBaseCtx = null;
  var gravityBaseData = null;
  var gravityObj = null;
  var gravityRaf = 0;
  var gravityPrev = 0;
  var gravityStrokeBefore = null;

  function gravityCanRun() {
    if (S.modifier !== 'gravity' || !S.running) { return false; }
    if (S.mode === 'guess' || S.mode === 'battle') {
      var me = myPlayerIndex();
      return me < 0 || me === S.drawer;
    }
    if (S.mode === 'chain') { return S.phase === 'chain-draw'; }
    return S.mode === 'robot';
  }
  function gravitySyncBaseFromCanvas() {
    if (!gravityBase) { return; }
    gravityBaseCtx.globalCompositeOperation = 'source-over';
    gravityBaseCtx.clearRect(0, 0, gravityBase.width, gravityBase.height);
    gravityBaseCtx.drawImage(canvas, 0, 0);
    gravityBaseData = gravityBaseCtx.getImageData(0, 0, gravityBase.width, gravityBase.height);
  }
  function gravityStartIfNeeded() {
    if (!gravityCanRun()) { return; }
    if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
    gravityBase = document.createElement('canvas');
    gravityBase.width = canvas.width;
    gravityBase.height = canvas.height;
    gravityBaseCtx = gravityBase.getContext('2d', { willReadFrequently: true });
    gravityObj = null;
    gravityStrokeBefore = null;
    gravitySyncBaseFromCanvas();
  }
  function gravityCommitObject() {
    if (!gravityBase || !gravityBaseCtx || !gravityObj) { return; }
    if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
    var o = gravityObj;
    gravityBaseCtx.globalCompositeOperation = 'source-over';
    gravityBaseCtx.drawImage(o.canvas, o.x, o.y);
    gravityBaseData = gravityBaseCtx.getImageData(0, 0, gravityBase.width, gravityBase.height);
    gravityObj = null;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(gravityBase, 0, 0);
  }
  function gravityFreezeAndStop() {
    if (gravityRaf) { cancelAnimationFrame(gravityRaf); gravityRaf = 0; }
    if (gravityObj) { gravityCommitObject(); }
    gravityBase = null;
    gravityBaseCtx = null;
    gravityBaseData = null;
    gravityObj = null;
    gravityStrokeBefore = null;
  }
  function gravityCanMoveDown(o) {
    for (var i = 0; i < o.bottoms.length; i++) {
      var col = o.bottoms[i];
      var gx = o.x + col.dx;
      var gy = o.y + 1 + col.bottom;
      if (gy >= canvas.height) { return false; }
      if (gx < 0 || gx >= canvas.width) { continue; }
      if (gravityBaseData.data[(gy * canvas.width + gx) * 4 + 3] > 16) { return false; }
    }
    return true;
  }
  function gravitySchedule() {
    if (!gravityRaf) {
      gravityPrev = performance.now();
      gravityRaf = requestAnimationFrame(gravityFrame);
    }
  }
  function gravityFrame(now) {
    gravityRaf = 0;
    if (!gravityBase || !gravityObj || !gravityCanRun()) {
      if (gravityObj) { gravityCommitObject(); }
      return;
    }
    if (drawing) { gravitySchedule(); return; }
    var dt = Math.min(0.05, Math.max(0.001, (now - gravityPrev) / 1000));
    gravityPrev = now;
    var o = gravityObj;
    o.age += dt;
    if (o.age >= 2.5) { gravityCommitObject(); return; }
    o.vy += 1200 * dt;
    o.acc += o.vy * dt;
    var steps = Math.min(120, Math.floor(o.acc));
    o.acc -= steps;
    for (var i = 0; i < steps; i++) {
      if (!gravityCanMoveDown(o)) { gravityCommitObject(); return; }
      o.y += 1;
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(gravityBase, 0, 0);
    ctx.drawImage(o.canvas, o.x, o.y);
    gravitySchedule();
  }
  function gravityLiftCurrentStroke() {
    if (!gravityBase || !gravityStrokeBefore) { return; }
    var before = gravityStrokeBefore;
    gravityStrokeBefore = null;
    if (before.width !== canvas.width || before.height !== canvas.height) { return; }
    var after = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var w = canvas.width, h = canvas.height;
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      var row = y * w;
      for (var x = 0; x < w; x++) {
        var i = (row + x) * 4;
        if (after.data[i] !== before.data[i] || after.data[i + 1] !== before.data[i + 1] ||
            after.data[i + 2] !== before.data[i + 2] || after.data[i + 3] !== before.data[i + 3]) {
          if (x < minX) { minX = x; }
          if (x > maxX) { maxX = x; }
          if (y < minY) { minY = y; }
          if (y > maxY) { maxY = y; }
        }
      }
    }
    if (maxX < minX) { return; }
    var bw = maxX - minX + 1, bh = maxY - minY + 1;
    var cv = document.createElement('canvas');
    cv.width = bw; cv.height = bh;
    var oc = cv.getContext('2d');
    var od = oc.createImageData(bw, bh);
    for (var sy = 0; sy < bh; sy++) {
      for (var sx = 0; sx < bw; sx++) {
        var src = ((minY + sy) * w + (minX + sx)) * 4;
        var dst = (sy * bw + sx) * 4;
        od.data[dst] = after.data[src]; od.data[dst + 1] = after.data[src + 1];
        od.data[dst + 2] = after.data[src + 2]; od.data[dst + 3] = after.data[src + 3];
      }
    }
    oc.putImageData(od, 0, 0);
    var bottoms = [];
    for (var cx = 0; cx < bw; cx++) {
      for (var cy = bh - 1; cy >= 0; cy--) {
        if (od.data[(cy * bw + cx) * 4 + 3] > 16) { bottoms.push({ dx: cx, bottom: cy }); break; }
      }
    }
    // 新笔迹从主画布摘出来，主画布回到落笔前的底图；刚创建的图层从原位置开始落。
    ctx.globalCompositeOperation = 'source-over';
    ctx.putImageData(before, 0, 0);
    gravityObj = { canvas: cv, x: minX, y: minY, bottoms: bottoms, vy: 90, acc: 0, age: 0 };
    gravitySchedule();
  }

  function pointOf(ev) {
    var rect = canvas.getBoundingClientRect();
    var x = (ev.clientX - rect.left) * canvas.width / rect.width;
    var y = (ev.clientY - rect.top) * canvas.height / rect.height;
    if (S.grid > 1) {              // 像素艺术：坐标吸附到网格
      x = Math.round(x / S.grid) * S.grid;
      y = Math.round(y / S.grid) * S.grid;
    }
    return { x: x, y: y };
  }

  // 商店里买的墨水：给笔迹加光晕（原版 Ink 会改绘制表现）
  var INK_STYLES = {
    '金色墨': { glow: 'rgba(242, 176, 30, .9)', blur: 16 },
    '霓虹墨': { glow: 'rgba(63, 169, 245, .95)', blur: 20 },
    '樱花墨': { glow: 'rgba(240, 98, 146, .85)', blur: 14 },
    '翡翠墨': { glow: 'rgba(46, 204, 113, .85)', blur: 14 }
  };

  function currentInk() {
    try {
      var w = JSON.parse(localStorage.getItem('dg_wallet') || '{}') || {};
      return w.inkSelected || '';
    } catch (e) { return ''; }
  }

  function applyStrokeStyle() {
    var k = scaleFactor();
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1, weight * k);
    var ink = tool === 'eraser' ? null : INK_STYLES[currentInk()];
    if (ink) {
      ctx.shadowColor = ink.glow;
      ctx.shadowBlur = ink.blur * k;
    } else {
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
    }
  }

  function stamp(pt) {
    applyStrokeStyle();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function hexToRgb(hex) {
    var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) { return [35, 35, 35]; }
    return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  }

  function floodFill(pt) {
    var w = canvas.width;
    var h = canvas.height;
    var sx = Math.floor(pt.x);
    var sy = Math.floor(pt.y);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) { return; }

    var img = ctx.getImageData(0, 0, w, h);
    var d = img.data;
    var start = (sy * w + sx) * 4;
    var tr = d[start], tg = d[start + 1], tb = d[start + 2], ta = d[start + 3];
    var fill = hexToRgb(color);
    var tol = 42;

    function same(i) {
      return Math.abs(d[i] - tr) <= tol && Math.abs(d[i + 1] - tg) <= tol &&
        Math.abs(d[i + 2] - tb) <= tol && Math.abs(d[i + 3] - ta) <= tol;
    }
    if (same(start) && tr === fill[0] && tg === fill[1] && tb === fill[2] && ta === 255) { return; }

    var stack = [[sx, sy]];
    while (stack.length) {
      var p = stack.pop();
      var x = p[0], y = p[1];
      var row = y * w;
      if (x < 0 || y < 0 || x >= w || y >= h) { continue; }
      var i = (row + x) * 4;
      if (!same(i)) { continue; }

      var left = x, right = x;
      while (left > 0 && same((row + left - 1) * 4)) { left--; }
      while (right < w - 1 && same((row + right + 1) * 4)) { right++; }

      for (var cx = left; cx <= right; cx++) {
        var ci = (row + cx) * 4;
        d[ci] = fill[0]; d[ci + 1] = fill[1]; d[ci + 2] = fill[2]; d[ci + 3] = 255;
      }
      for (var nx = left; nx <= right; nx++) {
        if (y > 0) { var up = ((y - 1) * w + nx) * 4; if (same(up)) { stack.push([nx, y - 1]); } }
        if (y < h - 1) { var dn = ((y + 1) * w + nx) * 4; if (same(dn)) { stack.push([nx, y + 1]); } }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function setTool(next) {
    tool = next;
    Array.prototype.forEach.call(document.querySelectorAll('.tool[data-tool]'), function (btn) {
      btn.classList.toggle('is-active', btn.dataset.tool === next);
    });
  }

  /* ------------------------------------------------------------------- timer */
  function clockEl() { return $('.hud') || $('.clock-wrap'); }

  function isGuestNet() {
    var st = window.DG_Net && DG_Net.state;
    return !!(st && st.connected && !st.isHost);
  }

  function startTimer(durationSecs, noTurnMessage) {
    stopTimer();
    S.lastTick = 0;
    var secs = (typeof durationSecs === 'number' && durationSecs > 0) ? durationSecs : S.seconds;
    S.total = secs;
    S.deadline = performance.now() + secs * 1000;
    paintTimer();
    S.tick = setInterval(paintTimer, 100);
    var net = window.DG_Net && DG_Net.state;
    if (!noTurnMessage && net && net.connected && net.isHost && S.mode !== 'chain' && S.mode !== 'comic') {
      netSend({ type: 'turn', round: S.round, drawer: S.drawer, seconds: S.seconds, mode: S.mode });
    }
    gravityStartIfNeeded();
  }

  function stopTimer() {
    if (S.tick) { clearInterval(S.tick); S.tick = null; }
  }

  /* GamePause：房主可暂停/继续全桌；暂停期间所有截止时间不流逝，其他玩家只显示遮罩。 */
  function syncPauseButton() {
    var b = document.getElementById('pauseBtn');
    if (!b) { return; }
    var ns = window.DG_Net && DG_Net.state;
    var host = !ns || !ns.connected || ns.isHost;
    var show = !!(host && S.mode && S.mode !== 'lounge' && !S.paused);
    b.hidden = !show;
    b.style.display = show ? '' : 'none';
    b.textContent = '⏸';
  }
  function resetPauseState() {
    S.paused = false;
    S.pausedAt = 0;
    var ov = document.getElementById('pauseOverlay');
    if (ov) { ov.hidden = true; }
  }
  function applyPaused(paused) {
    paused = !!paused;
    if (!!S.paused === paused) { return; }
    var now = performance.now();
    if (paused) {
      S.paused = true;
      S.pausedAt = now;
      if (S.chainVoteTimer) { clearTimeout(S.chainVoteTimer); S.chainVoteTimer = null; }
      if (S.chainCurateTimer) { clearTimeout(S.chainCurateTimer); S.chainCurateTimer = null; }
      if (S.comicCurateTimer) { clearTimeout(S.comicCurateTimer); S.comicCurateTimer = null; }
      drawing = false; lastPt = null;
      try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) {}
    } else {
      var delta = Math.max(0, now - (S.pausedAt || now));
      if (S.deadline) { S.deadline += delta; }
      if (S.pickDeadline) { S.pickDeadline += delta; }
      if (S.comicDeadline) { S.comicDeadline += delta; }
      if (S.comicCurateDeadline) { S.comicCurateDeadline += delta; }
      if (S.chainVoteDeadline) { S.chainVoteDeadline += delta; }
      if (S.chainCurateDeadline) { S.chainCurateDeadline += delta; }
      S.paused = false;
      S.pausedAt = 0;
      if (S.phase === 'chain-vote' && S.chainVoteDeadline) { scheduleChainVoteTimeout(); }
      if (S.phase === 'chain-curate' && S.chainCurateDeadline) { scheduleChainCurateTimeout(); }
      if (S.phase === 'comic-curate') {
        if (S.comicCurateDeadline && S.comicCurateKey >= 0) { scheduleComicCurateTimeout(S.comicCurateKey); }
        else { renderComicCuration(); }
      }
      if (S.tick) { paintTimer(); }
      if (S.comicTick) { paintComicPickClock(); }
      if (S.phase === 'comic-curate' && S.comicCurateKey === S.curateIdx) { updateComicCurateCountdown(S.curateIdx); }
    }
    var ns = window.DG_Net && DG_Net.state;
    var host = !ns || !ns.connected || ns.isHost;
    var ov = document.getElementById('pauseOverlay');
    if (ov) { ov.hidden = !S.paused; }
    var sub = document.getElementById('pauseSub');
    if (sub) { sub.textContent = host ? '本局计时已冻结，所有人已暂停。' : '本局已暂停，等待房主继续游戏…'; }
    var resume = document.getElementById('pauseResumeBtn');
    if (resume) { resume.hidden = !host; }
    syncPauseButton();
  }
  function toggleHostPause() {
    var ns = window.DG_Net && DG_Net.state;
    if (ns && ns.connected && !ns.isHost) { return; }
    var nextPaused = !S.paused;
    if (ns && ns.connected) { netSend({ type: 'pause', paused: nextPaused }); }
    applyPaused(nextPaused);
    sfx(nextPaused ? 'tab' : 'click');
  }

  function paintTimer() {
    if (S.paused) { return; }
    var left = Math.max(0, S.deadline - performance.now()) / 1000;
    $('#clock').textContent = Math.ceil(left);
    $('#clockBar').style.width = Math.max(0, Math.min(100, left / S.total * 100)) + '%';
    var clockBox = clockEl();
    if (clockBox) { clockBox.classList.toggle('is-low', left <= 15); }
    var secs = Math.ceil(left);
    if (secs > 0 && secs <= 5 && secs !== S.lastTick) {
      S.lastTick = secs;
      sfx(secs % 2 ? 'tick-high' : 'tick-low', { volume: 0.6 });
    }
    if (left <= 0) {
      // 机器眼由每位玩家各自本地到期后提交画作给房主（原版客户端也各自完成作画）。
      if (S.mode === 'robot' && S.phase === 'ml-draw') { endRound(false, null); }
      else if (isGuestNet() && S.mode !== 'chain' && S.mode !== 'comic') { stopTimer(); }
      else { endRound(false, null); }
    }
  }

  /* -------------------------------------------------------------- game state */
  function playerName(i) { return S.players[i] ? S.players[i].name : ''; }

  function makePlayer(i) {
    var skinAvatar = i === 0 ? selectedSkinAvatar() : '';
    return { name: '玩家' + (i + 1), avatar: skinAvatar || AVATARS[i % AVATARS.length], score: 0 };
  }

  function fullAvatarFor(avatar) {
    var map = {
      'avt_al4n_basic_head': 'full-al4n', 'avt_azrael_basic_head': 'full-azrael',
      'avt_gustav_basic_head': 'full-gustav', 'avt_hachi_basic_head': 'full-hachi',
      'avt_inx_basic_head': 'full-inx', 'avt_lucian_basic_head': 'full-lucian',
      'avt_lyndel_basic_head': 'full-lyndel', 'avt_marina_basic_head': 'full-marina',
      'avt_mei_basic_head': 'full-mei', 'avt_metissa_basic_head': 'full-metissa',
      'avt_theo_basic_head': 'full-theo', 'avt_tomoko_basic_head': 'full-tomoko'
    };
    var key = String(avatar || '').split('/').pop().replace('.png', '');
    return 'assets/ui/' + (map[key] || 'full-al4n') + '.png';
  }

  function openReport(idx) {
    var target = S.players[idx];
    var reasons = ['不当昵称或头像', '消极游戏 / 挂机', '作弊或第三方工具', '其他问题'];
    var box = document.createElement('div');
    box.className = 'skin-detail';
    box.id = 'reportBox';
    box.innerHTML = '<div class="sd-card report-card">' +
      '<b>举报 ' + target.name + '</b>' +
      reasons.map(function (r, i) {
        return '<label class="report-opt"><input type="radio" name="reportReason" value="' + i + '">' + r + '</label>';
      }).join('') +
      '<div class="report-foot"><button class="sd-use" type="button" id="reportSend">提交举报</button>' +
      '<button class="page-btn" type="button" id="reportCancel">取消</button></div></div>';
    document.body.appendChild(box);
    $('#reportCancel').addEventListener('click', function () { box.remove(); });
    $('#reportSend').addEventListener('click', function () {
      sfx('right');
      box.remove();
      log('sys', null, '已提交对 ' + target.name + ' 的举报，感谢反馈');
    });
  }

  function openTileMenu(idx) {
    var old = document.getElementById('tileMenu');
    if (old) { old.remove(); }
    var net = window.DG_Net && DG_Net.state;
    var online = !!(net && net.connected);
    if (online && !net.isHost) { return; }
    if (online && idx === myPlayerIndex()) { return; }
    var target = S.players[idx];
    if (!target) { return; }
    var menu = document.createElement('div');
    menu.id = 'tileMenu';
    menu.className = 'tile-menu';
    menu.innerHTML = '<b>' + target.name + '</b>' +
      '<button type="button" data-act="host">转让房主</button>' +
      '<button type="button" data-act="kick">踢出房间</button>' +
      '<button type="button" data-act="report">举报玩家</button>';
    document.body.appendChild(menu);
    var rect = document.querySelectorAll('.player-tile')[idx].getBoundingClientRect();
    menu.style.left = Math.min(window.innerWidth - 220, rect.left + rect.width / 2 - 100) + 'px';
    menu.style.top = (rect.top + rect.height / 2) + 'px';
    menu.addEventListener('click', function (ev) {
      var act = ev.target.dataset && ev.target.dataset.act;
      if (!act) { return; }
      if (act === 'host') {
        if (online) {
          var tp = net.players[idx];
          if (tp) { DG_Net.transferHost(tp.id); log('sys', null, '已把房主转让给 ' + target.name); }
          menu.remove(); sfx('click'); return;
        }
        var p = S.players.splice(idx, 1)[0];
        S.players.unshift(p);
        log('sys', null, p.name + ' 成为新房主');
      } else if (act === 'report') {
        menu.remove();
        openReport(idx);
        return;
      } else if (act === 'kick') {
        if (online) {
          var kp = net.players[idx];
          if (kp) { DG_Net.kick(kp.id); log('sys', null, '已把 ' + target.name + ' 移出房间'); }
          menu.remove(); sfx('click'); return;
        }
        if (S.players.length <= 2) { log('sys', null, '至少保留 2 名玩家'); menu.remove(); return; }
        var gone = S.players.splice(idx, 1)[0];
        S.drawer = Math.min(S.drawer, S.players.length - 1);
        log('sys', null, gone.name + ' 被移出房间');
      }
      sfx('click');
      menu.remove();
      renderPlayerSetup();
    });
    setTimeout(function () {
      document.addEventListener('click', function close(e) {
        if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', close); }
      });
    }, 0);
  }

  function setLobbyPlayers(names, selfName, hostName) {
    if (!Array.isArray(names) || !names.length) { return; }
    S.players = names.map(function (n, i) {
      var p = makePlayer(i);
      if (n) { p.name = n; }
      p.isSelf = !!selfName && n === selfName;
      p.isHost = !!hostName && n === hostName;
      if (S.avatarArt && S.avatarArt[n]) { p.fullArt = S.avatarArt[n]; }
      return p;
    });
    renderPlayerSetup();
  }

  function broadcastMyAvatar() {
    var idx = myPlayerIndex();
    if (idx < 0) { idx = 0; }
    var me = S.players[idx];
    if (!me) { return; }
    var cur = 'splash-al4n';
    try { cur = JSON.parse(localStorage.getItem('dg_skins') || '{}').current || cur; } catch (e) {}
    var art = 'assets/ui/' + cur + '.png';
    S.avatarArt = S.avatarArt || {};
    S.avatarArt[me.name] = art;
    me.fullArt = art;
    renderPlayerSetup();
    if (window.DG_Net && DG_Net.state.connected) { DG_Net.broadcast({ type: 'avatar', name: me.name, art: art }); }
  }

  function setLobbyReady(list) {
    if (!Array.isArray(list)) { return; }
    var map = {};
    list.forEach(function (p) { map[p.name] = !!p.ready; });
    S.players.forEach(function (p) { p.ready = !!map[p.name]; });
    renderPlayerSetup();
  }

  function renderPlayerSetup() {
    var box = $('#playerSetup');
    box.innerHTML = '';
    S.players.forEach(function (p, i) {
      var tile = document.createElement('div');
      tile.className = 'player-tile' + (p.isHost ? ' is-host' : '') + (p.isSelf ? ' is-me' : '') + (!p.isSelf && !p.isHost ? ' is-other' : '');
      if (p.ready) {
        tile.classList.add('is-ready');
        var rbadge = document.createElement('span'); rbadge.className = 'pt-ready'; rbadge.textContent = '已准备';
        tile.appendChild(rbadge);
      }

      var art = document.createElement('div');
      art.className = 'pt-art';
      var img = document.createElement('img');
      img.src = p.fullArt || fullAvatarFor(p.avatar);
      img.alt = '角色';
      art.appendChild(img);
      tile.appendChild(art);

      if (p.isHost) {
        var crown = document.createElement('span');
        crown.className = 'pt-crown';
        crown.innerHTML = '<img src="assets/ui/host-crown.png" alt="房主">';
        tile.appendChild(crown);
      }

      if (p.isSelf) {
        var frame = document.createElement('span');
        frame.className = 'pt-frame lv-' + Math.min(5, myFrameLevel());
        tile.appendChild(frame);
        var title = document.createElement('span');
        title.className = 'pt-title';
        title.textContent = myTitle();
        tile.appendChild(title);
      }

      var input = document.createElement('input');
      input.className = 'pt-name';
      input.value = p.name;
      input.maxLength = 8;
      input.setAttribute('aria-label', '玩家' + (i + 1) + '名字');
      input.disabled = !p.isSelf;
      input.addEventListener('change', function () {
        if (!p.isSelf) { return; }
        var nm = (input.value || '').trim();
        if (nm && window.DG_Net && DG_Net.state.connected && DG_Net.rename) { DG_Net.rename(nm); }
        if (nm) { try { localStorage.setItem('dg_name', nm); } catch (e) {} }
      });
      input.addEventListener('input', function () {
        p.name = input.value.trim() || ('玩家' + (i + 1));
      });
      tile.appendChild(input);

      var nst0 = window.DG_Net && DG_Net.state;
      var showMore = !p.isSelf && (!nst0 || !nst0.connected || nst0.isHost);
      if (showMore) {
        var more = document.createElement('button');
        more.type = 'button';
        more.className = 'pt-more';
        more.textContent = '⋯';
        more.title = '房主操作';
        more.addEventListener('click', function (ev) {
          ev.stopPropagation();
          openTileMenu(i);
        });
        tile.appendChild(more);
      }
      box.appendChild(tile);
    });

    if ($('#addPlayer')) { $('#addPlayer').style.display = 'none'; }
    if ($('#removePlayer')) { $('#removePlayer').style.display = 'none'; }
  }

  function renderHud() {
    syncPauseButton();
    if ($('#skipBtn')) { $('#skipBtn').style.display = (S.mode === 'lounge') ? '' : 'none'; }
    if (S.mode === 'lounge') { var lcnt = document.querySelector('.lounge-bar .lb-chip'); if (lcnt && lcnt.childNodes.length) { lcnt.childNodes[0].nodeValue = '1 - 16 '; } }
    if ($('#loungeDrawerBtn')) { $('#loungeDrawerBtn').style.display = (S.mode === 'lounge') ? '' : 'none'; }

    var bar = $('#playersBar');
    bar.innerHTML = '';
    S.players.forEach(function (p, i) {
      var chip = document.createElement('div');
      chip.className = 'score-chip' + (i === S.drawer ? ' is-turn' : '');
      var img = document.createElement('img');
      img.src = p.avatar;
      img.alt = '';
      var name = document.createElement('em');
      name.textContent = p.name;
      name.style.fontStyle = 'normal';
      if (i === 0) {
        var ttl = document.createElement('small');
        ttl.className = 'chip-title';
        ttl.textContent = myTitle();
        chip.appendChild(ttl);
      }
      var pts = document.createElement('span');
      pts.textContent = p.score;
      chip.appendChild(img);
      chip.appendChild(name);
      chip.appendChild(pts);
      var isGuessMode = S.mode === 'guess' || S.mode === 'battle';
      if (S.running && isGuessMode) {
        var poss = document.createElement('i');
        poss.className = 'possible-points';
        var idx = S.players.indexOf(p);
        var isDrawer = idx === S.drawer;
        var done = (S.correct || []).indexOf(idx) !== -1;
        poss.textContent = isDrawer ? '可 +' + callerPossible() : (done ? '已猜中' : '可 +' + guesserPossible());
        chip.appendChild(poss);
      }
      bar.appendChild(chip);
    });
    var drawer = S.players[S.drawer];
    if (drawer) {
      $('#drawerFace').src = drawer.avatar;
      $('#drawerName').textContent = drawer.name;
    }
    var mr = S.mode === 'guess' ? Math.max(1, S.players.length) : 1;
    $('#roundNow').textContent = Math.ceil(Math.max(1, S.round) / mr);
    $('#roundTotal').textContent = S.mode === 'guess' ? (S.majorRounds || S.rounds) : S.rounds;
    syncFinishDrawBtn();
  }

  // 原版 IngameDrawModule.SubmitButton / ComicDrawModule.SubmitButtonController：
  // 计时中可提前提交，提交后 timer.RemoveAction()，本轮立即进入等待/推进。
  function syncFinishDrawBtn() {
    var b = document.getElementById('finishDrawBtn');
    if (!b) { return; }
    var on = !!(S.running && (
      (S.mode === 'comic' && S.phase === 'panel') ||
      (S.mode === 'chain' && S.phase === 'chain-draw') ||
      (S.mode === 'robot' && S.phase === 'ml-draw')
    ));
    b.hidden = !on;
    b.style.display = on ? '' : 'none';
    b.disabled = !on;
    if (on) {
      b.textContent = S.mode === 'comic' ? '画完这一格' : (S.mode === 'chain' ? '画完了' : '完成作画');
    }
  }

  function renderGuesserSelect() {
    var sel = $('#guesserSel');
    sel.innerHTML = '';
    S.players.forEach(function (p, i) {
      if (i === S.drawer || S.out.indexOf(i) !== -1) { return; }
      var opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = p.name;
      sel.appendChild(opt);
    });
    if (sel.options.length) {
      sel.selectedIndex = 0;
    }
  }

  function log(kind, player, text) {
    var box = $('#chatlog');
    var row = document.createElement('div');
    row.className = 'msg ' + kind;
    if (player) {
      var img = document.createElement('img');
      img.src = player.avatar;
      img.alt = '';
      row.appendChild(img);
    }
    var bubble = document.createElement('div');
    bubble.className = 'bubble';
    if (kind === 'emote' && player) {
      var eimg = document.createElement('img');
      eimg.className = 'emote-img';
      eimg.src = text;
      eimg.alt = '表情';
      bubble.appendChild(eimg);
    } else if (player) {
      var who = document.createElement('b');
      who.textContent = player.name;
      bubble.appendChild(who);
      bubble.appendChild(document.createTextNode(text));
    } else {
      bubble.textContent = text;
    }
    row.appendChild(bubble);
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
  }

  function resetLog() { $('#chatlog').innerHTML = ''; }

  function masked() {
    return S.word.split('').map(function (ch, i) {
      return S.revealed[i] ? ch : '＿';
    }).join('');
  }

  function pickWord() {
    if (!WORDS.length) { return '苹果'; }
    for (var tries = 0; tries < 60; tries++) {
      var w = WORDS[Math.floor(Math.random() * WORDS.length)];
      if (S.recent.indexOf(w) === -1) {
        S.recent.push(w);
        if (S.recent.length > 40) { S.recent.shift(); }
        return w;
      }
    }
    return WORDS[Math.floor(Math.random() * WORDS.length)];
  }

  function pickTitle() {
    if (!TITLES.length) { return pickWord(); }
    for (var tries = 0; tries < 60; tries++) {
      var w = TITLES[Math.floor(Math.random() * TITLES.length)];
      if (S.recent.indexOf(w) === -1) {
        S.recent.push(w);
        if (S.recent.length > 40) { S.recent.shift(); }
        return w;
      }
    }
    return TITLES[Math.floor(Math.random() * TITLES.length)];
  }

  function lockBoard(locked) {
    $('#boardLock').hidden = !locked;
    canvas.style.cursor = locked ? 'default' : 'crosshair';
    S.boardLocked = locked;
  }

  function setInputEnabled(on) {
    $('#guessInput').disabled = !on;
    $('#guessBtn').disabled = !on;
    $('#guesserSel').disabled = !on;
    $('#peekBtn').disabled = !on;
    $('#hintBtn').disabled = !on;
    $('#skipBtn').disabled = !on;
  }

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[\s\u3000]/g, '')
      .replace(/[\p{P}\p{S}]/gu, '');
  }

  function editDistance(a, b) {
    a = String(a).toLowerCase();
    b = String(b).toLowerCase();
    var m = a.length, n = b.length;
    if (!m) { return n; }
    if (!n) { return m; }
    var prev = new Array(n + 1);
    var cur = new Array(n + 1);
    for (var j = 0; j <= n; j++) { prev[j] = j; }
    for (var i = 1; i <= m; i++) {
      cur[0] = i;
      for (var j2 = 1; j2 <= n; j2++) {
        var cost = a.charAt(i - 1) === b.charAt(j2 - 1) ? 0 : 1;
        cur[j2] = Math.min(prev[j2] + 1, cur[j2 - 1] + 1, prev[j2 - 1] + cost);
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  function matches(guess, word) {
    var g = normalize(guess);
    var w = normalize(word);
    if (!g) { return false; }
    if (g === w) { return true; }
    if (g.length >= 2 && w.indexOf(g) !== -1) { return true; }
    return false;
  }

  /* ------------------------------------------------------------------- rounds */
  var MODES = {
    guess: { name: '竞猜', players: '2 - 16' },
    chain: { name: '接龙', players: '4 - 16' },
    comic: { name: '漫画', players: '2 - 16' },
    robot: { name: '机器眼', players: '1 - 16' },
    lounge: { name: '茶绘', players: '1 - 16' },
    battle: { name: '大逃杀', players: '1 - 16' }
  };
  var ROBOT = { name: '机器眼', avatar: 'assets/ui/mode-robot.png', score: 0, bot: true };

  function modeName() { return (MODES[S.mode] || MODES.guess).name; }
  function activePlayers() {
    return S.players.filter(function (p, i) { return S.out.indexOf(i) === -1; });
  }

  function startGame() {
    S.totals = { strokes: 0, correct: 0, best: null };
    var codeEl = document.getElementById('hudCode');
    if (codeEl) { codeEl.textContent = (window.DG_Net && DG_Net.state && DG_Net.state.room) || (window.DG_CONFIG && window.DG_CONFIG.roomCode) || 'ABCD'; }
    var countEl = document.getElementById('hudCount');
    if (countEl) { countEl.textContent = S.players.length + '/' + (S.maxPlayers || 16); }
    var skinA = selectedSkinAvatar();
    if (skinA && S.players[0]) { S.players[0].avatar = skinA; }
    var cfg = window.DG_CONFIG || {};
    S.mode = MODES[cfg.mode] ? cfg.mode : 'guess';
    resetPauseState();
    S.loungeTopic = cfg.loungeTopic || '';
    S.loungeReadyMap = {};
    S.loungeDrawers = {};
    S.rounds = cfg.rounds || parseInt($('#rounds').value, 10) || 5;
    S.seconds = cfg.seconds || parseInt($('#seconds').value, 10) || 80;
    S.guessSeconds = cfg.guessTime || 30;
    S.modifier = cfg.modifier || 'none';
    S.brushMode = cfg.brush || 'adjustable';
    S.colorMode = cfg.color || 'rgb';
    var appEl = $('#app');
    if (appEl) {
      appEl.classList.toggle('is-fixed-brush', S.brushMode === 'fixed');
      appEl.classList.toggle('is-single-color', S.colorMode === 'single');
    }
    if (S.brushMode === 'fixed') {
      weight = 10;
      if ($('#weight')) { $('#weight').value = '10'; }
      if ($('#weightOut')) { $('#weightOut').textContent = '10'; }
    }
    S.grid = cfg.modifier === 'pixel' ? (cfg.pixelGrain || 24) : 0;
    useWordPool(cfg);

    // 各模式的回合数由模式规则决定
    S.majorRounds = S.rounds;
    if (S.mode === 'guess') { S.rounds = S.majorRounds * Math.max(1, S.players.length); }
    if (S.mode === 'comic') { S.rounds = cfg.comicPanels || S.players.length; }
    if (S.mode === 'chain') {
      var cn = S.players.length - (cfg.provideOwnWords ? 1 : 0);
      var even = Math.max(2, (cn % 2 === 0) ? cn : (cn - 1));
      var cc = cfg.chainCount || 0;
      S.chainLen = cc > 0 ? (even + cc * 2) : (cc < 0 ? Math.min(even, 16 + cc * 2) : even);
      S.rounds = S.chainLen * (S.majorRounds || 3);
    }
    if (S.mode === 'battle') { S.rounds = Math.max(2, S.players.length - 1); }
    S.mlDrawings = [];
    S.mlPicks = {};
    S.mlSubmitted = {};
    S.mlLocalPick = null;
    S.mlEvaluatedRound = 0;
    S.mlResultRows = null;
    if ($('#beginBtn')) { $('#beginBtn').hidden = false; }
    if (S.mode === 'lounge') { S.rounds = 1; }

    if (S.mode === 'guess') {
      var gn = S.players.length;
      S.guessOrders = [];
      for (var gr = 0; gr < (S.majorRounds || 1); gr++) {
        var ord = [];
        for (var gi = 0; gi < gn; gi++) { ord.push(gi); }
        for (var gj = ord.length - 1; gj > 0; gj--) {
          var gk = Math.floor(Math.random() * (gj + 1));
          var gt = ord[gj]; ord[gj] = ord[gk]; ord[gk] = gt;
        }
        S.guessOrders.push(ord);
      }
      if (S.guessOrders[0]) { S.drawer = S.guessOrders[0][0]; }
    }
    S.players.forEach(function (p) { p.score = 0; });
    stopPickTimer();
    S.recent = [];
    S.panels = [];
    S.comics = [];
    S.comicCurators = [];
    S.comicStep = 0;
    S.comicMine = 0;
    S.curateIdx = 0;
    S.chain = [];
    S.chains = [];
    S.chainStep = 0;
    S.chainChain = 0;
    S.votes = {};
    clearChainVoteClock(); clearComicCurateClock(); clearChainCurateClock();
    S.voteOrder = [];
    S.out = [];
    S.round = 1;
    S.drawer = 0;
    S.phase = 'draw';
    S.stats = S.players.map(function () { return { messages: 0, correct: 0, fastest: null, strokes: 0, draws: 0, eraser: 0, undos: 0, clears: 0, colors: {}, guesses: 0, exclaims: 0, dots: 0 }; });
    S.correct = [];
    S.peekWord = false;
    S.wordChoices = [];
    ROBOT.score = 0;

    if ($('#screenFinal')) { $('#screenFinal').hidden = true; }
    $('#app').setAttribute('aria-hidden', 'false');
    $('#app').classList.toggle('is-lounge', S.mode === 'lounge');
    $('#screenSetup').hidden = true;
    resetLog();
    renderHud();
    prepareRound();
    log('sys', null, '游戏模式：' + modeName());
    if (S.modifier === 'invisible') { log('sys', null, '特殊效果：隐形 —— 笔迹会慢慢淡去，画快一点'); }
    if (S.modifier === 'gravity') { log('sys', null, '特殊效果：重力 —— 新画的笔迹会向下坠落，2.5 秒后冻结（网页近似）'); }
  }

  function useWordPool(cfg) {
    if (cfg.wordlist === 'custom' && cfg.customWords && cfg.customWords.length > 2) {
      WORDS = cfg.customWords.slice();
      return;
    }
    if (cfg.wordlist && window.DG_WORDLISTS && window.DG_WORDLISTS[cfg.wordlist]) {
      WORDS = window.DG_WORDLISTS[cfg.wordlist].words.slice();
    }
    TITLES = (window.DG_TITLES && window.DG_TITLES[cfg.wordlist]) ? window.DG_TITLES[cfg.wordlist].titles.slice() : [];
  }

  function resetRoundUi() {
    gravityFreezeAndStop();
    S.running = false;
    stopTimer();
    stopComicPickClock();
    stopFade();
    stopRobot();
    setInputEnabled(false);
    lockBoard(true);
    $('#screenRoundEnd').hidden = true;
    $('#screenFinal').hidden = true;
    $('#guessForm').hidden = false;
    renderHud();
  }

  function prepareRound() {
    S.hints = 0;
    S.correct = [];
    S.peekWord = false;
    S.skips = 1;
    clearBoard();
    resetRoundUi();
    if (S.mode === 'robot') { return mlStartRound(); }
    if (S.mode === 'lounge') { return prepareLounge(); }
    if (S.mode === 'comic') { return prepareComic(); }
    if (S.mode === 'chain') { return prepareChain(); }
    return prepareGuess();
  }

  /* ------------------------------------------------- 竞猜：选词 / 计分 / 提示 */
  function guesserCount() {
    return S.players.filter(function (p, i) { return i !== S.drawer; }).length;
  }

  function currentTimeBonus() {
    if (!S.deadline) { return 0; }
    var remain = Math.max(0, (S.deadline - performance.now()) / 1000);
    var elapsed = Math.max(0, (S.total || 0) - remain);
    return Math.max(0, 6 - Math.floor(elapsed / 10));
  }

  // SyncRoundManager.CurrentScoreGuesser：总人数（含画手）- 已猜中 + 1 + TimeBonus
  function guesserPossible() {
    var done = (S.correct || []).length;
    return Math.max(1, S.players.length - done + 1 + currentTimeBonus());
  }

  // SyncRoundManager.CurrentScoreCaller
  function callerPossible() {
    var done = (S.correct || []).length;
    return done > 0 ? 3 + done : 0;
  }

  function maskedWord() {
    var n = (S.correct || []).length;
    var out = '';
    var k = 0;
    String(S.word || '').split('').forEach(function (ch) {
      if (ch === ' ') { out += ' '; return; }
      out += k < n ? ch : '＿';
      k += 1;
    });
    return out || '＿＿＿';
  }

  function stopPickTimer() {
    if (S.pickTimer) { clearInterval(S.pickTimer); S.pickTimer = null; }
  }
  function startPickTimer(sec, onExpire) {
    stopPickTimer();
    var left = sec;
    S.pickDeadline = performance.now() + sec * 1000;
    var tick = function () {
      if (S.paused) { return; }
      left = Math.max(0, Math.ceil((S.pickDeadline - performance.now()) / 1000));
      var el = document.getElementById('pickCountdown');
      if (el) { el.textContent = '剩余 ' + left + ' 秒（超时随机选词）'; }
      if (left <= 0) {
        stopPickTimer();
        onExpire();
      }
    };
    tick();
    S.pickTimer = setInterval(tick, 250);
  }

  function showOwnWordInput(onDone) {
    $('#wordPickRound').textContent = '第 ' + Math.ceil(S.round / (S.mode === 'guess' ? Math.max(1, S.players.length) : 1)) + ' / ' + (S.mode === 'guess' ? (S.majorRounds || S.rounds) : S.rounds) + ' 回合 · ' + modeName();
    $('#wordPickSub').textContent = S.players[S.drawer].name + '，自己出一个词（1–12 字），其他人看不到。';
    var box = $('#wordPickChoices');
    box.innerHTML = '<div class="own-word">' +
      '<input id="ownWordInput" maxlength="12" placeholder="输入一个词…" autocomplete="off">' +
      '<button id="ownWordGo" type="button">用这个词</button></div>';
    fitPick();
    $('#screenWordPick').hidden = false;
    sfx('paper', { volume: 0.6 });
    var go = function () {
      var v = ($('#ownWordInput').value || '').trim();
      // 原版 TypeWordPrompt.ValidateInput 只要求非空非纯空白；单字中文词（如“鸡”）合法。
      if (v.length < 1) { sfx('wrong', { volume: 0.5 }); return; }
      stopPickTimer();
      $('#screenWordPick').hidden = true;
      onDone(v);
    };
    $('#ownWordGo').addEventListener('click', go);
    $('#ownWordInput').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); go(); }
    });
    $('#ownWordInput').focus();
    var ownPick = function () {
      var w = pickWord();
      S.pickTimer = null;
      $('#screenWordPick').hidden = true;
      onDone(w);
    };
    $('#wordPickSub').textContent = S.players[S.drawer].name + '，自己出一个词（1–12 字），45 秒内输入。';
    startPickTimer(45, ownPick);
  }

  function showWordPicker(onPick, fixedChoices) {
    S.pickCallback = onPick || null;
    var words = Array.isArray(fixedChoices) && fixedChoices.length ? fixedChoices.slice(0, 3) : [];
    var guard = 0;
    while (words.length < 3 && !Array.isArray(fixedChoices) && guard < 60) {
      var w = pickWord();
      if (w && words.indexOf(w) === -1) { words.push(w); }
      guard += 1;
    }
    S.wordChoices = words;
    var box = $('#wordPickChoices');
    box.innerHTML = '';
    words.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'wordpick-btn';
      b.textContent = w;
      b.addEventListener('click', function () { chooseWord(w); });
      box.appendChild(b);
    });
    $('#wordPickSub').textContent = S.players[S.drawer].name + '，从下面 3 个词里选一个来画。';
    $('#wordPickRound').textContent = '第 ' + Math.ceil(S.round / (S.mode === 'guess' ? Math.max(1, S.players.length) : 1)) + ' / ' + (S.mode === 'guess' ? (S.majorRounds || S.rounds) : S.rounds) + ' 回合 · ' + modeName();
    fitPick();
    $('#screenWordPick').hidden = false;
    startPickTimer(15, function () {
      if (!words.length) { return; }
      var w = words[Math.floor(Math.random() * words.length)];
      log('sys', null, '选词超时，随机选了「' + w + '」');
      chooseWord(w);
    });
    sfx('paper', { volume: 0.6 });
  }

  function chooseWord(w) {
    stopPickTimer();
    S.word = w;
    S.correct = [];
    S.revealed = w.split('').map(function () { return false; });
    $('#screenWordPick').hidden = true;
    S.handoverDone = true;
    var cb = S.pickCallback;
    S.pickCallback = null;
    if (cb) { cb(w); return; }
    // 竞猜：选完词直接进入作画
    renderWordCard();
    beginDrawing();
    log('sys', null, '画手选了词（' + w.length + ' 字）');
  }

  function fitPick() {
    var stage = document.getElementById('wordPickStage');
    if (!stage) { return; }
    var s = Math.min(window.innerWidth / 1100, window.innerHeight / 620);
    stage.style.setProperty('--pick-scale', s);
  }

  /* ---------------------------------------------------------------- 竞猜/机器眼/大逃杀 */
  function prepareGuess() {
    S.phase = 'pick';
    S.word = '';
    S.correct = [];
    S.revealed = [];
    renderWordCard();
    $('#screenHandover').hidden = true;
    var net0 = window.DG_Net && DG_Net.state;
    var online0 = !!(net0 && net0.connected);
    if (online0) {
      if (myPlayerIndex() === S.drawer) {
        if (window.DG_CONFIG && DG_CONFIG.provideOwnWords) {
          showOwnWordInput(function (w) {
            S.word = w;
            S.correct = [];
            netSend({ type: 'wordPick', word: w, round: S.round, drawer: S.drawer });
            renderWordCard();
            beginDrawing();
          });
          return;
        }
        showWordPicker(function (w) {
          S.word = w;
          netSend({ type: 'wordPick', word: w, round: S.round, drawer: S.drawer });
          beginDrawing();
        });
        return;
      }
      $('#screenWordPick').hidden = true;
      log('sys', null, '等待 ' + S.players[S.drawer].name + ' 选词…');
      return;
    }
    if (window.DG_CONFIG && window.DG_CONFIG.provideOwnWords) {
      showOwnWordInput(function (w) {
        S.word = w;
        S.correct = [];
        renderWordCard();
        beginDrawing();
      });
      return;
    }
    showWordPicker();
  }

  function renderWordCard() {
    var value = $('#wordValue');
    if (value) {
      if (!S.word) {
        value.textContent = '•••';
      } else if (S.peekWord) {
        value.textContent = S.word;
      } else {
        value.textContent = (S.mode === 'guess' || S.mode === 'robot' || S.mode === 'battle')
          ? maskedWord()
          : S.word;
      }
    }
    var hintLeft = $('#hintLeft');
    var skipLeft = $('#skipLeft');
    if (hintLeft) { hintLeft.textContent = String(Math.max(0, 3 - (S.hints || 0))); }
    if (skipLeft) { skipLeft.textContent = String(S.skips || 0); }
    $('#hintBtn').disabled = !S.running || (S.hints || 0) >= 3 || !S.word;
    $('#skipBtn').disabled = !S.running || (S.skips || 0) <= 0 || !S.word;
    $('#peekBtn').disabled = !S.running || !S.word;
  }

  /* ---------------------------------------------------------------- 漫画 */
  function chainFallbackDraw() {
    S.phase = 'chain-draw';
    renderWordCard();
    clearBoard();
    $('#guessForm').hidden = true;
    $('#wordValue').textContent = S.word;
    $('#revealWord').textContent = S.word;
    $('#handoverTitle').textContent = chainPassLabel() + ' · 接龙（作画）';
    $('#handoverSub').textContent = S.players[chainMyIdx()].name + ' 要把「' + S.word + '」画出来。';
    $('#beginBtn').textContent = '开始画';
    $('#screenHandover').hidden = false;
    sfx('paper', { volume: 0.6 });
  }

  function comicMyIdx() { var m = myPlayerIndex(); return m >= 0 ? m : 0; }

  // 漫画的“自己出题”是每位玩家各写自己那本漫画的起始词（原版 ChoosingWord 阶段），
  // 不是各写各的就立刻开画。全员提交到房主后，由房主统一下发词组再一起进入第 1 格。
  function comicAskWord() {
    showOwnWordInput(function (w) {
      var txt = String(w || '').trim().slice(0, 47) || pickTitle();
      S.phase = 'comic-word-wait';
      var net = window.DG_Net && DG_Net.state;
      if (net && net.connected && !net.isHost) {
        netSend({ type: 'comicWord', starter: comicMyIdx(), word: txt });
        mlShowWaiting('漫画 · 等待其他玩家出词', '已提交「' + txt + '」，等待其他人出词…');
      } else {
        comicHostReceiveWord(comicMyIdx(), txt);
      }
    });
  }
  function comicHostReceiveWord(starter, word) {
    if (S.mode !== 'comic' || !S.comics) { return; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.phase !== 'comic-word' && S.phase !== 'comic-word-wait') { return; }
    starter = Number(starter);
    if (!(starter >= 0) || starter >= S.players.length || !S.comics[starter]) { return; }
    if (S.comics[starter].word) { return; }
    S.comics[starter].word = String(word || '').trim().slice(0, 47) || pickTitle();
    var count = 0;
    for (var i = 0; i < S.players.length; i++) { if (S.comics[i] && S.comics[i].word) { count += 1; } }
    if (count < S.players.length) {
      // 房主自己还没选时不能把输入页收掉（可能别人先提交）；房主选完后才显示等待。
      var ownIdx = comicMyIdx();
      if (!S.comics[ownIdx] || !S.comics[ownIdx].word) { return; }
      mlShowWaiting('漫画 · 等待其他玩家出词', '已收到 ' + count + ' / ' + S.players.length + ' 位玩家的词，等待剩余玩家…');
      return;
    }
    S.phase = 'comic-starting';
    var words = S.comics.map(function (c) { return (c && c.word) || ''; });
    netSend({ type: 'comicWordsReady', words: words });
    comicBeginPanel();
  }
  function comicApplyWordsAndStart(words) {
    if (S.mode !== 'comic' || !S.comics || !Array.isArray(words)) { return; }
    if (S.phase !== 'comic-word' && S.phase !== 'comic-word-wait') { return; }
    for (var i = 0; i < S.comics.length; i++) {
      if (S.comics[i]) { S.comics[i].word = String(words[i] || '').trim(); }
    }
    stopPickTimer();
    $('#screenWordPick').hidden = true;
    comicBeginPanel();
  }

  function prepareComic() {
    S.comicPanelCount = S.rounds || 3;
    S.comics = S.players.map(function (p, i) {
      return { starter: i, word: '', panels: [], curatorIdx: -1, curatedPanel: -1 };
    });
    S.comicStep = 0;
    S.phase = 'comic-word';
    S.word = '';
    S.drawer = comicMyIdx();
    S.running = false;
    clearBoard();
    renderWordCard();
    $('#screenHandover').hidden = true;
    $('#guessForm').hidden = true;
    comicAskWord();
  }

  // 原版 ComicDrawScheduleBuilder：第 1 格（currentPanelNum == 1）明确禁止画自己的漫画，
  // 且同一画手相邻两格不重复。这里用固定错位轮转（每 n 格遍历所有漫画）实现这些约束；
  // 原版还会按历史配对随机平衡，网页版保持确定性以便同步/重连更简单。
  function comicOwnerForStep(step, me) {
    var n = Math.max(1, S.players.length);
    return ((me - step - 1) % n + n) % n;
  }

  function comicBeginPanel() {
    var n = S.players.length;
    var me = comicMyIdx();
    var step = S.comicStep || 0;
    var c = comicOwnerForStep(step, me);
    S.comicMine = c;
    S.drawer = me;
    S.round = step + 1;
    S.word = (S.comics[c] && S.comics[c].word) || '';
    S.phase = 'panel';
    stopTimer();
    resetRoundUi();
    clearBoard();
    renderWordCard();
    $('#wordValue').textContent = S.word;
    $('#wordValue').classList.remove('is-hidden');
    $('#revealWord').textContent = S.word;
    $('#screenHandover').hidden = true;
    $('#screenWordPick').hidden = true;
    beginDrawing();
  }

  function comicMaybeAdvance() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    for (var c = 0; c < S.comics.length; c++) {
      if (!S.comics[c].panels[S.comicStep]) { return; }
    }
    if (S.comicStep + 1 >= S.comicPanelCount) {
      // ComicRoundManager：由漫画发起人（starter）在展示后选一格“别人的”最有趣画格，
      // 被选格的作者成为 collaborator，作品首次被购买时额外 +25。
      S.comicCurators = S.comics.map(function (comic) { return comic.starter; });
      netSend({ type: 'comicPresent', curators: S.comicCurators });
      comicStartPresentation();
      return;
    }
    S.comicStep += 1;
    netSend({ type: 'comicGo', step: S.comicStep });
    resetRoundUi();
    comicBeginPanel();
  }

  function comicStartPresentation() {
    clearComicCurateClock();
    S.running = false;
    stopTimer();
    lockBoard(true);
    S.phase = 'comic-curate';
    S.curateIdx = 0;
    S.comicShownCi = -1;
    $('#screenRoundEnd').hidden = false;
    renderComicCuration();
  }

  function comicPanelOrder(n) {
    var order = [];
    for (var i = 0; i < n; i++) { order.push(i); }
    if (window.DG_CONFIG && DG_CONFIG.comicDirection === 'rl') { order.reverse(); }
    return order;
  }

  function comicShowPanel(ci) {
    var comic = S.comics[ci];
    $('#roundEndTitle').textContent = '漫画展示 · 《' + (comic.word || '') + '》';
    $('#roundEndDetail').textContent = '第 ' + (ci + 1) + ' / ' + S.players.length + ' 本 · 作者 ' + S.players[comic.starter].name;
    $('#roundEndWord').textContent = '漫画展示';
    var table = $('#roundEndScores'); table.innerHTML = '';
    var grid = document.createElement('div'); grid.className = 'comic-grid'; table.appendChild(grid);
    $('#nextRoundBtn').hidden = true; $('#nextRoundBtn').style.display = 'none';
    if (!(window.DG_CONFIG && DG_CONFIG.disableTTS)) {
      try { if (window.speechSynthesis) { var u = new SpeechSynthesisUtterance(comic.word || ''); u.lang = 'zh-CN'; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } } catch (e) {}
    }
    var fast = (window.DG_CONFIG && DG_CONFIG.fastShow) ? 350 : 650;
    comicPanelOrder(comic.panels.length).forEach(function (pi, visibleIdx) {
      var p = comic.panels[pi];
      if (!p || !p.img) { return; }
      var d = document.createElement('div'); d.className = 'comic-cell is-present';
      d.style.animationDelay = (visibleIdx * fast) + 'ms';
      d.innerHTML = '<img src="' + p.img + '" alt=""><small>' + p.by + '</small>';
      grid.appendChild(d);
    });
    setTimeout(function () {
      S.comicShownCi = ci;
      if (S.phase === 'comic-curate' && S.curateIdx === ci) { renderComicCuration(); }
    }, Math.max(500, comic.panels.length * fast + 350));
  }

  function renderComicCuration() {
    if (S.curateIdx >= S.players.length) { startComicConvention(); return; }
    var ci = S.curateIdx;
    var comic = S.comics[ci];
    if (S.comicShownCi !== ci) { S.comicShownCi = ci; comicShowPanel(ci); return; }
    var n = S.players.length;
    var curatorIdx = (S.comicCurators && typeof S.comicCurators[ci] === 'number') ? S.comicCurators[ci] : (ci + 1) % n;
    $('#roundEndTitle').textContent = '作品评选 · 《' + (comic.word || '') + '》';
    $('#roundEndDetail').textContent = S.players[curatorIdx].name + ' 从合作者的格子中选一格最有趣的作品（入选格作者 +25 分，作品被购买时生效）';
    $('#roundEndWord').textContent = '漫画评选';
    var table = $('#roundEndScores');
    table.innerHTML = '';
    var grid = document.createElement('div');
    grid.className = 'comic-grid';
    var allowOwn = (function () {
      var drawers = {}, count = 0;
      comic.panels.forEach(function (p) { if (p && typeof p.byIdx === 'number' && !drawers[p.byIdx]) { drawers[p.byIdx] = 1; count += 1; } });
      return count <= 1;
    })();
    comicPanelOrder(comic.panels.length).forEach(function (pi) {
      var panel = comic.panels[pi];
      if (!panel || !panel.img) { return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'comic-cell' + (comic.curatedPanel === pi ? ' is-bought' : '');
      b.innerHTML = '<img src="' + panel.img + '" alt=""><small>' + panel.by + '</small>';
      if (panel.byIdx === ci && !allowOwn) {
        b.disabled = true;
        b.title = '不能选择自己画的格子';
      }
      b.addEventListener('click', function () { chooseCuratedPanel(ci, pi); });
      grid.appendChild(b);
    });
    table.appendChild(grid);
    $('#nextRoundBtn').hidden = true;
    armComicCurateClock(ci, comic);
  }

  // ComicRoundManager.GoFromPresentationToCuratorPick：评价阶段 10+格数 秒；
  // ComicRoundCutoffController：到点由房主随机选一格有效合作者画格，作者离线也不阻塞。
  function clearComicCurateClock() {
    if (S.comicCurateTimer) { clearTimeout(S.comicCurateTimer); S.comicCurateTimer = null; }
    if (S.comicCurateTick) { clearInterval(S.comicCurateTick); S.comicCurateTick = null; }
    S.comicCurateDeadline = 0;
    S.comicCurateKey = -1;
  }
  function updateComicCurateCountdown(ci) {
    if (S.paused) { return; }
    if (S.phase !== 'comic-curate' || S.curateIdx !== ci || S.comicCurateKey !== ci) { return; }
    var left = Math.max(0, Math.ceil((S.comicCurateDeadline - performance.now()) / 1000));
    $('#roundEndWord').textContent = '漫画评选 · ' + left + 's';
  }
  function comicCurateTimeout(ci) {
    S.comicCurateTimer = null;
    var comic = S.comics && S.comics[ci];
    if (S.phase !== 'comic-curate' || S.curateIdx !== ci || !comic || comic.curatedPanel >= 0) { return; }
    var drawings = {}, count = 0;
    comic.panels.forEach(function (p) {
      if (p && typeof p.byIdx === 'number' && !drawings[p.byIdx]) { drawings[p.byIdx] = 1; count += 1; }
    });
    var allowOwn = count <= 1;
    var valid = [];
    comic.panels.forEach(function (p, pi) { if (p && p.img && (allowOwn || p.byIdx !== ci)) { valid.push(pi); } });
    if (!valid.length) { comic.panels.forEach(function (p, pi) { if (p && p.img) { valid.push(pi); } }); }
    if (!valid.length) { return; }
    var pi = valid[Math.floor(Math.random() * valid.length)];
    log('sys', null, '评选超时，为《' + (comic.word || '') + '》随机选择 ' + comic.panels[pi].by + ' 的一格');
    applyCurated(ci, pi, true);
  }
  function scheduleComicCurateTimeout(ci) {
    if (S.comicCurateTimer) { clearTimeout(S.comicCurateTimer); S.comicCurateTimer = null; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.phase !== 'comic-curate' || S.curateIdx !== ci || S.comicCurateKey !== ci || !S.comicCurateDeadline) { return; }
    S.comicCurateTimer = setTimeout(function () { comicCurateTimeout(ci); }, Math.max(0, S.comicCurateDeadline - performance.now()));
  }
  function armComicCurateClock(ci, comic) {
    if (S.paused) { return; }
    if (S.comicCurateKey === ci && (S.comicCurateTimer || S.comicCurateTick)) { return; }
    clearComicCurateClock();
    S.comicCurateKey = ci;
    S.comicCurateDeadline = performance.now() + (10 + comic.panels.length) * 1000;
    S.comicCurateTick = setInterval(function () { updateComicCurateCountdown(ci); }, 250);
    updateComicCurateCountdown(ci);
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    scheduleComicCurateTimeout(ci);
  }

  function chooseCuratedPanel(ci, pi) {
    var comic = S.comics[ci];
    var panel = comic && comic.panels[pi];
    if (!panel) { return; }
    var drawers = {}, uniqueDrawers = 0;
    (comic.panels || []).forEach(function (p) { if (p && typeof p.byIdx === 'number' && !drawers[p.byIdx]) { drawers[p.byIdx] = 1; uniqueDrawers += 1; } });
    if (panel.byIdx === ci && uniqueDrawers > 1) {
      log('sys', null, '不能选择自己画的格子，请选合作者的一格');
      return;
    }
    var curatorIdx = (S.comicCurators && typeof S.comicCurators[ci] === 'number') ? S.comicCurators[ci] : (ci + 1) % S.players.length;
    if (window.DG_Net && DG_Net.state.connected && myPlayerIndex() >= 0 && myPlayerIndex() !== curatorIdx) {
      log('sys', null, '由 ' + S.players[curatorIdx].name + ' 评选');
      return;
    }
    applyCurated(ci, pi, true);
  }

  function applyCurated(ci, pi, send) {
    var comic = S.comics && S.comics[ci];
    var panel = comic && comic.panels[pi];
    if (!comic || !panel || comic.curatedPanel >= 0) { return; }
    clearComicCurateClock();
    comic.curatedPanel = pi;
    comic.curatorIdx = panel.byIdx;
    log('sys', null, '《' + (comic.word || '') + '》选中 ' + panel.by + ' 的一格（入选格作者 +25，待购买结算）');
    if (send) { netSend({ type: 'comicCurated', ci: ci, panelIdx: pi }); }
    if (S.phase === 'comic-curate' && ci === S.curateIdx) {
      S.curateIdx = ci + 1;
      renderComicCuration();
    }
  }

  /* ---------------------------------------------------------------- 接龙 */
  function chainPassLabel() {
    var step = ((S.round - 1) % S.chainLen) + 1;
    var pass = Math.floor((S.round - 1) / S.chainLen) + 1;
    var total = Math.max(1, Math.round(S.rounds / S.chainLen));
    return '第 ' + pass + ' / ' + total + ' 回合 · 第 ' + step + ' / ' + S.chainLen + ' 步';
  }

  function chainMyIdx() {
    var m = myPlayerIndex();
    return m >= 0 ? m : 0;
  }

  function initChainRound() {
    S.chains = S.players.map(function (p, i) { return { starter: i, word: '', items: [] }; });
    S.chainStep = 0;
  }

  function prepareChain() {
    var n = S.players.length;
    var step = (S.round - 1) % S.chainLen;
    if (step === 0 || !S.chains || S.chains.length !== n) { initChainRound(); }
    S.chainStep = step;
    var me = chainMyIdx();
    S.drawer = me;
    var c = ((me - step) % n + n) % n;
    S.chainChain = c;
    var actor = S.players[me];

    if (step === 0) {
      S.phase = 'chain-draw';
      $('#screenHandover').hidden = true;
      if (window.DG_CONFIG && window.DG_CONFIG.provideOwnWords) {
        showOwnWordInput(function (w) {
          S.word = w;
          S.chains[me].word = w;
          chainFallbackDraw();
        });
        return;
      }
      showWordPicker(function (w) {
        S.word = w;
        S.chains[me].word = w;
        chainFallbackDraw();
      });
      return;
    }

    var prev = S.chains[c] && S.chains[c].items[step - 1];
    if (prev && prev.kind === 'draw') {
      // 描述上一位玩家传来的画
      S.phase = 'chain-describe';
      S.word = '';
      if (prev.img) { drawImageUrl(prev.img); }
      $('#guessForm').hidden = false;
      $('#wordValue').textContent = '？';
      $('#wordValue').classList.add('is-hidden');
      $('#revealWord').textContent = '？';
      $('#handoverTitle').textContent = chainPassLabel() + ' · 接龙（猜词）';
      $('#handoverSub').textContent = actor.name + ' 看这张画，写下你觉得画的是什么。';
      $('#beginBtn').textContent = '我想好了';
    } else {
      // 画上一位玩家写下的词
      S.phase = 'chain-draw';
      S.word = (prev && prev.value) || pickWord();
      clearBoard();
      $('#guessForm').hidden = true;
      $('#wordValue').textContent = S.word;
      $('#wordValue').classList.remove('is-hidden');
      $('#revealWord').textContent = S.word;
      $('#handoverTitle').textContent = chainPassLabel() + ' · 接龙（作画）';
      $('#handoverSub').textContent = actor.name + ' 要把「' + S.word + '」画出来。';
      $('#beginBtn').textContent = '开始画';
    }
    renderWordCard();
    $('#screenHandover').hidden = false;
    sfx('paper', { volume: 0.6 });
  }

  function chainScoreItem(item, c) {
    var chain = S.chains && S.chains[c];
    if (!item || !chain || !chain.word || item.kind !== 'text') { return; }
    if (!matches(item.value || '', chain.word)) { return; }
    var actor = S.players[item.byIdx];
    var starter = S.players[chain.starter];
    if (!actor) { return; }
    actor.score += 1;
    if (starter && starter !== actor) { starter.score += 2; }
    log('good', actor, item.value + '（猜对原词 +1，起始人 +2）');
    bumpPlayStats({ chainCorrect: 1 });
    broadcastScores();
  }

  function trophyCounts() {
    try { return JSON.parse(localStorage.getItem('dg_trophies') || '{}') || {}; } catch (e) { return {}; }
  }
  function showTrophyBadge() {
    var cnt = trophyCounts().chain || 0;
    var el = document.getElementById('trophyBadge');
    if (cnt <= 0) { if (el) { el.hidden = true; } return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'trophyBadge'; el.className = 'trophy-badge';
      document.body.appendChild(el);
    }
    el.innerHTML = '<img src="assets/ui/trophy.png" alt=""><b>接龙奖杯 ×' + cnt + '</b>';
    el.hidden = false;
    el.classList.remove('is-pop'); void el.offsetWidth; el.classList.add('is-pop');
  }
  function awardTrophy(kind, id) {
    if (id) {
      try {
        var seen = JSON.parse(localStorage.getItem('dg_trophy_seen') || '[]') || [];
        if (seen.indexOf(id) !== -1) { return; }
        seen.push(id); if (seen.length > 400) { seen = seen.slice(-400); }
        localStorage.setItem('dg_trophy_seen', JSON.stringify(seen));
      } catch (e) {}
    }
    var tp = trophyCounts();
    tp[kind] = (tp[kind] || 0) + 1;
    try { localStorage.setItem('dg_trophies', JSON.stringify(tp)); } catch (e) {}
    showTrophyBadge();
    log('good', null, '🏆 获得接龙奖杯 ×' + tp[kind]);
  }


  function abortGameToLobby(msg) {
    clearChainVoteClock(); clearComicCurateClock(); clearChainCurateClock();
    resetPauseState();
    gravityFreezeAndStop();
    stopTimer(); S.running = false;
    try { window.dispatchEvent(new CustomEvent('dg-abort-lobby', { detail: { msg: msg || '人数不足，本局结束，返回房间' } })); } catch (e) {}
  }
  function resumeTimerIfNeeded() {
    if (!S.running) { return; }
    if (S.tick) { return; }
    if (S.deadline && S.deadline > performance.now()) {
      S.tick = setInterval(paintTimer, 100);
      return;
    }
    try { endRound(false, null); } catch (e) {}
  }
  function resumeHostAuthority() {
    if (!S.mode) { return; }
    if (S.mode === 'lounge') { loungeCheckReady(); return; }
    if (S.mode === 'guess') {
      if (S.phase === 'pick') {
        if (myPlayerIndex() === S.drawer) { try { prepareGuess(); } catch (e) {} }
        return;
      }
      resumeTimerIfNeeded();
      return;
    }
    if (S.mode === 'chain' || S.mode === 'comic') {
      netSend({ type: 'hostRestartRound' });
      hostRestartRoundLocal();
      return;
    }
    if (S.mode === 'robot' || S.mode === 'battle') {
      netSend({ type: 'hostRestartRound' });
      hostRestartRoundLocal();
      return;
    }
  }
  function hostRestartRoundLocal() {
    stopTimer();
    S.running = false;
    lockBoard(true);
    if (S.mode === 'chain') {
      var per = S.chainLen || S.players.length;
      S.round = Math.floor((S.round - 1) / per) * per + 1;
      initChainRound();
      resetRoundUi();
      prepareChain();
    } else if (S.mode === 'comic') {
      S.round = 1;
      resetRoundUi();
      prepareComic();
    } else if (S.mode === 'robot') {
      S.mlDrawings = [];
      S.mlPicks = {};
      S.mlSubmitted = {};
      S.mlEvaluatedRound = 0;
      resetRoundUi();
      prepareRound();
    } else if (S.mode === 'battle') {
      S.out = [];
      S.round = 1;
      S.rounds = Math.max(2, S.players.length - 1);
      resetRoundUi();
      prepareRound();
    }
  }



  function loungeExportFileName(name, ext) {
    var stamp = '茶绘_' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    var base = String(name == null ? '' : name)
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim();
    if (!base) { base = stamp; }
    if (base.toLowerCase().slice(-ext.length) === ext.toLowerCase()) { return base; }
    return base + ext;
  }
  function getLoungePngData() {
    try { return canvas.toDataURL('image/png'); } catch (e) { return ''; }
  }
  function downloadLoungeFile(fileName, href) {
    var a = document.createElement('a');
    a.download = fileName;
    a.href = href;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function exportLoungePng(name) {
    try {
      var data = getLoungePngData();
      if (!data) { return false; }
      downloadLoungeFile(loungeExportFileName(name, '.png'), data);
      log('sys', null, '已导出当前画布 PNG');
      return true;
    } catch (e) { try { log('sys', null, '导出失败'); } catch (x) {} return false; }
  }
  function exportLoungeSvg(name) {
    try {
      var data = getLoungePngData();
      if (!data) { return false; }
      // 原版按笔画导出矢量化 SVG；当前画布是位图，因此这里是内嵌 PNG 的 SVG。
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.width + '" height="' + canvas.height +
        '" viewBox="0 0 ' + canvas.width + ' ' + canvas.height + '"><image width="' + canvas.width +
        '" height="' + canvas.height + '" href="' + data + '"/></svg>';
      downloadLoungeFile(loungeExportFileName(name, '.svg'),
        'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
      log('sys', null, '已导出当前画布 SVG（内嵌 PNG）');
      return true;
    } catch (e) { try { log('sys', null, '导出失败'); } catch (x) {} return false; }
  }

  function handleOfflinePlayers(list) {
    if (!Array.isArray(list)) { return; }
    var byName = {};
    list.forEach(function (p) { byName[p.name] = p; });
    (S.players || []).forEach(function (p) {
      var np = byName[p.name];
      var off = np ? !!np.offline : true;
      if (off && !p.offline) { p.offline = true; log('sys', null, p.name + ' 掉线，等待重连…'); }
      if (!off && p.offline) { p.offline = false; log('sys', null, p.name + ' 已重新连接'); }
    });
  }
  function beginReconnect() {
    S._rejoinPending = true;
    netSend({ type: 'needSnapshot', to: (window.DG_Net && DG_Net.state.id) || '' });
    log('sys', null, '正在从房主恢复对局状态…');
  }
  function buildSnapshot() {
    var snap;
    try { snap = JSON.parse(JSON.stringify(S)); } catch (e) { snap = null; }
    if (!snap) { return null; }
    delete snap.tick; delete snap._rejoinPending;
    return { snap: snap, board: canvas.toDataURL('image/jpeg', 0.75), left: S.running ? Math.max(0, (S.deadline - performance.now()) / 1000) : 0 };
  }
  function applySnapshot(d) {
    if (!d || !d.snap) { return; }
    var snap = d.snap;
    Object.keys(S).forEach(function (k) { if (!(k in snap)) { delete S[k]; } });
    Object.keys(snap).forEach(function (k) { S[k] = snap[k]; });
    var me = (DG_Net.state.players.filter(function (p) { return p.id === DG_Net.state.id; })[0] || {}).name || '';
    var hn = (DG_Net.state.players.filter(function (p) { return p.id === DG_Net.state.hostId; })[0] || {}).name || '';
    S.players.forEach(function (p) { p.isSelf = p.name === me; p.isHost = p.name === hn; p.offline = false; });
    var appEl = document.getElementById('app');
    if (appEl) { appEl.setAttribute('aria-hidden', 'false'); }
    var setupEl = document.getElementById('screenSetup');
    if (setupEl) { setupEl.hidden = true; }
    ['screenWordPick', 'screenHandover', 'screenRoundEnd', 'screenFinal'].forEach(function (id) { var el = document.getElementById(id); if (el) { el.hidden = true; } });
    renderWordCard(); renderHud(); renderPlayerSetup();
    if (d.board && S.mode !== 'robot') {
      var img = new Image();
      img.onload = function () { ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); };
      img.src = d.board;
    }
    S.tick = null;
    if (S.mode === 'chain') {
      var cmi = chainMyIdx(); var cstep = (S.round - 1) % S.chainLen; var cn2 = S.players.length;
      var cc2 = ((cmi - cstep) % cn2 + cn2) % cn2;
      S.chainStep = cstep; S.chainChain = cc2; S.running = false; stopTimer();
      window.__rsDiag = { cmi: cmi, cstep: cstep, cc2: cc2, n: cn2, len: (S.chains && S.chains[cc2] && S.chains[cc2].items.length), val: !!(S.chains && S.chains[cc2] && S.chains[cc2].items[cstep]), round: S.round, chainLen: S.chainLen, items: (S.chains||[]).map(function(c){return c.items.length;}) };
      if (S.chains && S.chains[cc2] && S.chains[cc2].items[cstep]) {
        lockBoard(true); renderHud(); log('sys', null, '已提交本步，等待其他玩家…');
      } else { try { resetRoundUi(); prepareChain(); window.__rsOk = true; } catch (e) { window.__rsErr = (e && (e.message + ' | ' + e.stack)) || String(e); } }
      return;
    }
    if (S.mode === 'comic') {
      var mci = myPlayerIndex(); if (mci < 0) { mci = 0; }
      S.drawer = mci;
      var mcn = S.players.length || 1;
      S.comicMine = comicOwnerForStep(S.comicStep || 0, mci);
      if (S.comics && S.comics[S.comicMine]) { S.word = S.comics[S.comicMine].word || S.word; }
    }
    if (S.mode === 'robot') {
      // 机器眼各阶段都由房主权威状态驱动；不能落到通用 beginDrawing()（那会走旧伪机器人流程）。
      stopTimer(); stopFade();
      if (S.phase === 'ml-draw' && S.running) {
        var mlLeft = d.left || 0;
        mlApplyDrawPhase(S.round, S.mlChoices, S.mlPicks, S.mlChoiceIds);
        S.deadline = performance.now() + mlLeft * 1000;
        S.total = Math.max(1, mlLeft);
        paintTimer();
      } else if (S.phase === 'ml-choose') {
        if (S.mlChoices && S.mlChoices.length === 3) { mlOpenChooser(); }
        else { mlStartRound(); }
      } else if (S.phase === 'ml-wait' || S.phase === 'ml-eval-wait' || S.phase === 'ml-analyzing') {
        S.running = false;
        lockBoard(true);
        setInputEnabled(false);
        mlShowWaiting('机器眼 · 等待结算', '等待房主运行 ONNX 识别模型…');
      } else if (S.phase === 'ml-result') {
        S.running = false;
        lockBoard(true);
        setInputEnabled(false);
        if (S.mlResultRows && S.mlResultRows.length) {
          showRoundEnd({ title: '机器眼识别结果', detail: '已恢复上回合识别结果。', word: '—', rows: S.players });
          renderMLRows(S.mlResultRows, true);
        }
      }
      log('sys', null, '已恢复机器眼对局状态');
      return;
    }
    if (S.running) {
      var oldLeft = d.left || 0;
      beginDrawing();
      S.deadline = performance.now() + oldLeft * 1000;
      S.total = Math.max(1, oldLeft);
      paintTimer();
    } else if (S.phase === 'chain-vote') { renderChainVote(); }
    log('sys', null, '已恢复对局状态');
  }


  function handleNetLeft(d) {
    if (!d) { return; }
    var setup = document.getElementById('screenSetup');
    if (!setup || !setup.hidden) { return; }
    var idx = -1;
    for (var i = 0; i < S.players.length; i++) { if (S.players[i].name === d.name) { idx = i; break; } }
    if (idx < 0) { return; }
    log('sys', null, (d.name || '玩家') + ' 离开了房间');
    var wasDrawer = S.drawer === idx;
    S.players.splice(idx, 1);
    if (S.mode === 'lounge') { loungeUpdateReadyUi(); }
    if (!S.players.length) { abortGameToLobby('房间没有玩家了'); return; }
    if (S.drawer > idx) { S.drawer -= 1; }
    if (S.drawer >= S.players.length) { S.drawer = 0; }
    var mins = { guess: 2, comic: 2, chain: 4, robot: 1, lounge: 1, battle: 1 };
    if (S.players.length < (mins[S.mode] || 1)) {
      var net = window.DG_Net && DG_Net.state;
      if (!net || !net.connected || net.isHost) { netSend({ type: 'abortLobby', reason: '人数不足，本局结束，返回房间' }); abortGameToLobby(); }
      else { S.pendingAbort = true; }
      return;
    }
    if (wasDrawer && (S.mode === 'guess' || S.mode === 'battle') && S.running) {
      var hn2 = window.DG_Net && DG_Net.state;
      if (!hn2 || !hn2.connected || hn2.isHost) {
        try { finishGuessTurn(false, null); } catch (e) {}
      }
    }
  }

  function chainStartVote() {
    S.phase = 'chain-vote'; S.voteChainIdx = 0; S.voteTally = {};
    netSend({ type: 'chainVote', ci: 0 });
    armChainVoteClock();
    renderChainVote();
  }
  // ChainRoundCutoffController：PresentAndVote 16 秒；缺票自动按“同意”补票。
  function clearChainVoteClock() {
    if (S.chainVoteTimer) { clearTimeout(S.chainVoteTimer); S.chainVoteTimer = null; }
    S.chainVoteDeadline = 0;
  }
  function chainVoteTimeout(ci) {
    S.chainVoteTimer = null;
    if (S.phase !== 'chain-vote' || S.voteChainIdx !== ci) { return; }
    var t = chainVoteTallyFor(ci);
    for (var i = 0; i < S.players.length; i++) {
      if (S.phase !== 'chain-vote' || S.voteChainIdx !== ci) { return; }
      if (!t.voters[i]) { chainAddVote(ci, i, true); }
    }
  }
  function scheduleChainVoteTimeout() {
    if (S.chainVoteTimer) { clearTimeout(S.chainVoteTimer); S.chainVoteTimer = null; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.phase !== 'chain-vote' || !S.chainVoteDeadline) { return; }
    var ci = S.voteChainIdx;
    S.chainVoteTimer = setTimeout(function () { chainVoteTimeout(ci); }, Math.max(0, S.chainVoteDeadline - performance.now()));
  }
  function armChainVoteClock() {
    if (S.chainVoteTimer) { clearTimeout(S.chainVoteTimer); S.chainVoteTimer = null; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.phase !== 'chain-vote') { return; }
    S.chainVoteDeadline = performance.now() + 16000;
    scheduleChainVoteTimeout();
  }
  function chainVoteTallyFor(ci) {
    if (!S.voteTally[ci]) { S.voteTally[ci] = { yes: 0, no: 0, voters: {} }; }
    return S.voteTally[ci];
  }
  function chainCurateCandidates(ci) {
    var c = S.chains && S.chains[ci];
    if (!c) { return []; }
    var drawers = {}, distinct = 0;
    (c.items || []).forEach(function (it) {
      if (it && it.kind === 'draw' && typeof it.byIdx === 'number' && !drawers[it.byIdx]) { drawers[it.byIdx] = 1; distinct += 1; }
    });
    var out = [];
    (c.items || []).forEach(function (it, idx) {
      if (it && it.kind === 'draw' && it.img && (distinct <= 1 || it.byIdx !== c.starter)) { out.push(idx); }
    });
    return out;
  }
  function buildChainReplay(ci, curate) {
    var c = S.chains[ci];
    var wrap = document.createElement('div');
    wrap.className = 'chain-replay';
    var start = document.createElement('div');
    start.className = 'chain-step is-word';
    var sk = document.createElement('small');
    sk.textContent = '起始词 · ' + S.players[c.starter].name;
    var sb = document.createElement('b');
    sb.textContent = c.word || '—';
    start.appendChild(sk); start.appendChild(sb);
    wrap.appendChild(start);
    var candidates = chainCurateCandidates(ci), allowed = {};
    candidates.forEach(function (idx) { allowed[idx] = true; });
    var canPick = !!(curate && chainMyIdx() === c.starter && !S.chainCuratePending);
    (c.items || []).forEach(function (it, idx) {
      if (!it) { return; }
      var d;
      if (it.kind === 'draw') {
        if (curate) {
          d = document.createElement('button');
          d.type = 'button';
          d.disabled = !(canPick && allowed[idx]);
          if (!d.disabled) { d.addEventListener('click', function () { chainChooseCurate(ci, idx); }); }
        } else {
          d = document.createElement('div');
        }
        d.className = 'chain-step is-draw';
        if (it.img) {
          var img = document.createElement('img');
          img.src = it.img; img.alt = '';
          d.appendChild(img);
        }
        var ds = document.createElement('small');
        ds.textContent = '画 · ' + (it.by || '玩家');
        d.appendChild(ds);
      } else {
        d = document.createElement('div');
        d.className = 'chain-step is-text';
        var ts = document.createElement('small');
        ts.textContent = '猜词 · ' + (it.by || '玩家');
        var tb = document.createElement('b');
        tb.textContent = it.value || '（空白）';
        d.appendChild(ts); d.appendChild(tb);
      }
      d.style.animationDelay = (idx * 90) + 'ms';
      wrap.appendChild(d);
    });
    return wrap;
  }
  function renderChainVote() {
    if (S.phase !== 'chain-vote') { return; }
    if (S.voteChainIdx >= S.chains.length) { $('#screenRoundEnd').hidden = true; return; }
    var c = S.chains[S.voteChainIdx]; var last = c.items[S.chainLen - 1] || {};
    $('#roundEndTitle').textContent = '接龙投票 · 《' + (c.word || '') + '》';
    $('#roundEndDetail').textContent = '最后一位猜的是「' + (last.value || '') + '」——大家觉得和起始词对上了吗？';
    $('#roundEndWord').textContent = '接龙投票';
    var table = $('#roundEndScores'); table.innerHTML = '';
    table.appendChild(buildChainReplay(S.voteChainIdx, false));
    var t = chainVoteTallyFor(S.voteChainIdx);
    if (t.voters[chainMyIdx()]) {
      var p = document.createElement('p'); p.className = 'page-note'; p.textContent = '已投票，等待其他玩家…'; table.appendChild(p);
    } else {
      var box = document.createElement('div'); box.className = 'comic-grid';
      [['✓ 匹配', true], ['✗ 不匹配', false]].forEach(function (opt) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'comic-cell';
        b.innerHTML = '<small>' + opt[0] + '</small>';
        b.addEventListener('click', function () { chainVoteCast(opt[1]); });
        box.appendChild(b);
      });
      table.appendChild(box);
    }
    $('#nextRoundBtn').hidden = true; $('#screenRoundEnd').hidden = false;
  }
  function chainVoteCast(accept) {
    if (S.phase !== 'chain-vote' || S.voteDoneIdx === S.voteChainIdx) { return; }
    var ci = S.voteChainIdx, me = chainMyIdx();
    chainAddVote(ci, me, !!accept);
    netSend({ type: 'chainVoteCast', ci: ci, accept: !!accept, voter: me });
    renderChainVote();
  }
  function chainAddVote(ci, voter, accept) {
    var t = chainVoteTallyFor(ci);
    if (t.voters[voter]) { return; }
    t.voters[voter] = true;
    if (accept) { t.yes += 1; } else { t.no += 1; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (Object.keys(t.voters).length < S.players.length) { return; }
    var accepted = t.yes >= Math.ceil(S.players.length * 0.64);
    if (accepted) {
      var tid = 'tv-' + Date.now() + '-' + ci + '-' + Math.random().toString(36).slice(2, 7);
      awardTrophy('chain', tid);
      netSend({ type: 'trophy', kind: 'chain', id: tid });
      var starter = S.players[S.chains[ci] && S.chains[ci].starter];
      if (starter) { starter.score += 2; }
      log('good', starter, '接龙投票通过：起始人 +2');
      bumpPlayStats({ chainCorrect: 1 });
      broadcastScores();
    } else { log('bad', null, '接龙投票未通过'); }
    S.chainVoteAccepted = accepted;
    chainAfterVote(ci);
  }
  function chainAfterVote(ci) {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    clearChainVoteClock();
    if (chainCurateCandidates(ci).length) {
      netSend({ type: 'chainCurateStart', ci: ci, accepted: !!S.chainVoteAccepted });
      chainBeginCurate(ci);
      return;
    }
    chainAdvanceAfterVote(ci, false);
  }
  function chainAdvanceAfterVote(ci, quiet) {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    clearChainCurateClock();
    S.phase = 'chain-vote';
    S.voteChainIdx = ci + 1;
    netSend({ type: 'chainVoteNext', ci: S.voteChainIdx, accepted: !!S.chainVoteAccepted, quiet: !!quiet });
    if (S.voteChainIdx >= S.chains.length) { chainVoteFinished(); return; }
    armChainVoteClock();
    renderChainVote();
  }
  function clearChainCurateClock() {
    if (S.chainCurateTimer) { clearTimeout(S.chainCurateTimer); S.chainCurateTimer = null; }
    S.chainCurateDeadline = 0;
    S.chainCurateCi = -1;
    S.chainCuratePending = false;
  }
  function scheduleChainCurateTimeout() {
    if (S.chainCurateTimer) { clearTimeout(S.chainCurateTimer); S.chainCurateTimer = null; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.phase !== 'chain-curate' || !S.chainCurateDeadline) { return; }
    var ci = S.chainCurateCi;
    S.chainCurateTimer = setTimeout(function () {
      S.chainCurateTimer = null;
      if (S.phase === 'chain-curate' && S.chainCurateCi === ci) { chainHostCurate(ci, -1); }
    }, Math.max(0, S.chainCurateDeadline - performance.now()));
  }
  function chainBeginCurate(ci) {
    if (!S.chains || !S.chains[ci]) { return; }
    clearChainCurateClock();
    S.phase = 'chain-curate';
    S.chainCurateCi = ci;
    S.chainCuratePending = false;
    S.chainCurateDeadline = performance.now() + 10000;
    renderChainCurate();
    var net = window.DG_Net && DG_Net.state;
    if (!net || !net.connected || net.isHost) { scheduleChainCurateTimeout(); }
  }
  function renderChainCurate() {
    if (S.phase !== 'chain-curate') { return; }
    var ci = S.chainCurateCi, c = S.chains && S.chains[ci];
    if (!c) { return; }
    var author = S.players[c.starter];
    $('#roundEndTitle').textContent = '接龙评选 · 《' + (c.word || '') + '》';
    $('#roundEndDetail').textContent = (author ? author.name : '链首') + ' 从整条回放中选一格最有趣的画（画者 +1；10 秒后随机）';
    $('#roundEndWord').textContent = '接龙评选';
    var table = $('#roundEndScores');
    table.innerHTML = '';
    table.appendChild(buildChainReplay(ci, true));
    var note = document.createElement('p');
    note.className = 'page-note';
    note.textContent = S.chainCuratePending ? '已提交选择，等待房主确认…' :
      (chainMyIdx() === c.starter ? '点击一张别人的画选择；超时未选会随机选。' : '等待 ' + (author ? author.name : '链首') + ' 选择一格画…');
    table.appendChild(note);
    $('#nextRoundBtn').hidden = true;
    $('#screenRoundEnd').hidden = false;
  }
  function chainChooseCurate(ci, idx) {
    if (S.phase !== 'chain-curate' || S.chainCurateCi !== ci) { return; }
    var c = S.chains && S.chains[ci];
    if (!c || chainMyIdx() !== c.starter) { return; }
    if (chainCurateCandidates(ci).indexOf(idx) === -1) { return; }
    S.chainCuratePending = true;
    renderChainCurate();
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) {
      netSend({ type: 'chainCuratePick', ci: ci, idx: idx });
      return;
    }
    chainHostCurate(ci, idx);
  }
  function chainHostCurate(ci, idx) {
    if (S.phase !== 'chain-curate' || S.chainCurateCi !== ci) { return; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    var valid = chainCurateCandidates(ci);
    if (valid.indexOf(idx) === -1) { idx = valid[Math.floor(Math.random() * valid.length)]; }
    if (typeof idx !== 'number' || idx < 0) { return; }
    var c = S.chains[ci], it = c.items && c.items[idx];
    if (!it || it.kind !== 'draw' || typeof c.curatedIdx === 'number') { return; }
    c.curatedIdx = idx;
    var drawer = S.players[it.byIdx];
    if (drawer) { drawer.score += 1; }
    log('good', drawer, '《' + (c.word || '') + '》链首选中 ' + (it.by || '玩家') + ' 的画：画者 +1');
    netSend({ type: 'chainCurateDone', ci: ci, idx: idx });
    broadcastScores();
    chainAdvanceAfterVote(ci, true);
  }
  function chainVoteFinished() {
    clearChainVoteClock();
    clearChainCurateClock();
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    $('#screenRoundEnd').hidden = true;
    if (S.round >= S.rounds) { finishGame(); return; }
    S.round += 1;
    netSend({ type: 'chainGo', round: S.round });
    resetRoundUi(); prepareChain();
  }

  function chainStoreItem(item) {
    if (!S.chains || !S.chains[S.chainChain]) { return; }
    S.chains[S.chainChain].items[S.chainStep] = item;
    netSend({ type: 'chainItem', c: S.chainChain, step: S.chainStep, item: item });
    chainMaybeAdvance();
  }

  function chainMaybeAdvance() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    for (var i = 0; i < S.chains.length; i++) {
      if (!S.chains[i].items[S.chainStep]) { return; }
    }
    if (S.chainStep + 1 >= S.chainLen) { chainStartVote(); return; }
    if (S.round >= S.rounds) { finishGame(); return; }
    S.round += 1;
    netSend({ type: 'chainGo', round: S.round });
    resetRoundUi();
    prepareChain();
  }

  /* ---------------------------------------------------------------- 茶绘 */
  function prepareLounge() {
    S.phase = 'free';
    S.word = '';
    clearBoard();
    renderWordCard();
    $('#wordValue').textContent = '自由画布';
    $('#wordValue').classList.remove('is-hidden');
    $('#handoverTitle').textContent = '茶绘 · 自由画布';
    $('#handoverSub').textContent = S.loungeTopic ? ('主题「' + S.loungeTopic + '」 · 没有倒计时、不计分，大家一起画。') : '没有词、没有倒计时、不计分。大家一起画，随时可以结束。';
    $('#revealWord').textContent = '☕';
    $('#beginBtn').textContent = '进入画布';
    $('#guessForm').hidden = true;
    $('#skipBtn').textContent = '结束茶绘';
    $('#screenHandover').hidden = false;
    sfx('paper', { volume: 0.6 });
  }

  /* --------------------------------------------------------------- 表情 / 快捷语 */
  var EMOTES = [
    ['em-thumb', '👍'], ['em-praise', '👏'], ['em-like', '❤'],
    ['em-star', '⭐'], ['em-sparks', '✨'], ['em-confetti', '🎉'],
    ['em-skull', '💀'], ['em-sad', '😞']
  ];
  var PHRASES = ['画得好！', '猜到了吗？', '再快一点', '换我画', '笑死', '稳住'];

  function buildEmotePanel() {
    var panel = $('#emotePanel');
    if (!panel) { return; }
    panel.innerHTML = '';
    var grid = document.createElement('div');
    grid.className = 'emote-grid';
    EMOTES.forEach(function (e) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'emote-item';
      b.title = '发表情';
      b.innerHTML = '<img src="assets/ui/' + e[0] + '.png" alt="">';
      b.addEventListener('click', function () {
        sendEmote('assets/ui/' + e[0] + '.png');
      });
      grid.appendChild(b);
    });
    panel.appendChild(grid);
    var quick = document.createElement('div');
    quick.className = 'emote-quick';
    PHRASES.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'emote-say';
      b.textContent = p;
      b.addEventListener('click', function () {
        var who = chatPlayer();
        if (who) { log('bad', who, p); }
        sfx('message', { volume: 0.6 });
        hideEmotePanel();
      });
      quick.appendChild(b);
    });
    panel.appendChild(quick);
  }

  function chatPlayer() {
    // 联机时说话的人必须是本机玩家，不能借用“谁在猜”下拉框变成任意玩家。
    var mine = myPlayerIndex();
    if (mine >= 0 && S.players[mine]) { return S.players[mine]; }
    var idx = parseInt($('#guesserSel').value, 10);
    return S.players[idx] || S.players[(S.drawer + 1) % S.players.length] || S.players[0];
  }

  function bumpEmote() {
    try {
      var st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {};
      st.emotes = (st.emotes || 0) + 1;
      localStorage.setItem('dg_play_stats', JSON.stringify(st));
    } catch (e) {}
  }

  function sendEmote(src) {
    bumpEmote();
    var who = chatPlayer();
    if (who) { log('emote', who, src); }
    netSend({ type: 'emote', src: src, name: (who && who.name) || '' });
    sfx('blip', { volume: 0.6 });
    hideEmotePanel();
  }

  function toggleEmotePanel() {
    var panel = $('#emotePanel');
    if (!panel) { return; }
    if (panel.hidden) {
      buildEmotePanel();
      panel.hidden = false;
      sfx('tab', { volume: 0.5 });
    } else {
      hideEmotePanel();
    }
  }

  function hideEmotePanel() {
    var panel = $('#emotePanel');
    if (panel) { panel.hidden = true; }
  }

  /* ---------------------------------------------------------------- 开始一回合 */
  function myPlayerIndex() {
    var st = window.DG_Net && DG_Net.state;
    if (!st || !st.connected) { return -1; }
    var me = st.players.filter(function (p) { return p.id === st.id; })[0];
    if (!me) { return -1; }
    for (var i = 0; i < S.players.length; i++) {
      if (S.players[i].name === me.name) { return i; }
    }
    return -1;
  }

  function beginDrawing() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost && S.word && S.mode !== 'chain' && S.mode !== 'comic') {
      netSend({ type: 'word', word: S.word, drawer: S.drawer, round: S.round, mode: S.mode });
    }
    $('#screenHandover').hidden = true;
    S.running = true;
    syncFinishDrawBtn();
    renderWordCard();
    if (S.stats && S.stats[S.drawer]) { S.stats[S.drawer].draws += 1; }
    sfx('receive-word');

    if (S.mode === 'lounge') {
      lockBoard(false);
      setInputEnabled(false);
      renderLoungeControls();
      applyLoungeDrawer();
      loungeUpdateReadyUi();
      $('#wordValue').textContent = S.loungeTopic ? ('主题：' + S.loungeTopic) : '自由画布';
      $('#wordValue').classList.remove('is-hidden');
      log('sys', null, S.loungeTopic ? ('茶绘开始 · 主题「' + S.loungeTopic + '」') : '茶绘开始，随便画');
      return;
    }

    if (S.mode === 'chain') {
      if (S.phase === 'chain-describe') {
        lockBoard(true);
        setInputEnabled(true);
        $('#guesserSel').disabled = true;
        $('#guessInput').placeholder = '写下你看到的词…';
        $('#guessInput').focus();
        // 原版 ChainRoundManager 的 Guessing 阶段使用 SGuessTime（设置里的“猜测时间”）。
        startTimer(S.guessSeconds);
        log('sys', null, '轮到 ' + S.players[S.drawer].name + ' 猜上一张画（' + S.guessSeconds + ' 秒）');
        return;
      }
      lockBoard(false);
      setInputEnabled(false);
      startTimer();
      $('#skipBtn').textContent = '画完了';
      $('#skipBtn').disabled = false;
      log('sys', null, '接龙第 ' + S.round + ' 步：' + S.players[S.drawer].name + ' 作画');
      return;
    }

    if (S.mode === 'comic') {
      lockBoard(false);
      setInputEnabled(false);
      startTimer();
      $('#skipBtn').textContent = '画完这一格';
      $('#skipBtn').disabled = false;
      if (S.round > 1 && !(window.DG_CONFIG && DG_CONFIG.comicShowTitle)) {
        $('#wordValue').classList.add('is-hidden');
      }
      log('sys', null, '第 ' + S.round + ' 格：' + S.players[S.drawer].name + ' 作画 · 话题「' + S.word + '」');
      return;
    }

    // 竞猜 / 机器眼 / 大逃杀
    lockBoard(false);
    setInputEnabled(myPlayerIndex() !== S.drawer);
    renderGuesserSelect();
    startTimer();
    if (S.modifier === 'invisible') { startFade(); }
    if (S.mode === 'robot') { startRobot(); }
    $('#skipBtn').textContent = '换词 ' + S.skips;
    sfx('countdown', { volume: 0.5 });
    log('sys', null, '第 ' + S.round + ' 回合开始 · ' + S.players[S.drawer].name + ' 作画（' + S.seconds + ' 秒）');
    $('#guessInput').focus();
  }

  function renderLoungeControls() {
    $('#hintBtn').disabled = true;
    $('#peekBtn').disabled = true;
    $('#skipBtn').disabled = false;
    $('#skipBtn').textContent = '结束茶绘';
  }

  /* 机器眼：定时在聊天里猜 */
  function startRobot() {
    stopRobot();
    S.robotTicks = 0;
    S.robot = setInterval(function () {
      if (!S.running || S.paused) { return; }
      S.robotTicks += 1;
      var pool = WORDS;
      var guess = pool[Math.floor(Math.random() * pool.length)];
      var hit = matches(guess, S.word) || S.robotTicks > 6 && Math.random() < 0.25;
      if (hit) { guess = S.word; }
      log('bad', ROBOT, '机器眼：是「' + guess + '」吗？');
      sfx('blip', { volume: 0.35 });
      if (hit) { endRobotWin(); }
    }, 6500);
  }

  function stopRobot() {
    if (S.robot) { clearInterval(S.robot); S.robot = null; }
  }

  function endRobotWin() {
    if (!S.running) { return; }
    S.running = false;
    stopTimer();
    stopRobot();
    rememberDrawing();
    lockBoard(true);
    setInputEnabled(false);
    $('#wordValue').classList.remove('is-hidden');
    log('bad', null, '机器眼猜中了：' + S.word);
    sfx('wrong');
    showRoundEnd({
      title: '机器眼赢了',
      detail: '答案是「' + S.word + '」，这次被识图机器人抢先了。',
      word: S.word,
      rows: S.players
    });
  }

  /* 隐形效果：画布整体缓慢擦除 */
  function startFade() {
    stopFade();
    S.fade = setInterval(function () {
      if (!S.running || S.paused) { return; }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.055)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
    }, 400);
  }

  function stopFade() {
    if (S.fade) { clearInterval(S.fade); S.fade = null; }
  }

  function rememberDrawing() {
    gravityFreezeAndStop();
    try {
      var items = JSON.parse(localStorage.getItem('dg_drawings') || '[]') || [];
      items.unshift({ t: Date.now(), word: S.word || '茶绘', img: canvas.toDataURL('image/jpeg', 0.55) });
      localStorage.setItem('dg_drawings', JSON.stringify(items.slice(0, 12)));
    } catch (e) { /* 隐私模式或配额不足：忽略 */ }
  }

  function drawImageUrl(url) {
    var img = new Image();
    img.onload = function () {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var k = Math.min(canvas.width / img.width, canvas.height / img.height);
      var w = img.width * k;
      var h = img.height * k;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    };
    img.src = url;
  }

  /* ---------------------------------------------------------------- 回合结束 */
  function endRound(won, guesser) {
    if (!S.running) { return; }
    if (S.mode === 'chain' && S.phase === 'chain-describe') {
      stopTimer();
      // 原版 Guessing 超时后以空答案提交未作答玩家，流程继续而不是停在原地。
      submitChainText('');
      return;
    }

    if (S.mode === 'comic') { finishPanel(); return; }
    if (S.mode === 'robot' && S.phase === 'ml-draw') { finishMLDraw(); return; }
    if (S.mode === 'chain' && S.phase === 'chain-draw') { finishChainDraw(); return; }
    if (S.mode === 'guess' || S.mode === 'robot' || S.mode === 'battle') {
      finishGuessTurn(!!won, guesser);
      return;
    }

    S.running = false;
    stopTimer();
    stopFade();
    stopRobot();
    rememberDrawing();
    setInputEnabled(false);
    lockBoard(true);
    $('#wordValue').classList.remove('is-hidden');

    var drawer = S.players[S.drawer];
    var gained = 0;
    if (won && guesser) {
      gained = S.hints > 0 ? 1 : 2;
      guesser.score += gained;
      drawer.score += 1;
      var gIdx = S.players.indexOf(guesser);
      var gSt = gIdx >= 0 && S.stats ? S.stats[gIdx] : null;
      if (gSt) {
        gSt.correct += 1;
        var elapsed = (S.total - Math.max(0, (S.deadline - performance.now()) / 1000)) * 1000;
        if (gSt.fastest === null || elapsed < gSt.fastest) { gSt.fastest = elapsed; }
      }
      log('good', null, '🎉 ' + guesser.name + ' 猜对了：' + S.word);
      sfx('correct');
      sfx('victory', { volume: 0.75 });
      $('#roundEndTitle').textContent = '猜对了！';
      $('#roundEndDetail').textContent = guesser.name + ' +' + gained + ' 分，' +
        drawer.name + '（画手） +1 分' + (S.hints ? '（用了 ' + S.hints + ' 次提示，得分减半）' : '');
    } else {
      log('bad', null, '⏰ 时间到，答案是：' + S.word);
      sfx('loss');
      $('#roundEndTitle').textContent = '时间到！';
      $('#roundEndDetail').textContent = '没有人猜出来。答案是「' + S.word + '」，' + drawer.name + ' 下次加油。';
    }

    if (S.mode === 'battle') { eliminateLowest(); }

    showRoundEnd({ word: S.word, rows: S.players });
  }

  /* ------------------------------------------------------------ 机器眼（ML） */
  // MLRoundManager.GetScoreChange：预测正确才给分，按置信度 3/2/1，难题 +1
  function mlScoreChange(predictionIdx, confidence, actualIdx, difficult) {
    var bonus = difficult ? 1 : 0;
    if (predictionIdx !== actualIdx) { return 0; }
    if (confidence > 0.9) { return 3 + bonus; }
    if (confidence > 0.6) { return 2 + bonus; }
    return 1 + bonus;
  }

  /* 机器眼：对齐 MLRoundManager —— 全员同时选同一组 3 词、同时作画，房主统一结算。 */
  function mlMyIdx() {
    var i = myPlayerIndex();
    return i >= 0 ? i : 0;
  }
  function mlLocalName() {
    var i = mlMyIdx();
    return S.players[i] ? S.players[i].name : '';
  }
  function mlShowWaiting(title, sub) {
    stopPickTimer();
    $('#screenWordPick').hidden = true;
    $('#screenRoundEnd').hidden = true;
    $('#handoverTitle').textContent = title;
    $('#handoverSub').textContent = sub;
    $('#revealWord').textContent = '…';
    $('#beginBtn').hidden = true;
    $('#screenHandover').hidden = false;
  }
  function mlLabelName(id) {
    if (window.DG_ML && DG_ML.labelName) { return DG_ML.labelName(id); }
    var data = window.DG_ML_LABELS;
    if (data && data.keys && data.keys[id]) { return data.keys[id].replace(/-/g, ' '); }
    return String(id);
  }
  function mlPickChoices() {
    var data = window.DG_ML_LABELS;
    if (data && data.keys && data.keys.length) {
      var easy = [], hard = [];
      for (var i = 0; i < data.keys.length; i++) {
        if (data.difficulty[i] === 'easy') { easy.push(i); } else { hard.push(i); }
      }
      function take(pool) {
        var j = Math.floor(Math.random() * pool.length);
        return pool.splice(j, 1)[0];
      }
      var ids = [take(easy), take(easy), take(hard)];
      return { ids: ids, words: ids.map(mlLabelName) };
    }
    var out = [];
    var guard = 0;
    while (out.length < 3 && guard < 200) {
      var w = pickWord();
      if (w && out.indexOf(w) === -1) { out.push(w); }
      guard += 1;
    }
    while (out.length < 3) { out.push('词语' + (out.length + 1)); }
    return { ids: null, words: out };
  }
  function clearMLDraft() {
    try { sessionStorage.removeItem('dg_ml_draft'); } catch (e) {}
  }
  function saveMLDraft() {
    if (S.mode !== 'robot' || S.phase !== 'ml-draw' || !S.running) { return; }
    try {
      var net = window.DG_Net && DG_Net.state;
      sessionStorage.setItem('dg_ml_draft', JSON.stringify({
        room: (net && net.room) || '', round: S.round, word: S.word, img: canvas.toDataURL('image/png')
      }));
    } catch (e) { /* 存储满或隐私模式：重连时最多丢本地草稿 */ }
  }
  function restoreMLDraft() {
    if (S.mode !== 'robot' || S.phase !== 'ml-draw' || !S.running) { return; }
    try {
      var d = JSON.parse(sessionStorage.getItem('dg_ml_draft') || 'null');
      if (!d || !d.img || d.round !== S.round || d.word !== S.word) { return; }
      var net = window.DG_Net && DG_Net.state;
      if (d.room && net && net.connected && d.room !== net.room) { return; }
      var img = new Image();
      img.onload = function () {
        if (S.mode !== 'robot' || S.phase !== 'ml-draw' || !S.running || S.round !== d.round) { return; }
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = d.img;
    } catch (e) {}
  }
  function mlOpenChooser() {
    S.phase = 'ml-choose';
    S.correct = [];
    S.mlLocalPick = null;
    S.drawer = mlMyIdx();
    renderWordCard();
    renderHud();
    $('#screenRoundEnd').hidden = true;
    $('#screenFinal').hidden = true;
    $('#screenHandover').hidden = true;
    $('#screenWordPick').hidden = true;
    showWordPicker(function (w) {
      if (S.mode !== 'robot' || S.phase !== 'ml-choose') { return; }
      if (S.mlLocalPick !== null && S.mlLocalPick !== undefined) { return; }
      var idx = S.wordChoices.indexOf(w);
      if (idx < 0) { idx = 0; }
      S.mlLocalPick = idx;
      S.mlWordIdx = idx;
      S.word = w;
      var net = window.DG_Net && DG_Net.state;
      if (net && net.connected && !net.isHost) {
        netSend({ type: 'mlPick', round: S.round, name: mlLocalName(), choice: idx });
      } else {
        mlCollectPick(mlMyIdx(), idx);
      }
      if (S.mode === 'robot' && S.phase === 'ml-choose') {
        mlShowWaiting('机器眼 · 已选词', S.mlChoices[idx] + ' · 等待其他玩家选词…');
      }
    }, S.mlChoices);
  }
  function mlStartRound() {
    stopTimer();
    stopPickTimer();
    stopFade();
    stopRobot();
    if (S.mlChooseFallback) { clearTimeout(S.mlChooseFallback); S.mlChooseFallback = null; }
    if (S.mlEvalTimer) { clearTimeout(S.mlEvalTimer); S.mlEvalTimer = null; }
    clearMLDraft();
    S.running = false;
    S.phase = 'ml-choose';
    S.word = '';
    S.correct = [];
    S.mlDrawings = [];
    S.mlPicks = {};
    S.mlSubmitted = {};
    S.mlLocalPick = null;
    S.mlEvaluatedRound = 0;
    S.mlResultRows = null;
    lockBoard(true);
    setInputEnabled(false);
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) {
      mlShowWaiting('机器眼 · 选词', '正在等待房主发来本回合的词…');
      return;
    }
    var round = S.round;
    var choicePack = mlPickChoices();
    S.mlChoices = choicePack.words;
    S.mlChoiceIds = choicePack.ids;
    S.drawer = mlMyIdx();
    if (window.DG_ML && DG_ML.init) { DG_ML.init().catch(function (e) { console.warn('ONNX 预加载失败', e); }); }
    if (net && net.connected) {
      // menu.js 先广播 start 再启动房主本地对局：延后一拍，
      // 保证客机先进入 robot 模式，再收到本回合词表。
      var roundChoices = S.mlChoices.slice();
      var roundChoiceIds = S.mlChoiceIds ? S.mlChoiceIds.slice() : null;
      setTimeout(function () {
        if (S.mode !== 'robot' || S.round !== round || !window.DG_Net || !DG_Net.state.isHost) { return; }
        netSend({ type: 'mlRoundStart', round: round, choices: roundChoices, choiceIds: roundChoiceIds });
      }, 60);
    }
    mlOpenChooser();
    if (net && net.connected) {
      S.mlChooseFallback = setTimeout(function fallbackTick() {
        if (S.paused) { S.mlChooseFallback = setTimeout(fallbackTick, 250); return; }
        if (S.mode !== 'robot' || S.phase !== 'ml-choose' || S.round !== round) { return; }
        S.mlPicks = S.mlPicks || {};
        for (var i = 0; i < S.players.length; i++) {
          if (typeof S.mlPicks[i] !== 'number') { S.mlPicks[i] = Math.floor(Math.random() * 3); }
        }
        mlBeginDrawingPhase();
      }, 15500);
    }
  }
  function mlCollectPick(idx, choice) {
    if (S.mode !== 'robot' || S.phase !== 'ml-choose') { return; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    idx = parseInt(idx, 10);
    if (!(idx >= 0 && idx < S.players.length)) { return; }
    choice = parseInt(choice, 10);
    if (!(choice >= 0 && choice < 3)) { choice = 0; }
    S.mlPicks = S.mlPicks || {};
    if (typeof S.mlPicks[idx] === 'number') { return; }
    S.mlPicks[idx] = choice;
    for (var i = 0; i < S.players.length; i++) {
      if (typeof S.mlPicks[i] !== 'number') { return; }
    }
    mlBeginDrawingPhase();
  }
  function mlBeginDrawingPhase() {
    if (S.mode !== 'robot' || S.phase !== 'ml-choose') { return; }
    if (S.mlChooseFallback) { clearTimeout(S.mlChooseFallback); S.mlChooseFallback = null; }
    stopPickTimer();
    S.mlPicks = S.mlPicks || {};
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost) {
      netSend({ type: 'mlDrawStart', round: S.round, choices: S.mlChoices, choiceIds: S.mlChoiceIds, picks: S.mlPicks });
    }
    mlApplyDrawPhase(S.round, S.mlChoices, S.mlPicks, S.mlChoiceIds);
  }
  function mlApplyDrawPhase(round, choices, picks, choiceIds) {
    if (S.mode !== 'robot') { return; }
    round = parseInt(round, 10);
    if (round !== S.round) { return; }
    if (!Array.isArray(choices) || choices.length < 3) { return; }
    stopPickTimer();
    stopTimer();
    stopFade();
    S.mlChoices = choices.slice(0, 3);
    if (Array.isArray(choiceIds)) { S.mlChoiceIds = choiceIds.slice(0, 3); }
    S.mlPicks = picks || {};
    S.drawer = mlMyIdx();
    var choice = parseInt(S.mlPicks[S.drawer], 10);
    if (!(choice >= 0 && choice < 3)) { choice = 0; }
    S.mlLocalPick = choice;
    S.mlWordIdx = choice;
    S.word = S.mlChoices[choice];
    S.correct = [];
    S.revealed = [];
    resetRoundUi();
    clearBoard();
    S.phase = 'ml-draw';
    S.running = true;
    lockBoard(false);
    setInputEnabled(false);
    $('#screenHandover').hidden = true;
    $('#screenWordPick').hidden = true;
    $('#guessForm').hidden = true;
    renderWordCard();
    renderHud();
    $('#wordValue').textContent = S.word;
    $('#wordValue').classList.remove('is-hidden');
    if (S.stats && S.stats[S.drawer]) { S.stats[S.drawer].draws += 1; }
    startTimer(S.seconds, true);
    if (S.modifier === 'invisible') { startFade(); }
    restoreMLDraft();
    sfx('countdown', { volume: 0.5 });
    log('sys', null, '机器眼：所有人同时作画（' + S.seconds + ' 秒） · 你的词：' + S.word);
  }
  function mlStoreDrawing(d) {
    if (!d || S.mlEvaluatedRound === S.round) { return; }
    var idx = parseInt(d.by, 10);
    if (!(idx >= 0 && idx < S.players.length)) { return; }
    S.mlSubmitted = S.mlSubmitted || {};
    if (S.mlSubmitted[idx]) { return; }
    S.mlSubmitted[idx] = true;
    S.mlDrawings = S.mlDrawings || [];
    S.mlDrawings.push(d);
  }
  function mlMaybeEvaluate() {
    if (S.mode !== 'robot' || S.phase !== 'ml-eval-wait') { return; }
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.mlEvaluatedRound === S.round) { return; }
    if ((S.mlDrawings || []).length < S.players.length) { return; }
    if (S.mlEvalTimer) { clearTimeout(S.mlEvalTimer); S.mlEvalTimer = null; }
    finishMLRound();
  }
  function finishMLDraw() {
    if (!S.running || S.mode !== 'robot' || S.phase !== 'ml-draw') { return; }
    S.running = false;
    syncFinishDrawBtn();
    stopTimer();
    stopFade();
    lockBoard(true);
    setInputEnabled(false);
    var idx = mlMyIdx();
    var d = {
      by: idx,
      name: S.players[idx] ? S.players[idx].name : '',
      word: S.word,
      wordIdx: S.mlWordIdx,
      img: snapshotCanvas(),
      difficult: S.mlWordIdx === 2,
      strokes: (S.stats && S.stats[idx] ? S.stats[idx].strokes : 0),
      colors: (S.stats && S.stats[idx] && S.stats[idx].colors) ? Object.keys(S.stats[idx].colors).length : 0
    };
    clearMLDraft();
    sfx('paper');
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) {
      S.phase = 'ml-wait';
      netSend({ type: 'mlDrawing', round: S.round, drawing: d });
      log('sys', null, '已提交画作，等待房主结算…');
      return;
    }
    S.phase = 'ml-eval-wait';
    mlStoreDrawing(d);
    if (S.mlEvalTimer) { clearTimeout(S.mlEvalTimer); }
    S.mlEvalTimer = setTimeout(function evalTick() {
      if (S.paused) { S.mlEvalTimer = setTimeout(evalTick, 250); return; }
      if (S.mode === 'robot' && S.phase === 'ml-eval-wait' && S.mlEvaluatedRound !== S.round) { finishMLRound(); }
    }, 2000);
    mlMaybeEvaluate();
  }
  function renderMLRows(rows, waiting) {
    var table = $('#roundEndScores');
    table.innerHTML = '';
    (rows || []).forEach(function (r) {
      var card = document.createElement('div');
      card.className = 'ml-row';
      card.innerHTML = '<img src="' + (r.avatar || 'assets/ui/mode-robot.png') + '" alt="">' +
        '<b>' + r.name + '</b>' +
        '<span>词：' + (r.word || '—') + '</span>' +
        '<span>识别：' + (r.prediction || '—') + ' · 置信度 ' + Math.round((r.confidence || 0) * 100) + '%</span>' +
        '<em>+' + (r.gained || 0) + '</em>';
      table.appendChild(card);
    });
    var nb = $('#nextRoundBtn');
    nb.hidden = false;
    nb.disabled = !!waiting;
    nb.textContent = waiting ? '等待房主…' : (S.round >= S.rounds ? '看最终结算' : '下一回合');
  }
  function finishMLRound() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    if (S.mlEvaluatedRound === S.round) { return; }
    S.mlEvaluatedRound = S.round;
    if (S.mlEvalTimer) { clearTimeout(S.mlEvalTimer); S.mlEvalTimer = null; }
    S.running = false;
    S.phase = 'ml-analyzing';
    lockBoard(true);
    setInputEnabled(false);
    var round = S.round;
    var drawings = (S.mlDrawings || []).slice();
    if (window.DG_ML && DG_ML.init) { DG_ML.init().catch(function (e) { console.warn('ONNX 预加载失败', e); }); }
    mlShowWaiting('机器眼识别中…', '正在用原版 FragonardV2 ONNX 模型识别画作，请稍候…');

    function finalize(preds, engine, errorText) {
      if (S.mode !== 'robot' || S.round !== round) { return; }
      var rows = S.players.map(function (p, i) {
        var d = drawings.filter(function (x) { return x.by === i; })[0];
        var pred = preds && preds[i] ? preds[i] : null;
        var confidence = pred ? (Number(pred.confidence) || 0) : 0;
        var actualId = d && S.mlChoiceIds ? S.mlChoiceIds[d.wordIdx] : null;
        var actualIdx = d ? Math.max(0, Math.min(2, typeof d.wordIdx === 'number' ? d.wordIdx : S.mlChoices.indexOf(d.word))) : 0;
        var word = d ? (S.mlChoices[actualIdx] || d.word || '—') : '—';
        var prediction = '—';
        if (pred) {
          if (pred.empty) { prediction = '（空白）'; }
          else if (pred.id >= 0) { prediction = mlLabelName(pred.id); }
          else if (engine === 'heuristic') { prediction = '（未能识别）'; }
        }
        var gained = (d && actualId !== null && actualId !== undefined) ?
          mlScoreChange(pred ? pred.id : -2, confidence, actualId, !!d.difficult) : 0;
        p.score += gained;
        return { name: p.name, avatar: p.avatar, word: word, prediction: prediction, confidence: confidence, gained: gained, engine: engine };
      });
      S.mlResultRows = rows;
      S.phase = 'ml-result';
      $('#screenHandover').hidden = true;
      broadcastScores();
      showRoundEnd({
        title: '机器眼识别结果',
        detail: engine === 'onnx'
          ? '原版 FragonardV2 ONNX 推理：预测正确时置信度 >0.9 得 3 分、>0.6 得 2 分、其余 1 分，难题 +1。'
          : 'ONNX 不可用，已回退到启发式置信度（结果不等价）：' + (errorText || '未知错误'),
        word: '—',
        rows: S.players
      });
      renderMLRows(rows, false);
      if (net && net.connected) { netSend({ type: 'mlResult', round: round, rows: rows, engine: engine }); }
      log('sys', null, engine === 'onnx' ? '机器眼 ONNX 推理完成' : '机器眼 ONNX 不可用，已回退启发式');
      sfx('levelup', { volume: 0.6 });
    }

    if (!window.DG_ML || !DG_ML.classify) {
      finalize(null, 'heuristic', 'ml.js 未加载');
      return;
    }
    var jobs = drawings.map(function (d) {
      return DG_ML.classify(d.img).then(function (r) {
        return { by: d.by, id: (r && typeof r.id === 'number') ? r.id : -1, confidence: r ? r.confidence : 0, empty: !!(r && r.empty) };
      });
    });
    Promise.all(jobs).then(function (list) {
      var preds = {};
      list.forEach(function (x) { preds[x.by] = x; });
      finalize(preds, 'onnx');
    }).catch(function (e) {
      console.warn('ONNX 推理失败，回退启发式', e);
      var preds = {};
      drawings.forEach(function (d) {
        var strokeScore = Math.min(1, (d.strokes || 0) / 40);
        var colorScore = Math.min(1, (d.colors || 0) / 5);
        var conf = Math.min(0.97, 0.15 + strokeScore * 0.7 + colorScore * 0.12);
        var actualId = S.mlChoiceIds ? S.mlChoiceIds[d.wordIdx] : null;
        preds[d.by] = { id: (conf >= 0.5 && actualId !== null && actualId !== undefined) ? actualId : -2, confidence: conf, heuristic: true, failed: true };
      });
      finalize(preds, 'heuristic', String((e && e.message) || e));
    });
  }

  function broadcastScores() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost) {
      netSend({ type: 'scores', rows: S.players.map(function (p) { return { name: p.name, score: p.score }; }) });
    }
  }

  function broadcastPhase() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost) {
      netSend({ type: 'phase', mode: S.mode, round: S.round, drawer: S.drawer, phase: S.phase, word: S.word, seconds: S.seconds });
    }
  }

  function notifyRoundDone() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost) { netSend({ type: 'roundDone' }); }
  }

  function finishGuessTurn(allCorrect, lastGuesser) {
    notifyRoundDone();
    S.running = false;
    stopTimer();
    stopFade();
    stopRobot();
    rememberDrawing();
    setInputEnabled(false);
    lockBoard(true);
    S.peekWord = false;
    renderWordCard();

    var drawer = S.players[S.drawer];
    var gained = callerPossible();
    var title;
    var detail;
    if (gained > 0) { drawer.score += gained; }

    if (allCorrect) {
      title = '全部猜中！';
      detail = '画手 ' + drawer.name + ' +' + gained + ' 分（3 + 已猜中人数）';
      log('good', null, '🎉 本回合结束：' + drawer.name + ' +' + gained + ' 分');
      sfx('victory', { volume: 0.75 });
    } else if (gained > 0) {
      // 原版 EvaluateScoresIfHost() 在计时归零时同样给画手 CurrentScoreCaller
      // （3 + 本回合已猜中人数）；不是只有“全员猜中”才结算画手分。
      title = '时间到！';
      detail = '还有 ' + Math.max(0, guesserCount() - S.correct.length) + ' 人没猜中；画手 ' +
        drawer.name + ' +' + gained + ' 分（3 + 已猜中人数）。';
      log('good', null, '⏰ 时间到：画手 ' + drawer.name + ' 按已猜中人数 +' + gained + ' 分');
      sfx('loss');
    } else if (lastGuesser) {
      title = '猜对了！';
      detail = lastGuesser.name + ' 猜中，回合结束。';
    } else {
      title = '时间到！';
      detail = '没人猜出来，答案是「' + (S.word || '—') + '」，画手本回合 0 分。';
      log('bad', null, '⏰ 时间到，答案是：' + (S.word || '—'));
      sfx('loss');
    }

    showRoundEnd({
      title: title,
      detail: detail,
      word: S.word || '—',
      rows: S.players
    });
    if (S.mode === 'battle') { eliminateLowest(); showRoundEnd({ title: title, detail: detail, word: S.word || '—', rows: S.players }); }
  }

  function showRoundEnd(opts) {
    $('#roundEndWord').textContent = opts.word || '—';
    if (opts.title) { $('#roundEndTitle').textContent = opts.title; }
    if (opts.detail) { $('#roundEndDetail').textContent = opts.detail; }
    var table = $('#roundEndScores');
    table.innerHTML = '';
    var rows = opts.rows || S.players;
    rows.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (p) {
      table.appendChild(scoreRow(p));
    });
    var last = S.round >= S.rounds;
    $('#nextRoundBtn').textContent = last ? '看最终结算' : '下一步';
    $('#screenRoundEnd').hidden = false;
    renderHud();
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && net.isHost) {
      netSend({
        type: 'roundEnd',
        title: opts.title || '',
        detail: opts.detail || '',
        word: opts.word || '',
        rows: S.players.map(function (p) { return { name: p.name, score: p.score, avatar: p.avatar }; })
      });
    }
  }

  function scoreRow(p) {
    var row = document.createElement('div');
    row.className = 'score-row';
    var img = document.createElement('img');
    img.src = p.avatar;
    img.alt = '';
    var name = document.createElement('span');
    name.textContent = p.name;
    var pts = document.createElement('span');
    pts.className = 'pts';
    pts.textContent = p.score + ' 分';
    row.appendChild(img);
    row.appendChild(name);
    row.appendChild(pts);
    return row;
  }

  /* 大逃杀：淘汰分最低的人 */
  function eliminateLowest() {
    setTimeout(broadcastScores, 100);
    var alive = S.players.map(function (p, i) { return { p: p, i: i }; })
      .filter(function (o) { return S.out.indexOf(o.i) === -1; });
    if (alive.length <= 2) { return; }
    alive.sort(function (a, b) { return a.p.score - b.p.score; });
    var victim = alive[0];
    S.out.push(victim.i);
    log('sys', null, '💀 ' + victim.p.name + ' 被淘汰（' + victim.p.score + ' 分）');
    sfx('loss', { volume: 0.7 });
  }

  /* 漫画：结束当前格 */
  function snapshotCanvas() {
    gravityFreezeAndStop();
    var tmp = document.createElement('canvas');
    tmp.width = canvas.width;
    tmp.height = canvas.height;
    var c = tmp.getContext('2d');
    c.fillStyle = '#fffdf6';
    c.fillRect(0, 0, tmp.width, tmp.height);
    c.drawImage(canvas, 0, 0);
    return tmp.toDataURL('image/jpeg', 0.62);
  }

  function mergeComicPanel(p) {
    if (!p) { return; }
    var idx = -1;
    for (var i = 0; i < S.panels.length; i++) {
      if (p.round && S.panels[i].round === p.round) { idx = i; break; }
    }
    if (idx >= 0) { S.panels[idx] = p; } else { S.panels.push(p); }
  }

  function finishPanel() {
    if (!S.running) { return; }
    S.running = false;
    syncFinishDrawBtn();
    stopTimer();
    lockBoard(true);
    var shot = snapshotCanvas();
    var me = comicMyIdx();
    var step = S.comicStep || 0;
    var c = S.comicMine;
    if (!S.comics || !S.comics[c]) { return; }
    var panel = { img: shot, by: S.players[me].name, byIdx: me, round: step + 1, topic: S.word };
    S.comics[c].panels[step] = panel;
    sfx('paper');
    log('sys', null, '第 ' + (step + 1) + ' 格完成（' + S.players[me].name + '）');
    netSend({ type: 'comicItem', c: c, step: step, panel: panel });
    comicMaybeAdvance();
  }

  // ComicRoundManager.StartConventionPhase：数量 <5 可买 1 本、<6 可买 2 本、否则 3 本
  function maxPurchasableFor(numAvailable) {
    if (numAvailable < 5) { return 1; }
    if (numAvailable < 6) { return 2; }
    return 3;
  }

  function stopComicPickClock() {
    if (S.comicTick) { clearInterval(S.comicTick); S.comicTick = null; }
    S.comicDeadline = 0;
  }
  function paintComicPickClock() {
    if (S.paused) { return; }
    if (!S.comicDeadline) { return; }
    var left = Math.max(0, S.comicDeadline - performance.now()) / 1000;
    var secs = Math.ceil(left);
    var el = document.getElementById('roundEndDetail');
    if (el) {
      if (el.dataset && !el.dataset.timerBase) { el.dataset.timerBase = el.textContent; }
      var mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
      el.textContent = (el.dataset.timerBase || '') + (left > 0 ? ' · 剩余 ' + mm + ':' + ss : ' · 时间到');
    }
    if (left <= 0) {
      stopComicPickClock();
      if (S.mode === 'comic' && S.phase === 'convention') {
        var net = window.DG_Net && DG_Net.state;
        if (!net || !net.connected || net.isHost) {
          log('sys', null, '展览会选购超时，进入最终结算');
          finishGame();
        }
      }
    }
  }
  function startComicPickClock(count) {
    stopComicPickClock();
    var sec = (window.DG_CONFIG && Number(DG_CONFIG.comicPickTime)) || 20;
    S.comicDeadline = performance.now() + Math.max(1, sec * count) * 1000;
    S.comicTick = setInterval(paintComicPickClock, 250);
    paintComicPickClock();
  }

  function startComicConvention() {
    broadcastScores();
    S.phase = 'convention';
    var count = S.comics ? S.comics.length : 0;
    if (count === 0) { finishGame(); return; }
    if (count < 3) {
      S.players.forEach(function (p) { p.score += 100; });
      broadcastScores();
      showRoundEnd({
        title: '作品太少，跳过展览会',
        detail: '只有 ' + count + ' 本漫画，原版规则给每人 +100 分。',
        word: '—',
        rows: S.players
      });
      $('#nextRoundBtn').hidden = false;
      $('#nextRoundBtn').style.display = '';
      $('#nextRoundBtn').textContent = '看最终结算';
      return;
    }
    S.buyIdx = 0;
    S.buyLimit = maxPurchasableFor(count);
    S.purchases = S.players.map(function () { return []; });
    renderComicConvention();
    startComicPickClock(count);
  }

  function renderComicConvention() {
    var buyer = S.players[S.buyIdx];
    if (!buyer) { return; }
    var left = S.buyLimit - S.purchases[S.buyIdx].length;
    var connected = window.DG_Net && DG_Net.state.connected;
    var mine = !connected || myPlayerIndex() === S.buyIdx;
    $('#roundEndTitle').textContent = '展览会 · ' + buyer.name + ' 选购（还可买 ' + left + ' 本）';
    $('#roundEndDetail').textContent = '每本：作者（漫画发起人）+75 分，被评选格子的作者 +25 分。每人最多 ' + S.buyLimit + ' 本。';
    if ($('#roundEndDetail').dataset) { $('#roundEndDetail').dataset.timerBase = $('#roundEndDetail').textContent; }
    $('#roundEndWord').textContent = '漫画展览会';
    var table = $('#roundEndScores');
    table.innerHTML = '';
    var grid = document.createElement('div');
    grid.className = 'comic-grid';
    S.comics.forEach(function (comic, ci) {
      var bought = S.purchases[S.buyIdx].indexOf(ci) !== -1;
      var cover = '';
      for (var pi = 0; pi < comic.panels.length; pi++) {
        if (comic.panels[pi] && comic.panels[pi].img) { cover = comic.panels[pi].img; break; }
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'comic-cell' + (bought ? ' is-bought' : '');
      b.innerHTML = '<img src="' + cover + '" alt=""><small>《' + (comic.word || '') + '》· ' + S.players[comic.starter].name + (bought ? ' · 已购买' : '') + '</small>';
      b.addEventListener('click', function () { chooseComicBuy(S.buyIdx, ci); });
      grid.appendChild(b);
    });
    table.appendChild(grid);
    if (!mine) {
      var note = document.createElement('p');
      note.className = 'page-note';
      note.textContent = '等待 ' + buyer.name + ' 选购…';
      table.appendChild(note);
    }
    $('#nextRoundBtn').hidden = true;
    $('#screenRoundEnd').hidden = false;
  }

  function chooseComicBuy(buyerIdx, ci) {
    var connected = window.DG_Net && DG_Net.state.connected;
    if (connected && myPlayerIndex() !== buyerIdx) { return; }
    applyComicBuy(buyerIdx, ci, true);
  }

  function applyComicBuy(buyerIdx, ci, send) {
    if (!S.comics || !S.comics[ci] || !S.purchases || !S.purchases[buyerIdx]) { return; }
    var list = S.purchases[buyerIdx];
    if (list.indexOf(ci) !== -1 || list.length >= S.buyLimit) { return; }
    list.push(ci);
    var comic = S.comics[ci];
    var author = S.players[comic.starter];
    if (author) { author.score += 75; }
    if (comic.curatorIdx >= 0) {
      var collab = S.players[comic.curatorIdx];
      if (collab) { collab.score += 25; }
    }
    log('sys', null, S.players[buyerIdx].name + ' 买了《' + (comic.word || '') + '》（作者 +75' + (comic.curatorIdx >= 0 ? '，入选格作者 +25' : '') + '）');
    sfx('right');
    if (send) { netSend({ type: 'comicBuy', buyerIdx: buyerIdx, ci: ci }); }
    if (S.buyIdx !== buyerIdx) { return; }
    if (list.length >= S.buyLimit) {
      S.buyIdx += 1;
      if (S.buyIdx >= S.players.length) { endComicConvention(); return; }
    }
    renderComicConvention();
  }

  function endComicConvention() {
    stopComicPickClock();
    $('#nextRoundBtn').hidden = false;
    $('#nextRoundBtn').style.display = '';
    $('#nextRoundBtn').textContent = '看最终结算';
    $('#roundEndTitle').textContent = '展览会结束';
    $('#roundEndDetail').textContent = '漫画发起人按被购买次数 +75，被评选的格子作者 +25。';
    var table = $('#roundEndScores');
    table.innerHTML = '';
    S.players.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (p) {
      table.appendChild(scoreRow(p));
    });
    sfx('victory');
  }

  /* 接龙：提交自己的画（并行链） */
  function finishChainDraw() {
    if (!S.running) { return; }
    S.running = false;
    syncFinishDrawBtn();
    stopTimer();
    lockBoard(true);
    var shot = snapshotCanvas();
    var me = chainMyIdx();
    var item = { kind: 'draw', value: S.word, img: shot, by: S.players[me].name, byIdx: me };
    sfx('paper');
    log('sys', null, S.players[me].name + ' 画完了');
    chainStoreItem(item);
    if (isGuestNet()) { log('sys', null, '已提交画作，等待其他玩家…'); }
  }

  /* 接龙：提交猜词（并行链） */
  function submitChainText(text) {
    if (!S.running || S.mode !== 'chain' || S.phase !== 'chain-describe') { return false; }
    var me = chainMyIdx();
    var actor = S.players[me];
    $('#guessInput').value = '';
    log('bad', actor, text);
    sfx('submit');
    S.running = false;
    stopTimer();
    setInputEnabled(false);
    chainStoreItem({ kind: 'text', value: text, by: actor.name, byIdx: me });
    if (isGuestNet()) { log('sys', null, '已提交，等待其他玩家…'); }
    return true;
  }

  function loungeToggleDrawer() {
    if (S.mode !== 'lounge') { return; }
    S.loungeDrawers = S.loungeDrawers || {};
    var idx = myPlayerIndex(); if (idx < 0) { idx = 0; }
    var nm = S.players[idx] ? S.players[idx].name : '玩家';
    var on = S.loungeDrawers[nm] === false;
    S.loungeDrawers[nm] = on;
    applyLoungeDrawer();
    netSend({ type: 'loungeDrawer', name: nm, on: on });
    log('sys', null, nm + (on ? ' 恢复作画' : ' 暂停作画（只观看）'));
  }
  function applyLoungeDrawer() {
    if (S.mode !== 'lounge') { return; }
    var idx = myPlayerIndex(); if (idx < 0) { idx = 0; }
    var nm = S.players[idx] ? S.players[idx].name : '';
    var on = !(S.loungeDrawers && S.loungeDrawers[nm] === false);
    if (S.running) { lockBoard(!on); }
    var b = document.getElementById('loungeDrawerBtn');
    if (b) { b.textContent = on ? '暂停作画' : '参与作画'; }
  }
  function loungeUpdateReadyUi() {
    if (S.mode !== 'lounge') { return; }
    S.loungeReadyMap = S.loungeReadyMap || {};
    var total = S.players.length;
    var count = 0;
    S.players.forEach(function (p) { if (S.loungeReadyMap[p.name]) { count += 1; } });
    var text = count + '/' + total;
    ['loungeReadyCount', 'loungeReadyBadge'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.textContent = text; }
    });
    var badge = document.getElementById('loungeReadyBadge');
    if (badge) { badge.title = '已准备 ' + count + ' / ' + total; }
    var idx = myPlayerIndex(); if (idx < 0) { idx = 0; }
    var nm = S.players[idx] ? S.players[idx].name : '';
    var mine = !!(nm && S.loungeReadyMap[nm]);
    var btn = document.getElementById('loungeReadyBtn');
    if (btn) {
      btn.textContent = mine ? '取消准备' : '准备就绪';
      btn.classList.toggle('is-ready', mine);
      btn.setAttribute('aria-pressed', mine ? 'true' : 'false');
      btn.disabled = !S.running;
    }
    var old = document.getElementById('skipBtn');
    if (old) { old.textContent = mine ? '已准备结束 ✓' : '结束茶绘'; }
  }
  function loungeToggleReady() {
    if (S.mode !== 'lounge' || !S.running) { return; }
    S.loungeReadyMap = S.loungeReadyMap || {};
    var idx = myPlayerIndex(); if (idx < 0) { idx = 0; }
    var nm = S.players[idx] ? S.players[idx].name : '玩家';
    var now = !S.loungeReadyMap[nm];
    S.loungeReadyMap[nm] = now;
    loungeUpdateReadyUi();
    log('sys', null, nm + (now ? ' 准备结束茶绘' : ' 取消准备结束'));
    netSend({ type: 'loungeReady', name: nm, ready: now });
    loungeCheckReady();
  }
  function loungeCheckReady() {
    var net = window.DG_Net && DG_Net.state;
    if (net && net.connected && !net.isHost) { return; }
    S.loungeReadyMap = S.loungeReadyMap || {};
    for (var i = 0; i < S.players.length; i++) {
      if (!S.loungeReadyMap[S.players[i].name]) { return; }
    }
    finishLounge();
  }

  /* 茶绘：结束 */
  function finishLounge() {
    if (S.mode !== 'lounge') { return; }
    S.running = false;
    rememberDrawing();
    lockBoard(true);
    finishGame();
  }

  function nextRound() {
    $('#screenRoundEnd').hidden = true;
    $('#nextRoundBtn').hidden = false;
    if (S.mode === 'robot') {
      var rnet = window.DG_Net && DG_Net.state;
      if (rnet && rnet.connected && !rnet.isHost) { return; }
      if (S.round >= S.rounds) { finishGame(); return; }
      S.round += 1;
      mlStartRound();
      return;
    }
    if (S.mode === 'comic' && (S.phase === 'convention' || S.phase === 'vote')) { finishGame(); return; }
    if (S.round >= S.rounds) { finishGame(); return; }
    S.round += 1;
    if (S.mode !== 'chain') {
      S.drawer = nextDrawer();
    }
    var ngo = window.DG_Net && DG_Net.state;
    if (ngo && ngo.connected && ngo.isHost && S.mode !== 'chain' && S.mode !== 'comic') {
      netSend({ type: 'roundGo', round: S.round, drawer: S.drawer });
    }
    prepareRound();
  }

  function nextDrawer() {
    var n = S.players.length;
    if (S.mode === 'guess' && S.guessOrders && S.guessOrders.length) {
      var ti = Math.max(0, S.round - 1);
      var o = S.guessOrders[Math.floor(ti / n) % S.guessOrders.length];
      if (o && typeof o[ti % n] === 'number') { return o[ti % n]; }
    }
    var i = S.drawer;
    for (var k = 0; k < n; k++) {
      i = (i + 1) % n;
      if (S.out.indexOf(i) === -1) { return i; }
    }
    return S.drawer;
  }

  function bumpPlayStats(delta) {
    var st = {};
    try { st = JSON.parse(localStorage.getItem('dg_play_stats') || '{}') || {}; } catch (e) { st = {}; }
    Object.keys(delta).forEach(function (k) { st[k] = (st[k] || 0) + delta[k]; });
    st.last = Date.now();
    try { localStorage.setItem('dg_play_stats', JSON.stringify(st)); } catch (e) {}
  }

  function finishGame() {
    stopComicPickClock();
    var net0 = window.DG_Net && DG_Net.state;
    if (net0 && net0.connected && net0.isHost) {
      netSend({ type: 'gameEnd', rows: S.players.map(function (p) { return { name: p.name, score: p.score }; }) });
    }
    bumpPlayStats(Object.assign({
      games: 1,
      rounds: S.round || 0,
      customRounds: (window.DG_CONFIG && window.DG_CONFIG.wordlist === 'custom') ? (S.round || 0) : 0,
      roundsGuess: S.mode === 'guess' ? (S.round || 0) : 0,
      roundsChain: S.mode === 'chain' ? (S.round || 0) : 0,
      roundsRobot: S.mode === 'robot' ? (S.round || 0) : 0,
      roundsComic: S.mode === 'comic' ? (S.round || 0) : 0,
      night: (new Date().getHours() >= 22 || new Date().getHours() < 4) ? 1 : 0
    }, S.totals || {}));
    var rows = S.players.slice();
    rows.sort(function (a, b) { return b.score - a.score; });

    var root = $('#endingRoot');
    if (root) { root.innerHTML = buildEnding(rows); }
    $('#screenFinal').hidden = false;
    var winner = rows[0];
    if (winner) { log('sys', null, '本局结束，' + winner.name + ' 以 ' + winner.score + ' 分获胜！'); }
    sfx('victory', { volume: 0.8 });
    playEndingFx();
    sfx('confetti', { volume: 0.5 });
    saveProfileStats();
  }

  function saveProfileStats() {
    try {
      var pr = JSON.parse(localStorage.getItem('dg_profile') || '{}') || {};
      pr.games = (pr.games || 0) + 1;
      (S.stats || []).forEach(function (st) {
        pr.guesses = (pr.guesses || 0) + (st.messages || 0);
        pr.correct = (pr.correct || 0) + (st.correct || 0);
        pr.strokes = (pr.strokes || 0) + (st.strokes || 0);
        if (st.fastest !== null && st.fastest !== undefined && (!pr.best || st.fastest < pr.best)) {
          pr.best = st.fastest;
        }
      });
      localStorage.setItem('dg_profile', JSON.stringify(pr));
    } catch (e) { /* ignore */ }
  }

  function statOf(player) {
    var idx = S.players.indexOf(player);
    return (S.stats && S.stats[idx]) || { messages: 0, correct: 0, fastest: null, strokes: 0, draws: 0 };
  }

  function fillAcc(text, player, count) {
    return String(text || '').replace(/\{nick\}/g, player.name).replace(/\{count\}/g, String(count));
  }

  function confettiHtml() {
    var out = '';
    var pieces = [0, 4, 5, 6, 7];
    for (var i = 0; i < 18; i++) {
      var left = (i * 53) % 96;
      var top = (i * 37) % 78;
      out += '<img class="confetti-piece" src="assets/ui/confetti-p' + pieces[i % pieces.length] +
        '.png" alt="" style="left:' + left + '%;top:' + top + '%;transform:rotate(' + (i * 47 % 360) + 'deg) scale(' + (0.5 + (i % 3) * 0.2) + ')">';
    }
    return out;
  }

  // 颁奖台：礼花 + 分数滚动（原版结算有相机推近和礼花）
  function playEndingFx() {
    var root = $('#endingRoot');
    if (!root) { return; }
    root.querySelectorAll('.podium-score[data-score]').forEach(function (el, i) {
      var target = parseInt(el.dataset.score, 10) || 0;
      var start = performance.now() + i * 180;
      function tick(now) {
        var t = Math.max(0, Math.min(1, (now - start) / 700));
        el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3))) + ' 分';
        if (t < 1) { requestAnimationFrame(tick); }
      }
      requestAnimationFrame(tick);
    });
    var fx = document.createElement('div');
    fx.className = 'confetti-layer';
    for (var i2 = 0; i2 < 26; i2++) {
      var bit = document.createElement('i');
      bit.style.left = (Math.random() * 100) + '%';
      bit.style.animationDelay = (Math.random() * 1.6) + 's';
      bit.style.animationDuration = (2.4 + Math.random() * 1.8) + 's';
      bit.style.background = ['#f2b01e', '#e05555', '#3aa76d', '#3fa9f5', '#e84393'][i2 % 5];
      fx.appendChild(bit);
    }
    root.appendChild(fx);
    setTimeout(function () { if (fx.parentNode) { fx.remove(); } }, 6000);
  }

  function buildEnding(rows) {
    var A = window.DG_ACCOLADES || {};
    var top3 = rows.slice(0, 3);
    var medals = ['gold', 'silver', 'bronze'];
    var order = [1, 0, 2];       // 左银、中金、右铜
    var steps = ['2-steps', '3-steps', '1-steps'];

    var podium = '';
    order.forEach(function (slot, i) {
      var p = top3[slot];
      if (!p) { return; }
      var medal = medals[slot];
      podium += '<div class="podium-col podium-' + (i + 1) + '">' +
        '<div class="podium-avatar"><img src="' + p.avatar + '" alt=""></div>' +
        (slot === 0 ? '<img class="podium-crown" src="assets/ui/host-crown.png" alt="冠军">' : '') +
        '<img class="podium-medal" src="assets/ui/medal-' + medal + '.png" alt="">' +
        '<div class="podium-name">' + p.name + '</div>' +
        '<div class="podium-score" data-score="' + p.score + '">0 分</div>' +
        '<img class="podium-steps" src="assets/ui/pedestal-' + steps[i] + '.png" alt="">' +
        '</div>';
    });

    // 称号：按数据挑一个，尽量不重复
    var pool = S.players.map(function (p) { return { p: p, st: statOf(p) }; });
    var awards = [];
    var used = {};
    function give(key, count, target) {
      var key2 = S.players.indexOf(target);
      if (!target || used[key2]) { return false; }
      used[key2] = true;
      awards.push({ p: target, key: key, count: count });
      return true;
    }
    function pickMax(key, award, counter) {
      var sorted = pool.slice().sort(function (a, b) { return (b.st[key] || 0) - (a.st[key] || 0); });
      if (sorted[0] && (sorted[0].st[key] || 0) > 0) { give(award, counter ? counter(sorted[0].st) : 0, sorted[0].p); }
    }
    // 照 SyncAccoladeParser 的分类：聊天 / 线条数 / 最快 / 撤销 / 清空 / 橡皮 / 用色 / 猜中
    pickMax('messages', 'Chat_Chatty_D', function (st) { return st.messages; });
    pickMax('strokes', 'Draw_LineCount_TotalGame_D', function (st) { return st.strokes; });
    pickMax('undos', 'Draw_Undo_Most_TotalGame_D', function (st) { return st.undos; });
    pickMax('clears', 'Draw_ClearedMostOften_TotalGame_D', function (st) { return st.clears; });
    var fastest = pool.filter(function (o) { return o.st.fastest !== null; })
      .sort(function (a, b) { return a.st.fastest - b.st.fastest; });
    if (fastest[0]) { give('Draw_SpeedDrawer_SingleRound_D', Math.max(1, Math.round(fastest[0].st.fastest / 1000)), fastest[0].p); }
    var cleanEraser = pool.filter(function (o) { return o.st.strokes > 0 && o.st.eraser === 0; });
    if (cleanEraser[0]) { give('Draw_Erase_None_TotalGame_D', 0, cleanEraser[0].p); }
    var rainbow = pool.slice().sort(function (a, b) {
      return Object.keys(b.st.colors || {}).length - Object.keys(a.st.colors || {}).length;
    });
    if (rainbow[0] && Object.keys(rainbow[0].st.colors || {}).length >= 4) {
      give('Draw_Rainbow_TotalGame_D', Object.keys(rainbow[0].st.colors).length, rainbow[0].p);
    }
    var clairvoyant = pool.filter(function (o) { return o.st.correct > 0 && (o.st.wrong || 0) === 0; })
      .sort(function (a, b) { return b.st.correct - a.st.correct; });
    if (clairvoyant[0]) { give('Guess_Clairvoyant_TotalGame_D', clairvoyant[0].st.correct, clairvoyant[0].p); }
    var breaker = pool.slice().sort(function (a, b) { return (b.st.wrong || 0) - (a.st.wrong || 0); });
    if (breaker[0] && (breaker[0].st.wrong || 0) >= 2) { give('Guess_BreakerOfChains_D', breaker[0].st.wrong, breaker[0].p); }
    var guesser = pool.slice().sort(function (a, b) { return b.st.correct - a.st.correct; });
    if (guesser[0] && guesser[0].st.correct > 0) { give('Guess_GoodGuesser_TotalGame_D', guesser[0].st.correct, guesser[0].p); }
    var blank = pool.filter(function (o) { return !o.st.guesses; });
    if (blank[0]) { give('Guess_Blanked_TotalGame_D', 0, blank[0].p); }
    var excited = pool.slice().sort(function (a, b) { return (b.st.exclaims || 0) - (a.st.exclaims || 0); });
    if (excited[0] && excited[0].st.exclaims > 0) { give('Guess_Confident_TotalGame_D', excited[0].st.exclaims, excited[0].p); }
    var dots = pool.slice().sort(function (a, b) { return (b.st.dots || 0) - (a.st.dots || 0); });
    if (dots[0] && dots[0].st.dots > 0) { give('Guess_DotDotDot_TotalGame_D', dots[0].st.dots, dots[0].p); }
    var quiet = pool.slice().sort(function (a, b) { return a.st.messages - b.st.messages; });
    if (quiet[0] && quiet[0].st.messages === 0 && pool.length > 1) { give('Chat_Quiet_D', 0, quiet[0].p); }
    pool.forEach(function (o) { give('Draw_Tools_Artist_D', 0, o.p); });

    var cards = awards.map(function (a) {
      var text = A[a.key] || '';
      return '<div class="award-card">' +
        '<img src="' + a.p.avatar + '" alt="">' +
        '<b>' + a.p.name + '</b>' +
        '<p>' + fillAcc(text, a.p, a.count) + '</p>' +
        '</div>';
    }).join('');

    var scores = rows.map(function (p, i) {
      return '<div class="ending-row' + (i === 0 ? ' is-top' : '') + '">' +
        '<span class="er-rank">' + (i + 1) + '</span>' +
        '<img src="' + p.avatar + '" alt="">' +
        '<span class="er-name">' + p.name + '</span>' +
        '<span class="er-pts">' + p.score + ' 分</span></div>';
    }).join('');

    var title = S.mode === 'lounge' ? '茶绘结束' : (S.mode === 'chain' ? '接龙结束' : '本局结束');

    return '' +
      '<img class="ending-bg" src="assets/ui/stage.png" alt="">' +
      '<img class="ending-curtain ending-curtain-l" src="assets/ui/curtain-left.png" alt="">' +
      '<img class="ending-curtain ending-curtain-r" src="assets/ui/curtain-right.png" alt="">' +
      confettiHtml() +
      '<h2 class="ending-title">' + title + '</h2>' +
      '<div class="podium">' + podium + '</div>' +
      '<div class="ending-body">' +
      '<div class="awards">' + cards + '</div>' +
      '<div class="ending-scores">' + scores + '</div>' +
      '</div>' +
      '';
  }

  /* ------------------------------------------------------------------ actions */
  function useHint() {
    return; /* 原版没有字母提示按钮：改为猜错接近时自动提示 */
    if (!S.running || S.hints >= 3 || !S.word) { return; }
    S.hints += 1;
    var remain = Math.max(0, (S.deadline - performance.now()) / 1000);
    if (remain > 15) {
      S.deadline = performance.now() + 10000;
      S.total = Math.max(S.total || 0, 10);
    }
    renderWordCard();
    sfx('toggle');
    log('sys', null, '提示：剩余时间缩短到 10 秒（' + S.hints + '/3）');
  }

  function skipWord() {
    if (S.mode === 'robot' && S.phase === 'ml-draw') { finishMLDraw(); return; }
    if (S.mode === 'lounge') { loungeToggleReady(); return; }
    if (S.mode === 'comic' && S.phase === 'panel') { finishPanel(); return; }
    if (S.mode === 'chain' && S.phase === 'chain-draw') { finishChainDraw(); return; }
    if (!S.running || S.skips <= 0) { return; }
    S.skips -= 1;
    S.running = false;
    stopTimer();
    setInputEnabled(false);
    lockBoard(true);
    S.word = pickWord();
    S.revealed = S.word.split('').map(function () { return false; });
    S.hints = 0;
    renderWordCard();
    $('#revealWord').textContent = S.word;
    $('#handoverTitle').textContent = '换了个词';
    $('#handoverSub').textContent = '新的词已抽好，' + S.players[S.drawer].name + ' 再看一眼。';
    $('#beginBtn').textContent = '继续画';
    $('#screenHandover').hidden = false;
  }

  function togglePeek() {
    if (!S.word) { return; }
    S.peekWord = !S.peekWord;
    renderWordCard();
    if (S.peekTimer) { clearTimeout(S.peekTimer); }
    if (S.peekWord) {
      S.peekTimer = setTimeout(function () { S.peekWord = false; renderWordCard(); }, 2500);
    }
  }

  /* -------------------------------------------------------------------- setup */
  function initSetup() {
    S.players = [makePlayer(0)];
    renderPlayerSetup();
    $('#wordlistInfo').textContent = '简体中文 · ' + WORDS.length + ' 个词' +
      (DATA.wordlistName ? '（' + DATA.wordlistName + '）' : '') +
      ((window.DG_TITLES && window.DG_TITLES[window.DG_CONFIG && window.DG_CONFIG.wordlist]) ? ' · ' + window.DG_TITLES[window.DG_CONFIG.wordlist].titles.length + ' 个标题' : '');
  }

  function initSwatches() {
    var box = $('#swatches');
    COLORS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (i === 0 ? ' is-active' : '');
      b.style.background = c;
      b.title = c;
      b.addEventListener('click', function () {
        color = c;
        sfx('color');
        $('#colorPick').value = c;
        setTool(tool === 'eraser' ? 'brush' : tool);
        Array.prototype.forEach.call(box.children, function (n) { n.classList.remove('is-active'); });
        b.classList.add('is-active');
      });
      box.appendChild(b);
    });
  }

  function netSend(msg) {
    if (window.DG_Net && DG_Net.state && DG_Net.state.connected) { DG_Net.broadcast(msg); }
  }
  // 只有共用同一张画布的模式才同步实时笔迹。接龙/漫画/机器眼里每个人有自己的画布，
  // 不能把某位玩家的笔迹、清空或撤销叠加到其他人的作品上。
  function canvasSyncedMode() {
    return S.mode === 'guess' || S.mode === 'battle' || S.mode === 'lounge';
  }
  function netStyle(d) {
    var k = scaleFactor();
    ctx.globalCompositeOperation = d.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = d.color || '#232323';
    ctx.fillStyle = d.color || '#232323';
    ctx.lineWidth = Math.max(1, (d.weight || 10) * k);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }
  function netStamp(d) {
    netStyle(d);
    ctx.beginPath();
    ctx.arc((d.x || 0) * canvas.width, (d.y || 0) * canvas.height, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  function netLine(d) {
    netStyle(d);
    ctx.beginPath();
    ctx.moveTo((d.x1 || 0) * canvas.width, (d.y1 || 0) * canvas.height);
    ctx.lineTo((d.x2 || 0) * canvas.width, (d.y2 || 0) * canvas.height);
    ctx.stroke();
  }

  function bindEvents() {
    /* drawing */
    canvas.addEventListener('pointerdown', function (ev) {
      if (S.boardLocked || S.paused) { return; }
      if (S.mode === 'lounge') { var ldi = myPlayerIndex(); if (ldi < 0) { ldi = 0; } var ldn = S.players[ldi] ? S.players[ldi].name : ''; if (S.loungeDrawers && S.loungeDrawers[ldn] === false) { return; } }
      if (window.DG_Net && DG_Net.state.connected && S.mode !== 'lounge' && myPlayerIndex() !== -1 && myPlayerIndex() !== S.drawer) { return; }
      canvas.setPointerCapture(ev.pointerId);
      var pt = pointOf(ev);
      if (gravityBase) { gravityCommitObject(); }
      if (tool === 'fill') {
        pushUndo();
        floodFill(pt);
        if (gravityBase) { gravitySyncBaseFromCanvas(); }
        saveMLDraft();
        sfx('fill');
        if (canvasSyncedMode()) { netSend({ type: 'fill', x: pt.x / canvas.width, y: pt.y / canvas.height, color: color }); }
        return;
      }
      pushUndo();
      if (gravityBase && tool === 'brush') {
        gravityStrokeBefore = ctx.getImageData(0, 0, canvas.width, canvas.height);
      }
      var dSt = S.stats && S.stats[S.drawer];
      if (dSt) {
        dSt.strokes += 1;
        if (tool === 'eraser') { dSt.eraser += 1; }
        dSt.colors[color] = 1;
        if (S.totals) { S.totals.strokes += 1; }
      }
      if (tool === 'eraser') { sfx('eraser', { volume: 0.55, gap: 150 }); }
      else { sfx(Math.random() < 0.5 ? 'pen1' : 'pen3', { volume: 0.5, gap: 120 }); }
      drawing = true;
      lastPt = pt;
      stamp(pt);
      if (canvasSyncedMode()) { netSend({ type: 'stroke', phase: 'start', x: pt.x / canvas.width, y: pt.y / canvas.height, color: color, weight: weight, tool: tool }); }
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!drawing || S.boardLocked || S.paused) { return; }
      var pt = pointOf(ev);
      applyStrokeStyle();
      ctx.beginPath();
      ctx.moveTo(lastPt.x, lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      if (canvasSyncedMode()) { netSend({ type: 'stroke', phase: 'move', x1: lastPt.x / canvas.width, y1: lastPt.y / canvas.height, x2: pt.x / canvas.width, y2: pt.y / canvas.height, color: color, weight: weight, tool: tool }); }
      lastPt = pt;
    });

    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (name) {
      canvas.addEventListener(name, function () {
        if (!drawing) { return; }
        var finishedTool = tool;
        drawing = false;
        if (gravityBase) {
          if (finishedTool === 'eraser') { gravitySyncBaseFromCanvas(); }
          else if (finishedTool === 'brush') { gravityLiftCurrentStroke(); }
        }
        saveMLDraft();
      });
    });

    if (window.DG_Net) {
      DG_Net.on('stroke', function (d) {
        if (!d || !canvasSyncedMode()) { return; }
        if (d.phase === 'start') { netStamp(d); } else if (d.phase === 'move') { netLine(d); }
      });
      DG_Net.on('clear', function () {
        if (!canvasSyncedMode()) { return; }
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      });
      DG_Net.on('undo', function () { if (canvasSyncedMode()) { undo(); } });
      DG_Net.on('redo', function () { if (canvasSyncedMode()) { redo(); } });
      DG_Net.on('canvasSnapshot', function (d) {
        if (!d || !d.data || !canvasSyncedMode()) { return; }
        undoStack = []; redoStack = [];
        drawImageUrl(d.data);
      });
      DG_Net.on('loungeDrawer', function (d) {
        if (!d || S.mode !== 'lounge') { return; }
        S.loungeDrawers = S.loungeDrawers || {};
        S.loungeDrawers[d.name] = !!d.on;
        applyLoungeDrawer();
        log('sys', null, d.name + (d.on ? ' 恢复作画' : ' 暂停作画（只观看）'));
      });
      DG_Net.on('loungeReady', function (d) {
        if (!d || S.mode !== 'lounge') { return; }
        S.loungeReadyMap = S.loungeReadyMap || {};
        S.loungeReadyMap[d.name] = !!d.ready;
        loungeUpdateReadyUi();
        log('sys', null, d.name + (d.ready ? ' 准备结束茶绘' : ' 取消准备结束'));
        loungeCheckReady();
      });
      DG_Net.on('mlRoundStart', function (d) {
        if (!d || S.mode !== 'robot' || !Array.isArray(d.choices) || d.choices.length < 3) { return; }
        var net = window.DG_Net && DG_Net.state;
        if (net && net.isHost) { return; }
        S.round = parseInt(d.round, 10) || S.round;
        S.mlChoices = d.choices.slice(0, 3);
        if (Array.isArray(d.choiceIds)) { S.mlChoiceIds = d.choiceIds.slice(0, 3); }
        S.mlPicks = {};
        S.mlSubmitted = {};
        S.mlDrawings = [];
        S.mlEvaluatedRound = 0;
        S.mlResultRows = null;
        clearMLDraft();
        if (S.mlEvalTimer) { clearTimeout(S.mlEvalTimer); S.mlEvalTimer = null; }
        mlOpenChooser();
      });
      DG_Net.on('mlPick', function (d) {
        if (!d || S.mode !== 'robot' || S.phase !== 'ml-choose') { return; }
        var net = window.DG_Net && DG_Net.state;
        if (!net || !net.isHost) { return; }
        if (typeof d.round === 'number' && d.round !== S.round) { return; }
        var idx = -1;
        for (var mi = 0; mi < S.players.length; mi++) { if (S.players[mi].name === d.name) { idx = mi; break; } }
        if (idx >= 0) { mlCollectPick(idx, d.choice); }
      });
      DG_Net.on('mlDrawStart', function (d) {
        if (!d || S.mode !== 'robot') { return; }
        mlApplyDrawPhase(d.round, d.choices, d.picks, d.choiceIds);
      });
      DG_Net.on('mlDrawing', function (d) {
        if (!d || S.mode !== 'robot') { return; }
        var net = window.DG_Net && DG_Net.state;
        if (!net || !net.isHost) { return; }
        if (d.round !== S.round || (S.phase !== 'ml-draw' && S.phase !== 'ml-eval-wait')) { return; }
        mlStoreDrawing(d.drawing);
        mlMaybeEvaluate();
      });
      DG_Net.on('mlResult', function (d) {
        if (!d || S.mode !== 'robot' || !isGuestNet()) { return; }
        S.phase = 'ml-result';
        S.mlResultRows = d.rows || [];
        $('#screenHandover').hidden = true;
        renderMLRows(d.rows || [], true);
      });
      DG_Net.on('needSnapshot', function (d) {
        if (!d || !d.to) { return; }
        var stn = window.DG_Net && DG_Net.state;
        if (!stn || !stn.isHost) { return; }
        var setupEl3 = document.getElementById('screenSetup');
        if (!setupEl3 || !setupEl3.hidden) { return; }
        var snap = buildSnapshot();
        if (snap) { netSend({ type: 'gameSnapshot', to: d.to, snap: snap.snap, board: snap.board, left: snap.left }); }
      });
      DG_Net.on('gameSnapshot', function (d) {
        if (!d || !d.snap) { return; }
        var stn2 = window.DG_Net && DG_Net.state;
        if (!stn2 || d.to !== stn2.id) { return; }
        try { applySnapshot(d); } catch (e) { window.__apErr = (e && (e.message + ' | ' + e.stack)) || String(e); }
      });
      DG_Net.on('loungeSnapshot', function (d) {
        if (!d || !d.data || S.mode !== 'lounge') { return; }
        drawImageUrl(d.data);
      });
      DG_Net.on('panelDone', function () {
        if (!window.DG_Net || !DG_Net.state.isHost || S.mode !== 'comic') { return; }
        mergeComicPanel({ img: null, by: '', topic: '', round: S.round });
        if (S.round >= S.rounds) { startComicConvention(); return; }
        S.round += 1;
        S.drawer = (S.drawer + 1) % S.players.length;
        clearBoard();
        resetRoundUi();
        prepareComic();
        broadcastPhase();
      });
      DG_Net.on('needPanels', function () {
        if (!window.DG_Net || !DG_Net.state.isHost) { return; }
        (S.panels || []).forEach(function (p) {
          if (p && p.img) {
            netSend({ type: 'comicPanel', img: p.img, by: p.by, topic: p.topic, round: p.round });
          }
        });
      });
      DG_Net.on('comicItem', function (d) {
        if (!d || !S.comics || !S.comics[d.c]) { return; }
        S.comics[d.c].panels[d.step] = d.panel;
        if (!S.comics[d.c].word && d.panel && d.panel.topic) { S.comics[d.c].word = d.panel.topic; }
        if (S.mode === 'comic' && DG_Net.state.isHost) { comicMaybeAdvance(); }
      });
      DG_Net.on('comicWord', function (d) {
        if (!d || S.mode !== 'comic' || !window.DG_Net || !DG_Net.state.isHost) { return; }
        comicHostReceiveWord(d.starter, d.word);
      });
      DG_Net.on('comicWordsReady', function (d) {
        if (!d || S.mode !== 'comic' || !isGuestNet()) { return; }
        comicApplyWordsAndStart(d.words);
      });
      DG_Net.on('comicGo', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'comic') { return; }
        S.comicStep = d.step;
        stopTimer();
        resetRoundUi();
        comicBeginPanel();
      });
      DG_Net.on('comicPresent', function (d) {
        if (!isGuestNet() || S.mode !== 'comic') { return; }
        if (d && d.curators) { S.comicCurators = d.curators; }
        comicStartPresentation();
      });
      DG_Net.on('comicCurated', function (d) {
        if (!d || !S.comics || !S.comics[d.ci]) { return; }
        applyCurated(d.ci, d.panelIdx, false);
      });
      DG_Net.on('comicBuy', function (d) {
        if (!d || S.mode !== 'comic') { return; }
        applyComicBuy(d.buyerIdx, d.ci, false);
      });
      DG_Net.on('comicPanel', function (d) {
        if (!d || !d.img) { return; }
        mergeComicPanel({ img: d.img, by: d.by || '', topic: d.topic || '', round: d.round || S.round });
        log('sys', null, '收到第 ' + (d.round || '?') + ' 格漫画（' + (d.by || '') + '）');
      });
      DG_Net.on('chainItem', function (d) {
        if (!d || !S.chains || !S.chains[d.c]) { return; }
        S.chains[d.c].items[d.step] = d.item;
        if (S.mode === 'chain' && DG_Net.state.isHost) {
          chainMaybeAdvance();
        } else if (d.item && d.item.kind === 'text') {
          log('chat', { name: d.item.by || '玩家' }, d.item.value);
        }
      });
      DG_Net.on('chainVote', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'chain') { return; }
        S.phase = 'chain-vote'; S.voteChainIdx = d.ci || 0; S.voteTally = {}; renderChainVote();
      });
      DG_Net.on('chainVoteCast', function (d) {
        if (!d || !window.DG_Net || !DG_Net.state.isHost || S.mode !== 'chain') { return; }
        chainAddVote(d.ci, d.voter, d.accept);
      });
      DG_Net.on('chainCurateStart', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'chain') { return; }
        if (d.accepted) { log('good', null, '房主宣布投票通过：起始人 +2'); } else { log('bad', null, '接龙投票未通过'); }
        chainBeginCurate(d.ci);
      });
      DG_Net.on('chainCuratePick', function (d) {
        if (!d || !window.DG_Net || !DG_Net.state.isHost || S.mode !== 'chain') { return; }
        chainHostCurate(d.ci, d.idx);
      });
      DG_Net.on('chainCurateDone', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'chain' || !S.chains || !S.chains[d.ci]) { return; }
        S.chains[d.ci].curatedIdx = d.idx;
      });
      DG_Net.on('pause', function (d, env) {
        if (!isGuestNet() || !env || env.from !== DG_Net.state.hostId) { return; }
        applyPaused(!!(d && d.paused));
      });
      DG_Net.on('left', function (d) { handleNetLeft(d); });
      DG_Net.on('host', function () {
        if (!DG_Net.state.isHost) { return; }
        if (S.paused) { applyPaused(false); }
        if (S.pendingAbort) { S.pendingAbort = false; netSend({ type: 'abortLobby', reason: '人数不足，本局结束，返回房间' }); abortGameToLobby(); return; }
        var setupEl = document.getElementById('screenSetup');
        if (setupEl && setupEl.hidden && S.mode) {
          resumeHostAuthority();
        }
      });
      DG_Net.on('abortLobby', function (d) { abortGameToLobby(d && d.reason); });
      DG_Net.on('trophy', function (d) {
        if (!d || !d.kind) { return; }
        awardTrophy(d.kind, d.id);
      });
      DG_Net.on('chainVoteNext', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'chain') { return; }
        S.phase = 'chain-vote';
        S.voteChainIdx = d.ci;
        if (d.accepted && !d.quiet) { log('good', null, '房主宣布投票通过：起始人 +2'); }
        renderChainVote();
      });
      DG_Net.on('roundGo', function (d) {
        if (!d || !isGuestNet()) { return; }
        if (S.mode === 'chain' || S.mode === 'comic') { return; }
        S.round = d.round;
        S.drawer = d.drawer;
        stopTimer();
        $('#screenRoundEnd').hidden = true;
        resetRoundUi();
        prepareRound();
      });
      DG_Net.on('hostRestartRound', function () {
        if (!isGuestNet()) { return; }
        hostRestartRoundLocal();
        log('sys', null, '房主变更：本轮重新开始');
      });
      DG_Net.on('chainGo', function (d) {
        if (!d || !isGuestNet() || S.mode !== 'chain') { return; }
        S.round = d.round;
        stopTimer();
        resetRoundUi();
        prepareChain();
      });
      DG_Net.on('chat', function (d, env) {
        if (!d || !d.text) { return; }
        var senderName = (env && env.name) || d.name || '玩家';
        var sender = S.players.filter(function (p) { return p.name === senderName; })[0];
        log('chat', sender || { name: senderName, avatar: AVATARS[0] }, d.text);
      });
      DG_Net.on('emote', function (d, env) {
        if (!d) { return; }
        var senderName = (env && env.name) || d.name || '玩家';
        var sender = S.players.filter(function (p) { return p.name === senderName; })[0];
        log('emote', sender || { name: senderName, avatar: AVATARS[0] }, d.src);
      });
      DG_Net.on('avatar', function (d) {
        if (!d || !d.name) { return; }
        S.avatarArt = S.avatarArt || {};
        if (d.art) { S.avatarArt[d.name] = d.art; }
        for (var ai = 0; ai < S.players.length; ai++) {
          if (S.players[ai].name === d.name && d.art) { S.players[ai].fullArt = d.art; }
        }
        renderPlayerSetup();
      });
      DG_Net.on('fill', function (d) {
        if (!d || !canvasSyncedMode()) { return; }
        var px = Math.round((d.x || 0) * canvas.width);
        var py = Math.round((d.y || 0) * canvas.height);
        var old = color;
        color = d.color || color;
        floodFill({ x: px, y: py });
        color = old;
      });
      DG_Net.on('scores', function (d) {
        if (!d || !isGuestNet() || !d.rows) { return; }
        d.rows.forEach(function (r) {
          var p = S.players.filter(function (x) { return x.name === r.name; })[0];
          if (p) { p.score = r.score; }
        });
        renderHud();
      });
      DG_Net.on('phase', function (d) {
        if (!d || !isGuestNet() || d.mode === 'chain') { return; }
        if (typeof d.round === 'number') { S.round = d.round; }
        if (typeof d.drawer === 'number') { S.drawer = d.drawer; }
        if (d.phase) { S.phase = d.phase; }
        S.word = d.word || '';
        stopTimer();
        clearBoard();
        resetRoundUi();
        if (S.mode === 'comic' || S.phase === 'chain-draw') {
          beginDrawing();
        } else if (S.phase === 'chain-describe') {
          lockBoard(true);
          setInputEnabled(true);
          $('#guessForm').hidden = false;
          $('#guessInput').placeholder = '写下你看到的词…';
          $('#guessInput').focus();
          log('sys', null, '轮到你描述上一张画');
        }
      });
      DG_Net.on('roundDone', function () {
        if (!isGuestNet()) { return; }
        stopTimer();
        lockBoard(true);
        log('sys', null, '房主结束了本回合，等待结算…');
      });
      DG_Net.on('roundEnd', function (d) {
        if (!d || !isGuestNet()) { return; }
        (d.rows || []).forEach(function (r) {
          var p = S.players.filter(function (x) { return x.name === r.name; })[0];
          if (p) { p.score = r.score; }
        });
        showRoundEnd({ title: d.title, detail: d.detail, word: d.word, rows: S.players });
        var btn = document.getElementById('nextRoundBtn');
        if (btn) { btn.textContent = '等待房主…'; btn.disabled = true; }
      });
      DG_Net.on('gameEnd', function (d) {
        if (!d || !isGuestNet()) { return; }
        (d.rows || []).forEach(function (r) {
          var p = S.players.filter(function (x) { return x.name === r.name; })[0];
          if (p) { p.score = r.score; }
        });
        finishGame();
      });
      DG_Net.on('wordPick', function (d) {
        if (!d || !d.word) { return; }
        if (!window.DG_Net || !DG_Net.state.isHost) { return; }
        S.word = d.word;
        if (typeof d.drawer === 'number') { S.drawer = d.drawer; }
        if (typeof d.round === 'number') { S.round = d.round; }
        beginDrawing();
      });
      DG_Net.on('turn', function (d) {
        if (!d || S.mode === 'chain' || S.mode === 'comic') { return; }
        if (typeof d.round === 'number') { S.round = d.round; }
        if (typeof d.drawer === 'number') { S.drawer = d.drawer; }
        if (typeof d.seconds === 'number') { S.seconds = d.seconds; }
        S.revealed = [];
        clearBoard();
        renderHud();
        var nb = document.getElementById('nextRoundBtn');
        if (nb) { nb.disabled = false; nb.textContent = (S.round >= S.rounds) ? '看最终结算' : '下一步'; }
        startTimer();
        log('sys', null, '第 ' + S.round + ' 回合开始 · ' + (S.players[S.drawer] ? S.players[S.drawer].name : '') + ' 作画');
      });
      DG_Net.on('word', function (d) {
        if (!d || !d.word || S.mode === 'chain' || S.mode === 'comic') { return; }
        if (d.round) { S.round = d.round; }
        if (typeof d.drawer === 'number') { S.drawer = d.drawer; }
        S.word = d.word;
        S.revealed = [];
        $('#screenWordPick').hidden = true;
        renderWordCard();
        if (myPlayerIndex() === S.drawer) {
          $('#wordValue').textContent = S.word;
        } else {
          $('#wordValue').textContent = maskedWord();
        }
        log('sys', null, '房主已选好词，开始作画');
        if (!S.running) { beginDrawing(); } else { renderHud(); }
      });
      DG_Net.on('guessRequest', function (d) {
        if (!d || !window.DG_Net || !DG_Net.state.isHost || !S.word) { return; }
        // 原版 ReceiveGuess 只在 Drawing 阶段接受计分猜测；回合已结束时忽略迟到的请求。
        if (!S.running) { return; }
        var who = S.players.filter(function (p) { return p.name === d.name; })[0] || S.players[d.idx] || S.players[0];
        var gi = S.players.indexOf(who);
        if ((S.mode === 'guess' || S.mode === 'robot' || S.mode === 'battle') && gi === S.drawer) { return; }
        var ok = matches(d.text || '', S.word);
        var pts = 0;
        if (ok && (S.correct || []).indexOf(gi) === -1) {
          pts = guesserPossible();
          who.score += pts;
          S.correct.push(gi);
          log('good', null, '🎉 ' + who.name + ' 猜中 +' + pts + ' 分');
        } else if (ok) {
          log('bad', who, '已经猜中啦');
        } else {
          log('bad', who, d.text || '');
        }
        renderHud();
        netSend({ type: 'guessResult', name: who.name, text: d.text || '', correct: !!(ok && pts > 0), points: pts, all: (S.correct || []).length >= guesserCount() });
        if (ok && pts > 0 && S.correct.length >= guesserCount()) { finishGuessTurn(true); }
      });
      DG_Net.on('guessResult', function (d) {
        if (!d || !isGuestNet()) { return; }
        var who = S.players.filter(function (p) { return p.name === d.name; })[0];
        if (!who) { return; }
        if (d.correct) {
          who.score += d.points || 0;
          var gi = S.players.indexOf(who);
          if ((S.correct || []).indexOf(gi) === -1) { S.correct.push(gi); }
          log('good', null, '🎉 ' + who.name + ' 猜中 +' + (d.points || 0) + ' 分');
          renderHud();
        } else if (d.text) {
          // 原版 DistributeNewGuess 会把错误猜测同步给所有玩家；不能只在房主和提交者本机显示。
          log('bad', who, d.text);
        }
      });
      DG_Net.on('guess', function (d) {
        if (!d) { return; }
        log('chat', { name: d.name || '玩家' }, d.text || '');
      });
    }

    window.addEventListener('dg-skin-changed', function () {
      var me = S.players.filter(function (p) { return p.isSelf; })[0] || S.players[0];
      if (!me) { return; }
      var cur = 'splash-al4n';
      try {
        var st = JSON.parse(localStorage.getItem('dg_skins') || '{}') || {};
        cur = st.current || cur;
      } catch (e) {}
      me.fullArt = 'assets/ui/' + cur + '.png';
      S.avatarArt = S.avatarArt || {};
      S.avatarArt[me.name] = me.fullArt;
      netSend({ type: 'avatar', name: me.name, art: me.fullArt });
      renderPlayerSetup();
    });

    /* tools */
    Array.prototype.forEach.call(document.querySelectorAll('.tool[data-tool]'), function (btn) {
      btn.addEventListener('click', function () {
        setTool(btn.dataset.tool);
        sfx(btn.dataset.tool === 'eraser' ? 'eraser' : (btn.dataset.tool === 'fill' ? 'fill' : 'color'));
      });
    });
    if ($('#hudLock')) {
      $('#hudLock').hidden = true;
      $('#hudLock').style.display = 'none';
      $('#hudLock').addEventListener('click', function () {
        S.locked = !S.locked;
        $('#hudLock img').src = S.locked ? 'assets/ui/lock-on.png' : 'assets/ui/lock-off.png';
        sfx('toggle');
      });
    }
    $('#undoBtn').addEventListener('click', function () {
      sfx('blip');
      if (S.stats && S.stats[S.drawer]) { S.stats[S.drawer].undos += 1; }
      undo();
      broadcastCanvasState();
      saveMLDraft();
    });
    $('#clearBtn').addEventListener('click', function () {
      sfx('clear');
      if (S.stats && S.stats[S.drawer]) { S.stats[S.drawer].clears += 1; }
      clearBoard();
      if (canvasSyncedMode()) { netSend({ type: 'clear' }); }
      saveMLDraft();
    });
    $('#redoBtn').addEventListener('click', function () {
      sfx('blip');
      redo();
      broadcastCanvasState();
      saveMLDraft();
    });
    if ($('#pauseBtn')) { $('#pauseBtn').addEventListener('click', function () { toggleHostPause(); }); }
    if ($('#pauseResumeBtn')) { $('#pauseResumeBtn').addEventListener('click', function () { toggleHostPause(); }); }
    $('#weight').addEventListener('input', function (ev) {
      weight = parseInt(ev.target.value, 10) || 10;
      $('#weightOut').textContent = String(weight);
      sfx('slider', { volume: 0.4, gap: 160 });
    });
    $('#colorPick').addEventListener('input', function (ev) {
      color = ev.target.value;
      sfx('color', { gap: 200 });
      Array.prototype.forEach.call($('#swatches').children, function (n) { n.classList.remove('is-active'); });
      if (tool === 'eraser') { setTool('brush'); }
    });

    /* word card */
    if ($('#peekBtn')) { $('#peekBtn').hidden = true; $('#peekBtn').style.display = 'none'; }
    if ($('#hintBtn')) { $('#hintBtn').hidden = true; $('#hintBtn').style.display = 'none'; }
    $('#skipBtn').addEventListener('click', function () { if (S.mode === 'lounge') { sfx('click'); loungeToggleReady(); return; } skipWord(); });
    if ($('#finishDrawBtn')) {
      $('#finishDrawBtn').addEventListener('click', function () {
        if (!S.running) { return; }
        if (S.mode === 'comic' && S.phase === 'panel') { finishPanel(); }
        else if (S.mode === 'chain' && S.phase === 'chain-draw') { finishChainDraw(); }
        else if (S.mode === 'robot' && S.phase === 'ml-draw') { finishMLDraw(); }
        syncFinishDrawBtn();
      });
    }
    if ($('#loungeReadyBtn')) {
      $('#loungeReadyBtn').addEventListener('click', function () { sfx('click'); loungeToggleReady(); });
    }
    (function () {
      if (document.getElementById('loungeDrawerBtn')) { return; }
      var lb = document.createElement('button');
      lb.id = 'loungeDrawerBtn'; lb.type = 'button'; lb.className = 'lounge-drawer-btn'; lb.textContent = '暂停作画';
      lb.addEventListener('click', function () { sfx('click'); loungeToggleDrawer(); });
      lb.style.display = (S.mode === 'lounge') ? '' : 'none';
      document.body.appendChild(lb);
    })();

    if ($('#emoteBtn')) {
      $('#emoteBtn').addEventListener('click', function (ev) { ev.preventDefault(); toggleEmotePanel(); });
    }
    document.addEventListener('click', function (ev) {
      var panel = $('#emotePanel');
      if (!panel || panel.hidden) { return; }
      if (panel.contains(ev.target) || ev.target.closest('#emoteBtn')) { return; }
      hideEmotePanel();
    });

    if ($('#hudChatForm')) {
      $('#hudChatForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var inp = $('#hudChatInput');
        var text = (inp.value || '').trim();
        if (!text) { return; }
        inp.value = '';
        var who = chatPlayer() || S.players[0];
        log('chat', who, text);
        netSend({ type: 'chat', name: (who && who.name) || '', text: text });
      });
    }

    /* guessing */
    $('#guessForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!S.running) { return; }
      var raw = $('#guessInput').value.trim();
      if (!raw) { return; }
      $('#guessInput').value = '';
      if (S.mode === 'chain' && S.phase === 'chain-describe') { submitChainText(raw); return; }
      var idx = parseInt($('#guesserSel').value, 10);
      var who = S.players[idx] || S.players[(S.drawer + 1) % S.players.length];
      sfx('submit', { volume: 0.55 });
      var st0 = S.stats && S.stats[idx];
      if (st0) {
        st0.messages += 1;
        st0.guesses = (st0.guesses || 0) + 1;
        st0.exclaims = (st0.exclaims || 0) + (raw.match(/[!！]/g) || []).length;
        st0.dots = (st0.dots || 0) + (raw.match(/(\.\.\.|…)/g) || []).length;
      }
      bumpPlayStats({ guesses: 1 });
      if (isGuestNet()) {
        netSend({ type: 'guessRequest', text: raw, name: who.name, idx: idx });
        return;
      }
      netSend({ type: 'guess', text: raw, name: who.name });
      var wantsCloseHint = !matches(raw, S.word) && !!S.word;
      if (matches(raw, S.word)) {
        var gi = S.players.indexOf(who);
        if ((S.correct || []).indexOf(gi) !== -1) {
          log('bad', who, '已经猜中啦');
          return;
        }
        var pts = guesserPossible();
        who.score += pts;
        S.correct.push(gi);
        if (S.stats && S.stats[gi]) {
          S.stats[gi].correct += 1;
          var elapsed = (S.total - Math.max(0, (S.deadline - performance.now()) / 1000)) * 1000;
          if (S.stats[gi].fastest === null || elapsed < S.stats[gi].fastest) { S.stats[gi].fastest = elapsed; }
        }
        sfx('correct');
        if (S.totals) {
          S.totals.correct += 1;
          var ms = Math.max(0, (S.total - Math.max(0, (S.deadline - performance.now()) / 1000)) * 1000);
          if (S.totals.best === null || ms < S.totals.best) { S.totals.best = Math.round(ms); }
        }
        log('good', null, '🎉 ' + who.name + ' 猜中 +' + pts + ' 分（' + maskedWord() + '）');
        renderWordCard();
        renderHud();
        if (S.correct.length >= guesserCount()) {
          finishGuessTurn(true);
        }
      } else {
        var wi = S.players.indexOf(who);
        if (S.stats && S.stats[wi]) { S.stats[wi].wrong = (S.stats[wi].wrong || 0) + 1; }
        sfx('wrong', { volume: 0.7 });
        log('bad', who, raw);
        if (S.word && raw.length > 1) {
          var dist = editDistance(raw, S.word);
          var limit = Math.floor(raw.length / 4);
          if (dist > 0 && dist <= limit) {
            log('good', null, '很接近了哦！');
          }
        }
      }
    });

    /* screen flow：开始按钮由 menu.js 校验人数/准备状态后调用 DG_App.startNet()，
       不能再在这里直接 startGame，否则房主会绕过联机检查单机开局。 */
    $('#beginBtn').addEventListener('click', beginDrawing);
    $('#nextRoundBtn').addEventListener('click', nextRound);
    $('#againBtn').addEventListener('click', function () {
      var ns = window.DG_Net && DG_Net.state;
      if (ns && ns.connected) {
        if (!ns.isHost) {
          if (window.DG_Menu && window.DG_Menu.toast) { window.DG_Menu.toast('等待房主开始下一局'); }
          return;
        }
        var startPlayers = ns.players.filter(function (p) { return !p.offline; }).map(function (p) { return { name: p.name }; });
        DG_Net.broadcast({ type: 'start', config: window.DG_CONFIG || {}, players: startPlayers });
        window.DG_App.startNet(window.DG_CONFIG || {}, startPlayers);
      } else {
        $('#screenFinal').hidden = true;
        S.round = 0;
        startGame();
      }
    });

    /* player setup */
    /* 已移除本地 BOT / 加人功能：多人请使用局域网联机 */

    /* keyboard */
    document.addEventListener('keydown', function (ev) {
      if (S.paused) { ev.preventDefault(); return; }
      var tag = (ev.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || ev.metaKey) { return; }
      var k = ev.key.toLowerCase();
      if (ev.ctrlKey) {
        if (k === 'z' && !ev.shiftKey) { undo(); broadcastCanvasState(); }
        else if (k === 'y' || (k === 'z' && ev.shiftKey)) { redo(); broadcastCanvasState(); }
        else { return; }
        saveMLDraft();
        ev.preventDefault();
        return;
      }
      if (k === 'b') { setTool('brush'); }
      else if (k === 'e') { setTool('eraser'); }
      else if (k === 'f') { setTool('fill'); }
      else if (k === 'z') { undo(); }
      else if (k === 'c') { clearBoard(); }
      else if (k === 'p') { /* 原版无偷看功能 */ }
      else { return; }
      ev.preventDefault();
    });

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(fitCanvas, 120);
    });
    window.addEventListener('orientationchange', function () { setTimeout(fitCanvas, 250); });
  }

  /* --------------------------------------------------------------------- boot */
  initSetup();
  initSwatches();
  bindEvents();
  setInputEnabled(false);
  lockBoard(true);
  fitCanvas();
  requestAnimationFrame(fitCanvas);
  setTimeout(fitCanvas, 300);

  /* 供主菜单调用：从游戏内退回菜单 */
  window.addEventListener('storage', function (e) {
    if (e && (e.key === 'dg_trophies' || e.key === 'dg_trophies')) { showTrophyBadge(); }
  });
  setTimeout(showTrophyBadge, 800);
  window.DG_App = {
    setLobbyPlayers: setLobbyPlayers,
    setLobbyReady: setLobbyReady,
    broadcastMyAvatar: broadcastMyAvatar,
    handleOfflinePlayers: handleOfflinePlayers,
    exportLoungePng: exportLoungePng,
    exportLoungeSvg: exportLoungeSvg,
    getLoungePngData: getLoungePngData,
    beginReconnect: beginReconnect,
    startNet: function (cfg, players) {
      window.DG_CONFIG = Object.assign({}, window.DG_CONFIG || {}, cfg || {});
      if (players && players.length) {
        S.players = players.map(function (p, i) {
          var pl = makePlayer(i);
          if (p && p.name) { pl.name = p.name; }
          return pl;
        });
      }
      try { startGame(); } catch (e) { console.error('startNet failed', e); }
    },
    refreshSetup: function () { renderPlayerSetup(); },
    quit: function () {
      gravityFreezeAndStop();
      clearChainVoteClock(); clearComicCurateClock(); clearChainCurateClock();
      resetPauseState();
      S.running = false;
      stopTimer();
      stopFade();
      setInputEnabled(false);
      lockBoard(true);
      ['screenHandover', 'screenRoundEnd', 'screenFinal'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) { el.hidden = true; }
      });
      $('#app').setAttribute('aria-hidden', 'true');
    },
    state: S
  };
})();
