# UI 对照原版审计（进行中）

证据来源：`D:\steam\steamapps\common\Draw & Guess\beta\Draw&Guess_Data\StreamingAssets\aa\StandaloneWindows64\desktopscenes_StandaloneWindows64_scenes_all.bundle`（UnityFS，127 MB）
工具：UnityPy 1.25.4（读 GameObject / Transform / RectTransform 对象层级）。

场景规模：28,083 GameObject / 760 Canvas / 42,184 MonoBehaviour / 28,003 RectTransform。

## 1. 茶绘页（LobbyDrawingUI）— 有证据

`GameObject "LobbyDrawingUI [Can be disabled]"` 的直接子节点：

```
DrawableSurface
LineParent (Layer1..3)
LobbyDrawingButtons (SmallNavButton-TogglePlayers, SmallNavButton-Export)
Body
SaveDrawingDialogue
DragChatIn
TogglePlayersDialogue
DrawingTools
BrushCursor
```

- **没有** RoomCode / 房间号 / 人数条 / 顶层导航标签。
- `RoomCode*` 只出现在加入房间输入框（JoinRoomCodeTxt/Bg/RoomCodeOnReconnect）。
- 因此 20261298 已把茶绘页面里 `.lounge-bar .lb-chip`（人数 + 房号）隐藏。

### 待核对/待补

1. `LobbyDrawingButtons` 有 `TogglePlayers`（玩家列表）与 `Export`（导出）；我们的茶绘页目前是聊天按钮 + 0/1 角标，没有导出/玩家弹层。
2. 原版有 `SaveDrawingDialogue`（保存/导出画作）与 `DragChatIn`（由 `SlideLobbyDrawingChat` 控制滑入/滑出的聊天层）；当时我们未做。
3. 我们茶绘页顶部还有 `房间 / 茶绘` 标签与一排图标；原版 LobbyDrawingUI 子树内没有，可能属于外部 Header，待查。

## 2. 房间页

- 原版 `Lobby.unity` 有 `Header`、`Body`、`Wordlist`、`Backgrounds`、`LobbySettings [Keep Disabled]`、`LobbyDrawing [Leave Active]` 等根节点。
- 我们的房间页：顶栏 / 玩家卡 / 设置卡 / 聊天 / 准备 / 开始（`v20261297` 修了开始按钮遮挡聊天）。
- 待逐项对照（下一步）：顶栏图标数量/顺序、房间页 `Header` 内容、`Wordlist` 面板。

## 3. 对局页

- README 已标注 ⚠️：布局按结构重做，但没有原版游戏内截图做像素级对照。
- 20261297 修了竞猜：画手不再可猜 + 客机收到 `word` 后进入 `beginDrawing`。

## 4. 修复记录

- 20261295：玩家卡「已准备」徽章 + 绿框；房主开始按钮上移不再盖住聊天发送。
- 20261296：茶绘顶栏人数标签静态文本 4-16 → 1-16（随后 20261298 隐藏整个信息 chip）。
- 20261298：依据 LobbyDrawingUI 层级，茶绘页隐藏房间信息 chip。

## 5. 20261299 更新
- 茶绘 `玩家` 图标（原版 TogglePlayersDialogue）：点击弹窗列出房间玩家（房主/掉线标注），可关闭。
- 茶绘 `导出` 图标（原版 SmallNavButton-Export）：下载当前画布 PNG。
- 仍缺：原版导出前的 SaveDrawingDialogue、DragChatIn 可拖聊天层。

## 6. 纠正（第5轮）
- 上轮把 `Header(Exit/Settings/Friends/Tab)` 当大厅顶栏是错的。读 TMP 文本发现 Tab.Text = **"Gallery"**，Friends 的 NumberText = "9+" → 这是**佳作簿页面**的顶栏，不是房间页。
- 房间页真正的 Header 仍需按场景对象实际激活状态/父级来定位，后续不再拿错节点做依据。

## 7. 20261300 截图验证
- 截图：docs/screenshots/ui-verify-lobby-ready-host.png、ui-verify-lounge-host.png、ui-verify-lounge-players-dialog.png（+ guest 两张）
- 截图确认：已准备徽章+绿框生效；开始按钮不再挡聊天；茶绘顶栏无人数/房号；玩家弹层可用。
- 截图发现：大厅底部露出茶绘「暂停作画」#skipBtn → 已在 show('screenSetup') 隐藏；复测 computed display=none。

## 8. 20261301 第二轮修复（茶绘保存/聊天/准备）
- `LobbyDrawingUI` 的 9 个子节点与 `LobbyDrawingButtons → SmallNavButton-TogglePlayers / SmallNavButton-Export` 已用 UnityPy 再次读取确认。
- 新增茶绘保存画作对话框（`SaveDrawingDialogue`）：名称输入、保存到佳作簿、PNG 下载、SVG 下载。SVG 目前内嵌 PNG，不是原版的矢量笔画导出。
- 重做 `DragChatIn`：聊天抽屉按原版 `SlideLobbyDrawingChat` 的 0.2 秒节奏滑入/滑出；只在茶绘显示聊天和「准备就绪」按钮 + `已准备/总人数`，隐藏猜词表单/标题。原版结构里 `ReadyButton` 与 `PlayerCount` 属于聊天层，此前网页版没有可点击的茶绘准备入口。
- 修复 CSS 类名冲突：内部聊天发送表单原来也复用 `.hud-chat`，被茶绘 `.hud-chat { display:none }` 规则隐藏；改成 `.hud-chat-send` 后输入框可见并实测双端送达。
- 双人截图/浏览器回归：聊天滑入、发送、玩家准备 1/2 → 2/2 结束、保存对话框、PNG/SVG 文件名净化、写入佳作簿均通过。

## 9. 20261302 真实 Spine / ONNX / 素材归档
- 角色详情 `cd-spine` 改为真实 Spine 播放：16 个基础皮肤的原始骨架/图集/贴图 + `spine-canvas` 4.3.14，`triangleRendering = true`，`Skeleton.setupPose()`（4.3 API）。AL4N 实测 504×536 canvas 绘制 83,438 个非透明像素，截图 `docs/screenshots/ui-verify-spine-20261302.png`；其他皮肤仍是静态图。
- 顺手修复截图中发现的大厅「暂停作画」`#loungeDrawerBtn`：按钮创建时按 `S.mode === 'lounge'` 设置 display，修复非茶绘页首次渲染时悬浮可见。
- 机器眼使用真实 FragonardV2 ONNX（onnxruntime-web 1.31.1 WASM）；完整 863 标签 × 12 语种在 `web/assets/ml-labels.js`。模型/运行库/许可位于 `web/assets/ml/` 与 `web/assets/ort/`。
- 全量音频与 Sprite 归档在 `web/assets/audio/original/` 与 `web/assets/original/sprites/`；有损压缩副本，不改变当前运行映射。
- 这是运行/资源接入验证，不代表完成对局 HUD 的原版截图像素级核对。
