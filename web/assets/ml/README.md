# 机器眼真实推理模型

- `FragonardV2_863RGB.onnx`：从原版 beta 的 `data.unity3d` TextAsset（name `FragonardV2_863RGB_0.792`）恢复的原始 ONNX 字节；SHA-256 `e9c25caf20bcc038a36d065c481b3485449d77a9d2419753137f884a69d41965`，27,878,324 bytes。原版 `MLRoundManager` 的机器眼使用分类模型（`OnlyClassification`）；不包含 Showstopper 判定模型。
- 输入：`input` float32 `[N,256,256,3]`（RGB 0–255）；输出：`predictions` `[N,863]`，与 `ordered_labels__84.txt` 的 863 行一一对应（562 easy + 301 difficult）。`ml-labels.js` 还带 12 个 `MLLabels` 语种的名称（去掉了 SmartFormat 前缀）。
- 浏览器推理：`../ort/ort.wasm.min.js` + `../ort/ort-wasm-simd-threaded.{mjs,wasm}`，onnxruntime-web 1.31.1，WASM、单线程，MIT（见 `../ort/LICENSE.txt`）。按需首次加载 26.6 MB 模型和 14.2 MB WASM。
- 预处理是位图近似：`web/ml.js` 在画作快照中按背景差找笔迹包围盒、等比居中缩到 256×256 白底，再取 RGB 0–255。原版 `BitmapCreator.CreateNormalised` 从矢量笔画路径做同类归一化；因此真实推理存在与原生端因输入栅格化产生的置信度差异，不是位级等价。
- 计分沿用原版 `GetScoreChange`：预测正确时 confidence > 0.9 → 3 分，> 0.6 → 2 分，否则 1 分；难题 +1。`web/app.js` 在 `finishMLRound` 中调用本模型；`DG_ML.classify` 失败或浏览器在 `file://` 无法加载 WASM 时回退启发式，并在结果页明确写“回退”。
