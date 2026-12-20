/* 机器眼真实推理：原版 FragonardV2_863RGB_0.792.onnx + onnxruntime-web (WASM)。
 * 模型按原版 MLProcessor 的输入约定：[1, 256, 256, 3] float32、RGB 0..255、白底；
 * 先裁出笔迹包围盒，再按较长边缩放到 256×256（原版 BitmapCreator.CreateNormalised 的像素版近似）。
 * ORT 与模型按需加载，加载失败由调用方回退。 */
(function () {
  'use strict';
  var ortPromise = null;
  var sessionPromise = null;
  var session = null;
  var ortLib = null;
  var LABELS = window.DG_ML_LABELS || null;

  function loadOrt() {
    if (window.ort) { return Promise.resolve(window.ort); }
    if (ortPromise) { return ortPromise; }
    ortPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'assets/ort/ort.wasm.min.js';
      s.async = true;
      s.onload = function () {
        var lib = window.ort;
        if (!lib) { ortPromise = null; reject(new Error('onnxruntime-web 未导出全局 ort')); return; }
        lib.env.wasm.wasmPaths = new URL('assets/ort/', location.href).href;
        lib.env.wasm.numThreads = 1;
        ortLib = lib;
        resolve(lib);
      };
      s.onerror = function () { ortPromise = null; reject(new Error('onnxruntime-web 脚本加载失败')); };
      document.head.appendChild(s);
    });
    return ortPromise;
  }

  function init() {
    if (session) { return Promise.resolve(session); }
    if (sessionPromise) { return sessionPromise; }
    sessionPromise = loadOrt().then(function (ort) {
      return ort.InferenceSession.create('assets/ml/FragonardV2_863RGB.onnx', { executionProviders: ['wasm'] });
    }).then(function (sess) {
      session = sess;
      return session;
    }).catch(function (e) {
      sessionPromise = null;
      throw e;
    });
    return sessionPromise;
  }

  function labelName(id) {
    if (typeof id !== 'number' || id < 0) { return '—'; }
    if (!LABELS || !LABELS.locales) { return String(id); }
    var lang = (window.DG_Lang && window.DG_Lang.get && window.DG_Lang.get()) || 'zh-Hans';
    var names = LABELS.locales[lang] || LABELS.locales['zh-Hans'] || (LABELS.locales.en || []);
    return names[id] || (LABELS.keys[id] || String(id)).replace(/-/g, ' ');
  }

  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('画作图片无法载入')); };
      img.src = dataUrl;
    });
  }

  // 返回 Float32Array(256*256*3)，或 null 表示空白画布（原版空线条不给分）。
  function prepareInput(dataUrl) {
    return loadImage(dataUrl).then(function (img) {
      var w = img.naturalWidth || img.width;
      var h = img.naturalHeight || img.height;
      if (!w || !h) { return null; }
      var src = document.createElement('canvas');
      src.width = w; src.height = h;
      var sx = src.getContext('2d', { willReadFrequently: true });
      sx.fillStyle = '#fffdf0';
      sx.fillRect(0, 0, w, h);
      sx.drawImage(img, 0, 0);
      var data = sx.getImageData(0, 0, w, h).data;
      var bgR = data[0], bgG = data[1], bgB = data[2];
      var minX = w, minY = h, maxX = -1, maxY = -1;
      for (var y = 0; y < h; y++) {
        var row = y * w;
        for (var x = 0; x < w; x++) {
          var i = (row + x) * 4;
          var delta = Math.abs(data[i] - bgR) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bgB);
          if (delta > 40) {
            if (x < minX) { minX = x; }
            if (x > maxX) { maxX = x; }
            if (y < minY) { minY = y; }
            if (y > maxY) { maxY = y; }
          }
        }
      }
      if (maxX < minX || maxY < minY) { return null; }
      var bw = maxX - minX + 1, bh = maxY - minY + 1;
      var side = Math.max(bw, bh);
      var out = document.createElement('canvas');
      out.width = 256; out.height = 256;
      var ox = out.getContext('2d', { willReadFrequently: true });
      ox.fillStyle = '#fff';
      ox.fillRect(0, 0, 256, 256);
      ox.imageSmoothingEnabled = false;
      var scale = 256 / side;
      var dw = Math.max(1, Math.round(bw * scale));
      var dh = Math.max(1, Math.round(bh * scale));
      ox.drawImage(src, minX, minY, bw, bh, Math.floor((256 - dw) / 2), Math.floor((256 - dh) / 2), dw, dh);
      var p = ox.getImageData(0, 0, 256, 256).data;
      var f = new Float32Array(256 * 256 * 3);
      for (var j = 0; j < 256 * 256; j++) {
        var k = j * 4, q = j * 3;
        // 原版 CreateArrayFromBitmap：透明像素→255；这里背景已经填白，直接取 RGB 0..255。
        f[q] = p[k]; f[q + 1] = p[k + 1]; f[q + 2] = p[k + 2];
      }
      return f;
    });
  }

  function classify(dataUrl) {
    return prepareInput(dataUrl).then(function (input) {
      if (!input) { return { id: -1, confidence: 0, empty: true }; }
      return init().then(function (sess) {
        var ort = window.ort;
        var feeds = {};
        feeds[sess.inputNames[0] || 'input'] = new ort.Tensor('float32', input, [1, 256, 256, 3]);
        return sess.run(feeds);
      }).then(function (result) {
        var out = result[session.outputNames[0]];
        var arr = out.data;
        var best = -Infinity, id = -1;
        for (var i = 0; i < arr.length; i++) { if (arr[i] > best) { best = arr[i]; id = i; } }
        return { id: id, confidence: Number(best) || 0 };
      });
    });
  }

  window.DG_ML = {
    supported: true,
    init: init,
    classify: classify,
    labelName: labelName,
    prepared: prepareInput,
    get state() { return { ready: !!session, loading: !!sessionPromise && !session }; }
  };
})();
