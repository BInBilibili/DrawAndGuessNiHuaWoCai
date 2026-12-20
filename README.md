# 你画我猜 · 泥画我猜（网页复刻版）

用反编译 + 资源提取的方式，把 Steam 游戏《Draw & Guess》复刻成网页游戏。前端是**无需构建的 HTML/CSS/JS**；本地联机由零依赖的 Node.js WebSocket 房间服务器提供。

在线试玩（`origin/master` 的旧版本）：https://binbilibili.github.io/DrawandGuessNiHuaWoCai/

## 玩法与当前能力

- 6 种模式：竞猜 / 接龙 / 漫画 / 机器眼 / 茶绘 / 大逃杀
- 局域网联机：创建/加入房间、准备、聊天、同步作画、房主转让、踢人、掉线宽限与快照式重连
- 机器眼：全员同时选同一组 3 词、各自作画，房主用原版 FragonardV2 ONNX（onnxruntime-web WASM）真实识别并统一结算；含 863 标签 × 12 语种
- 角色收藏：16 个基础皮肤的原始 Spine 2D 骨架/图集/贴图，角色详情实际播放动画（spine-canvas 4.3.14）
- 茶绘：滑入式聊天抽屉、准备按钮与进度、玩家列表、保存画作（命名 / 保存到佳作簿 / PNG / SVG）
- 漫画：作者在展示后选他人的画格（+25 待购买结算）、`comicPickTime` 展览会倒计时、反向阅览与 TTS 开关
- 素材归档：原版 267 条音频 Ogg / 2620 张 Sprite WebP 全量副本（见 [web/assets/original/README.md](web/assets/original/README.md)）
- 词库 12 语言 18,247 词、漫画标题 503 条，与解包原版逐项一致

与原版的逐项差异、已修复项和仍未等价的部分，见 [docs/version-difference-audit.md](docs/version-difference-audit.md)。

## 运行

1. 安装 Node.js 18+。
2. 双击 `start-lan.cmd`，或运行 `node server/lan-server.js`。
3. 打开 `http://localhost:8787/`；同局其他玩家长按局域网地址访问。
4. 只预览页面可直接打开 `web/index.html`，但联机房间需要先启动服务器。

## 目录

- `web/` 游戏本体（HTML/CSS/JS + assets）
- `server/lan-server.js` 静态托管 + WebSocket 房间中继
- `docs/version-difference-audit.md` 本轮与原版反编译源码/资源的差异核验和修复记录
- `docs/ui-parity-audit.md` 进行中的原版场景 UI 审计

## 说明

- 代码为学习/研究用途；游戏美术与音频素材版权归原作者所有，请勿商用。
- 原版为 Unity + Hazel + PlayFab 的联机游戏；本项目是独立重写，不是官方源码分支，也没有接入原版云端或 PlayFab 账号。机器眼使用原版 ONNX 权重经浏览器 WASM 推理（预处理是位图近似），不是原版 Unity 端。
- `web/README.md` 是早期追加式开发日志，部分段落与当前实现冲突；验收以代码和差异审计报告为准。
