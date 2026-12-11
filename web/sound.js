/* 音效管理：素材来自游戏原版 AudioClip（267 个里挑了 27 个）
 * 用 <audio> 元素而不是 Web Audio：file:// 下 fetch 被 CORS 拦，媒体元素可以正常加载。
 */
(function () {
  'use strict';

  var BASE = 'assets/audio/';
  var SFX = ['hover', 'click', 'toggle', 'tab', 'woosh', 'right', 'blip', 'correct', 'wrong',
    'countdown', 'tick-high', 'tick-low', 'victory', 'loss', 'paper', 'receive-word',
    'levelup', 'pen1', 'pen3', 'eraser', 'fill', 'color', 'clear', 'slider', 'submit', 'message'];
  var MUSIC = 'music-menu';

  var saved = {};
  try { saved = JSON.parse(localStorage.getItem('dg_sound') || '{}') || {}; } catch (e) { saved = {}; }

  var state = {
    sound: saved.sound !== false,
    music: saved.music !== false,
    volume: typeof saved.volume === 'number' ? saved.volume : 0.8
  };

  var cache = {};
  var musicEl = null;
  var musicWanted = false;
  var unlocked = false;
  var lastHover = 0;
  var lastOf = {};

  function save() {
    try { localStorage.setItem('dg_sound', JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function el(name) {
    if (!cache[name]) {
      var a = new Audio(BASE + name + '.wav');
      a.preload = 'auto';
      cache[name] = a;
    }
    return cache[name];
  }

  function play(name, opts) {
    if (!state.sound || !unlocked) { return; }
    opts = opts || {};
    var now = Date.now();
    var minGap = opts.gap === undefined ? 45 : opts.gap;
    if (lastOf[name] && now - lastOf[name] < minGap) { return; }
    lastOf[name] = now;

    var base = el(name);
    var node = base.cloneNode(true);
    node.volume = Math.max(0, Math.min(1, (opts.volume === undefined ? 0.9 : opts.volume) * state.volume));
    if (opts.rate) { node.playbackRate = opts.rate; }
    var p = node.play();
    if (p && p.catch) { p.catch(function () {}); }
  }

  function hover() {
    var now = Date.now();
    if (now - lastHover < 90) { return; }
    lastHover = now;
    play('hover', { volume: 0.35, gap: 120 });
  }

  function playMusic() {
    if (!state.music || !unlocked) { return; }
    musicWanted = true;
    if (!musicEl) {
      musicEl = new Audio(BASE + MUSIC + '.wav');
      musicEl.loop = true;
      musicEl.preload = 'auto';
    }
    musicEl.volume = 0.34 * state.volume;
    var p = musicEl.play();
    if (p && p.catch) { p.catch(function () {}); }
  }

  function stopMusic() {
    musicWanted = false;
    if (musicEl) { musicEl.pause(); }
  }

  function syncMusic() {
    if (musicWanted && state.music) { playMusic(); } else if (musicEl) { musicEl.pause(); }
  }

  function unlock() {
    if (unlocked) { return; }
    unlocked = true;
    if (musicWanted) { playMusic(); }
  }

  function api() {
    return {
      play: play,
      hover: hover,
      music: function () { playMusic(); },
      stopMusic: stopMusic,
      unlock: unlock,
      get state() { return { sound: state.sound, music: state.music, volume: state.volume }; },
      setSound: function (on) { state.sound = !!on; save(); if (!on) { /* 静音只停 SFX */ } },
      setMusic: function (on) { state.music = !!on; save(); syncMusic(); },
      setVolume: function (v) {
        state.volume = Math.max(0, Math.min(1, v));
        save();
        if (musicEl) { musicEl.volume = 0.34 * state.volume; }
      },
      toggleMute: function () {
        var on = !(state.sound || state.music);
        state.sound = on;
        state.music = on;
        save();
        syncMusic();
        return on;
      }
    };
  }

  window.DG_Sound = api();

  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, unlock, { once: true, passive: true });
  });
})();
