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
2. 原版有 `SaveDrawingDialogue`（保存/导出画作）与 `DragChatIn`（可拖动的聊天层）；我们未做。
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
