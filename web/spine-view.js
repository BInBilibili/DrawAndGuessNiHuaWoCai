/* 原版 Spine 2D 角色动画（spine-canvas 4.3.14，骨架 4.3.17–4.3.26）。
 * 运行时与 16 个基础皮肤按需加载；替换角色详情页的静态立绘，失败则回退原图。 */
(function () {
  'use strict';
  var RUNTIME = 'assets/spine/runtime/spine-canvas.min.js';
  var ROOT = 'assets/spine/characters/';
  var ALIAS = { gus: 'gustav' };
  var runtimePromise = null;
  var loadPromises = {};
  var cache = {};

  function loadRuntime() {
    if (window.spine) { return Promise.resolve(window.spine); }
    if (runtimePromise) { return runtimePromise; }
    runtimePromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = RUNTIME;
      s.async = true;
      s.onload = function () { window.spine ? resolve(window.spine) : reject(new Error('spine runtime 未导出 spine')); };
      s.onerror = function () { runtimePromise = null; reject(new Error('spine runtime 加载失败')); };
      document.head.appendChild(s);
    });
    return runtimePromise;
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('贴图加载失败: ' + src)); };
      img.src = src;
    });
  }
  function loadCharacter(key) {
    key = ALIAS[key] || key;
    if (cache[key]) { return Promise.resolve(cache[key]); }
    if (loadPromises[key]) { return loadPromises[key]; }
    var base = ROOT + encodeURIComponent(key) + '/';
    loadPromises[key] = loadRuntime().then(function (spine) {
      return fetch(base + 'model.atlas').then(function (r) {
        if (!r.ok) { throw new Error('atlas HTTP ' + r.status); }
        return r.text();
      }).then(function (atlasText) {
        var atlas = new spine.TextureAtlas(atlasText);
        return Promise.all(atlas.pages.map(function (page) {
          return loadImage(base + encodeURIComponent(page.name)).then(function (img) {
            page.setTexture(new spine.CanvasTexture(img));
          });
        })).then(function () {
          var loader = new spine.AtlasAttachmentLoader(atlas);
          if (key === 'hachi' || key === 'mei') {
            return fetch(base + 'model.json').then(function (r) {
              if (!r.ok) { throw new Error('skeleton HTTP ' + r.status); }
              return r.json();
            }).then(function (json) { return new spine.SkeletonJson(loader).readSkeletonData(json); });
          }
          return fetch(base + 'model.skel').then(function (r) {
            if (!r.ok) { throw new Error('skeleton HTTP ' + r.status); }
            return r.arrayBuffer();
          }).then(function (buf) {
            return new spine.SkeletonBinary(loader).readSkeletonData(new Uint8Array(buf));
          });
        }).then(function (data) {
          var asset = { spine: spine, data: data };
          cache[key] = asset;
          return asset;
        });
      });
    }).catch(function (e) {
      loadPromises[key] = null;
      throw e;
    });
    return loadPromises[key];
  }

  function mount(canvas, charKey, options) {
    options = options || {};
    charKey = ALIAS[charKey] || charKey;
    var token = (canvas.__dgSpineToken || 0) + 1;
    canvas.__dgSpineToken = token;
    loadCharacter(charKey).then(function (asset) {
      if (canvas.__dgSpineToken !== token) { return; }
      try {
        start(canvas, token, asset);
      } catch (e) {
        console.warn('Spine 启动失败', charKey, e);
        if (options.fallback) { options.fallback(); }
      }
    }).catch(function (e) {
      console.warn('Spine 资源加载失败', charKey, e);
      if (canvas.__dgSpineToken === token && options.fallback) { options.fallback(); }
    });
    return true;
  }

  function start(canvas, token, asset) {
    var spine = asset.spine;
    var data = asset.data;
    var ctx = canvas.getContext('2d');
    var skeleton = new spine.Skeleton(data);
    skeleton.setupPose();
    var animations = data.animations.map(function (a) { return a.name; });
    var idle = animations.indexOf('idle') !== -1 ? 'idle' : animations[0];
    var stateData = new spine.AnimationStateData(data);
    stateData.defaultMix = 0.2;
    var state = new spine.AnimationState(stateData);
    if (idle) { state.setAnimation(0, idle, true); }
    var renderer = new spine.SkeletonRenderer(ctx);
    renderer.triangleRendering = true;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cssW = 0, cssH = 0;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) { return; }
      cssW = rect.width; cssH = rect.height;
      var w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function fit() {
      // 先按未缩放骨架取包围盒，选择“较长边贴合卡片”的等比缩放。
      skeleton.scaleX = 1; skeleton.scaleY = -1;
      skeleton.x = 0; skeleton.y = 0;
      skeleton.updateWorldTransform(spine.Physics.update);
      var off = new spine.Vector2(), size = new spine.Vector2();
      skeleton.getBounds(off, size);
      if (!size.x || !size.y) { return; }
      var scale = Math.min((cssW - 18) / size.x, (cssH - 14) / size.y);
      skeleton.scaleX = scale;
      skeleton.scaleY = -scale;
      skeleton.updateWorldTransform(spine.Physics.update);
      var off2 = new spine.Vector2(), size2 = new spine.Vector2();
      skeleton.getBounds(off2, size2);
      skeleton.x = (cssW - size2.x) / 2 - off2.x;
      // 人物脚底贴卡片下沿（与静态图的 object-position:bottom center 一致）。
      skeleton.y = (cssH - 7) - (off2.y + size2.y);
      skeleton.updateWorldTransform(spine.Physics.update);
    }
    resize();
    fit();
    canvas.setAttribute('data-spine-ready', '1');
    var last = 0;
    function frame(now) {
      if (!canvas.isConnected || canvas.__dgSpineToken !== token) {
        canvas.__dgSpineRaf = 0;
        return;
      }
      var rect = canvas.getBoundingClientRect();
      if (Math.abs(rect.width - cssW) > 1 || Math.abs(rect.height - cssH) > 1) {
        resize(); fit();
      }
      var dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0.016;
      last = now;
      state.update(dt);
      state.apply(skeleton);
      skeleton.updateWorldTransform(spine.Physics.update);
      ctx.clearRect(0, 0, cssW, cssH);
      renderer.draw(skeleton);
      canvas.__dgSpineRaf = requestAnimationFrame(frame);
    }
    canvas.__dgSpineRaf = requestAnimationFrame(frame);
  }

  window.DG_SPINE_ENABLED = true;
  window.DG_Spine = {
    mount: mount,
    load: function (key) { return loadCharacter(ALIAS[key] || key); },
    get loaded() { return Object.keys(cache); }
  };
})();
