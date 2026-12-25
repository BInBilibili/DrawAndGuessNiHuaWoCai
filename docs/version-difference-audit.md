# 项目版本 × 原版 · 差异核验与修复（20261302）

核验日期：2026-12-20。范围：`master` 的 `e2d2ced` 之后的累计修改，页面缓存版本 `20261302`，对照 Steam《Draw & Guess》`beta` 的反编译源码与原版解包资源。

## 结论

这是 Steam《Draw & Guess》（AppID 1483870）的**网页同人复刻**，不是官方源码分支。原版是 Unity 6 + C# + Hazel/PlayFab；当前是 HTML/CSS/JS 前端 + 零依赖 Node 局域网中继。

本轮把三个此前属于“没做”的核心差异落到了实际可运行：

1. **机器眼真实 ONNX**：原版 FragonardV2 权重 + onnxruntime-web WASM，863 标签，原版置信度计分；包括绘制中/结算后重连。
2. **Spine 动画**：16 个基础皮肤的原版骨架、图集、贴图与运行库，角色详情实际播放 `idle` 动画。
3. **部分漫画高级项与规则修正**：评选人改为漫画作者本人、多次出现画的画格不能选自己（单画师漫画允许）、`comicPickTime × 漫画本数` 展览会倒计时自动结算。
4. **全量素材归档**：267 条原版音频 Ogg、2620 张原版 Sprite WebP 以有损压缩副本入库，供继续补齐 UI/玩法。

仍不能称为 1:1：云端服务、完整语音 TTS、原版矢量/刚体/过场表现、全皮肤 Spine、完整本地化等仍在下面的“仍未等价”表内。**真实 ONNX ≠ 原始 Unity 端逐位等价**：浏览器推理是真的，但输入是栅格化近似。

## 20261302 已落地并验证

| # | 原版依据 | 当前修改 | 验证 |
| --- | --- | --- | --- |
| 1 | `MLProcessor` 用 `InferenceSession` 加载 Fragonard 分类模型；`MLRoundManager.GetScoreChange` 按置信度 >0.9 / >0.6 计分 | `web/ml.js` 按需加载 onnxruntime-web 1.31.1（单线程 WASM），读取原版 26.6 MB `FragonardV2_863RGB.onnx`（`input` [N,256,256,3] → `predictions` [N,863]），`web/assets/ml-labels.js` 含 863 个标签、难度与 12 语种名称；`finishMLRound` 改为异步真实推理，失败才回退启发式并写明 | 无头 Edge 直接推理合成太阳图：id 730「阳光」/0.926；机器眼整局画同一太阳（JPEG 快照后）得到「阳光」/0.889，按阈值 +2；2 端各画 25 笔均返回 `engine:'onnx'`。详见 `web/assets/ml/README.md` |
| 2 | 原版 `ReconnectionSequence` 用同步状态恢复对局 | 快照恢复新增机器眼分支：`ml-draw` 重建词表/选词/计时；`ml-choose` 重选词；等待阶段恢复；`ml-result` 用 `S.mlResultRows` 恢复结果表。只属于本人的画稿用 sessionStorage 草稿恢复（宿主快照拿不到客机独立画布） | 双端真实刷新：客机在 `ml-draw` 刷新后 phase/词/选词/剩余时间恢复，本机像素 4916→4916，宿主收到其提交并 ONNX 结算出 2 行；结果页再刷新仍恢复 2 行；无未捕获异常 |
| 3 | 原版角色为 Spine 2D；解包基础皮肤骨架 4.3.17–4.3.26 | 原包用 `surrogateescape` 重取二进制骨架，16 个基础皮肤（含 Hachi/Mei 的 JSON 骨架）连图集/贴图共 41.7 MB；`web/spine-view.js` 使用官方 `spine-canvas` 4.3.14 的 triangle rendering，角色详情替换静态立绘，失败回退静态图。修了 `setupPose()` API 与 `triangleRendering` | 16/16 骨架在浏览器解析成功（103–192 根骨骼、13–15 个动画）；AL4N 详情 canvas 504×536 实际绘制 83,435 个像素，0.9 秒前后 49,854 个像素变化确认 `idle` 在播放；截图人工核对为正面完整角色；无错误 |
| 4 | `ComicRoundManager.ReceiveCuratedPanelNumber` 只接受当前漫画 starter 的评选；`AllowOwnImages` 为所有画格同一画师时 true；`StartConventionPhase` 计时为 `ComicConventionTimeSec × 漫画数 + 过场` | `S.comicCurators = 各漫画 starter`（之前随机指派非作者是错的）；作者不能选自己的格子，但全部画格来自同一画师时允许；入选格作者仍记为 collaborator，首次购买才 +25；`comicPickTime` 开始 `秒数 × 漫画数` 展览会倒计时，到点房主发终局 | 3 端、2 格漫画：三位作者各自选中其他玩家的画格；1 秒设置时计时显示约 0:03、3 秒后自动出最终页，客机同步结束；无异常 |
| 5 | 解包有 267 条音频、2620 张 Sprite；当前运行只用 27 条 WAV | `web/assets/audio/original/`：267 条 Ogg Vorbis 全量（30.1 MB，原 WAV 363 MB）；`web/assets/original/sprites/`：2620 张 WebP q90 全量（48.4 MB，原 PNG 208 MB），各有 manifest。它们是**归档副本**，当前运行时仍用 27 条 WAV，未全部接线 | 清单与文件数核对 267/267、2620/2620；见 `web/assets/original/README.md` |
| 6 | 运行相关 | `server/lan-server.js` 补 `.wasm` / `.mjs` / `.onnx` MIME；修复 `#loungeDrawerBtn` 在非茶绘页面首次渲染时悬浮可见的问题；缓存版本 `20261302` | 静态头返回 wasm `application/wasm`；Spine 详情截图无「暂停作画」残留；整页无未捕获异常 |

### 20261301 第一批（上一轮，也已包含在本次提交）

- 茶绘：保存画作对话框（命名、佳作簿、PNG/SVG；SVG 仍内嵌位图）、滑入聊天抽屉、准备按钮与 `已准备/总人数`；修复内层聊天表单 `.hud-chat` 同名被隐藏。
- 竞猜：超时后画手仍按 `3+已猜中人数` 计分；迟到 `guessRequest` 不加分；错误猜测同步到所有客端。
- 接龙：`SGuessSeconds` 生效，超时自动提交空答案。
- 配置：`provideOwnWords/customWords/disableTTS/comicShowTitle/comicShowAll/skipTransitions/loungeTopic/locked` 已同步；漫画方向仅左右两值并按 `rl` 反向展示；`disableTTS` 生效。
- 机器眼网络：重写为同组 3 词→全员选词→各自独立画布→上传→宿主统一结算→广播；终局去假机器人。
- 联机聊天：发送者按本机 player index，接收端按名字找头像；修复 `loungeTopic`。
- 重力：茶绘/机器眼之外的最近一笔位图近似（1200 px/s² 下落、按列底边碰撞、2.5 秒冻结）；不是多刚体。

上一轮 7 组 66 条断言已在本轮按真实 ONNX 预期重新校准并全部复跑通过。历史细节截图：[茶绘聊天抽屉](screenshots/ui-verify-lounge-chat-20261301.png)、[茶绘保存对话框](screenshots/ui-verify-lounge-save-dialog-20261301.png)。

## 仍未等价 / 仍需谨慎表述

| 领域 | 原版 | 当前状态（20261302） |
| --- | --- | --- |
| 在线服务 | Hazel + PlayFab + 中继；账号、云端数据、好友、排行榜、任务等 | 仍是 LAN `ws://` 房号房间 + `localStorage`；无账号鉴权/TLS/公网匹配。好友、画廊、任务、段位仍本地简化 |
| ONNX 保真度 | Unity 内 `InferenceSession`，`BitmapCreator.CreateNormalised(lines,…)` 用矢量笔画包围盒归一化 | 模型与输出标签真实；输入是从画布快照按背景差取 bbox 缩到 256×256 的位图近似，压缩/线宽会改变置信度（同图直接 0.926 → 游戏快照 0.889，结果同词但分数 3→2）。未加载/使用 Showstopper 判定模型。首次需下载 26.6 MB 权重 + 14.2 MB WASM；加载失败回退启发式（界面会标） |
| Spine 覆盖 | 全角色、多皮肤及对局内 draw/correct/win/lose 等动画 | 仅 16 个基础皮肤；仅角色详情页播放 `idle`；其余皮肤静态图；未接入对局中的动作切换。Spine 资产为原始皮肤，运行库为官方 4.3.14（骨架最高 4.3.26，实测可解析渲染） |
| 素材归档/本地化 | 全量音频、Sprite、Texture2D；UI/词条 2308 键×12 语种 | 267 音频与 2620 Sprite 已压缩归档，但运行只接 27 条 WAV；归档为有损重编码（q4/q90），原件不在 Git。词库 12 语种 18,247 词、503 漫画标题、机器眼 MLLabels 863×12 已对齐；一般 UI 文案本地化仍不全 |
| 漫画/TTS | 过场动画、逐格展示配音、远程 TTS 服务、`ComicAllPrevDrawingsVisibleToAll`、`ComicSkipTransitions`、`anonVote` | `comicPickTime` 与作者评选已生效；`comicShowTitle` 只做第一格后模糊词条近似；`comicShowAll`、`anonVote` 无行为；`skipTransitions` 无独立过场可跳过（网页版原本无该过场）；TTS 仍是浏览器 `speechSynthesis`（zh-CN），不是原版远程音频 |
| 大逃杀/重力/UI 审计 | 服务器下发淘汰人数；逐笔独立刚体可碰撞反弹；完整原版场景 | 大逃杀仍最低分淘汰的本地近似；重力仍单笔位图近似（无多刚体/反弹/旁观动画）；房间页真实 Header、对局 HUD 像素级对照仍未完成 |

## 本轮验证（真实 Node 中继 + 无头 Edge）

- `node --check`：`web/` 11 个 JS + `server/lan-server.js` 共 12 个文件全部通过。
- 11 组浏览器回归：上一轮 7 组（茶绘 22、竞猜 11、接龙 6、机器眼 2 端 12、机器眼单人 5、隔离 4、重力 6）+ 本轮 4 组（ONNX 端到端 7、机器眼重连 8、Spine 6、漫画 7）= **94 PASS / 0 FAIL**。
- 整套串跑时重连脚本曾因 `drawTime=10` 秒窗口太紧出现 2 条超时失败；仅把测试窗口放宽到 30 秒后单独复跑 8/8 通过（业务代码未改）。
- 真实 ONNX：合成太阳图与整局计分用模型输出；模型文件 SHA-256、输入输出契约与来源见 `web/assets/ml/README.md`。
- 真实 Spine：16 个骨骼解析、渲染像素、截图检查；`DG_Spine.load` 逐个成功。
- 机器眼重连：双端在 `ml-draw`、`ml-result` 分别刷新，状态、私有画稿、结果表恢复。
- 漫画：3 端 2 格，作者评选、他人格子约束与倒计时自动结束通过。
- 回归脚本是 `%TEMP%` 下的临时脚本，不随仓库发布；截图和物料已入仓库。
- 实测截图：[Spine 角色详情](screenshots/ui-verify-spine-20261302.png)。

## 文档同步

- `README.md`：更新运行能力、模型/Spine/素材归档说明与版权提示。
- `web/README.md`：顶部 20261302 当前状态覆盖历史日志中“机器眼不是真 AI / Spine 未发布 / 漫画高级项只存配置 / 机器眼重连未验证”等过期说法。
- `docs/ui-parity-audit.md`：追加 20261302 Spine/素材记录。
- `web/assets/ml/README.md`：模型来源、SHA-256、输入输出和预处理边界。

## 20261303 大厅聊天热修

- 症状：截图右侧（客机）把自己刚发的消息也标成“房主”；左侧房主端实际收到的客机消息署名是正确的。
- 根因：`web/menu.js` 的 `lobbySay()` 本地回声写死取 `DG_App.state.players[0].name`，而 `players[0]` 永远是房主。网络发出时用的 `selfName` 本来是对的，但客机自己的消息不会回传给本机（服务器广播排除发送者），所以只有客机的本地回声出错。
- 修复：本地回声改用 `DG_Net.state` 中 `id === DG_Net.state.id` 的玩家昵称（后备取 `isSelf` / `myNickname()`）；`web/net.js` 把 relay 信封作为第二参数传给监听器，菜单/对局 `chat` 与 `emote` 优先采用服务器附带的 `name`，覆盖客户端伪造的 `name`。缓存版本升到 `20261303`（`net.js` 也加版本）。
- 验证：两个无头 Edge 连同一台服务器；房主发 `H1 房主测试`、客机发 `G1/G2 客机测试`，两端日志均为 `玩家1：H1…`、`GuestB：G1…`、`GuestB：G2…`，无重复；客机伪造 `name:'伪造名字'` 时，房主端仍显示服务器署名的 `GuestB`。新增 6 条断言全过，原茶绘双端 22 条回归复跑全过。静态资源由正在监听的 8787/8788 实例即时读取，无需重启服务器；浏览器刷新页面即可加载 `20261303`。
- `web/assets/original/README.md`：全量 Ogg/WebP 归档来源、体积和“有损压缩、未全部接线”的边界。

## 20261304 大厅自定义出题 / 词库按钮修复

- 症状：选择“允许玩家自己出题”后返回大厅，仍显示 `default - 简体中文` 蓝色词库胶囊和眼睛按钮；房主点眼睛还会打开整页房间设置，客机也能点眼睛。
- 根因：`renderLobby()` 只判断 `CONFIG.wordlist === 'custom'`，漏掉 `CONFIG.provideOwnWords`；眼睛按钮与整行 `#lbRows` 的“房主修改房间设置”点击处理器共用事件冒泡，点击眼睛会先开词库弹层再触发房间设置；眼睛按钮还给所有角色创建；`openWordlistPicker()` 在大厅只改本地 `CONFIG`，没有写回 `DG_CONFIG`/广播。
- 修复：`provideOwnWords || wordlist === 'custom'` 时大厅只显示纯文本“玩家自己出题”，不渲染词库蓝色胶囊与眼睛；仅主机/离线单机渲染眼睛；眼睛点击 `preventDefault + stopPropagation`，而 `#lbRows` 也忽略内部 button；大厅眼睛选词库后调用 `applyConfig()`，更新 `DG_CONFIG`、广播 `roomConfig` 并刷新两端大厅；`syncLobbySummary()` 同步“玩家自己出题”；`inGame(false)` 时隐藏遗留的茶绘悬浮“暂停作画”按钮。缓存版本升到 `20261304`。
- 验证：双端（8788）实际会话：选择“允许玩家自己出题”后两端大厅均显示“词库列表：玩家自己出题”且 `lb-wordlist`/眼睛数量均为 0；切回普通词库后房主 1 个眼睛、客机 0 个；房主点眼睛只打开“选择词库”弹层（`screenCreate` 仍隐藏），选择 English 后两端大厅同步为 `default - English` 且无设置页误跳；共 12 条断言全过、无异常。

## 20261305 茶绘离队重进 / 房主开局修复

- 症状一：全员在茶绘时，客机按右上角退出房间再重新加入，房主点“房间”回到大厅后玩家卡只剩房主（服务端实际有 2 人）；随后客机准备、房主点开始，在 2 人接龙时房主弹“至少需要 4 人”却已经独自进入游戏画面（图3）。
- 根因一：客机退出时 `app.js` 的 `handleNetLeft()` 从 `S.players` 移除了客机；客机重进时 `menu.js` 的 `players` 处理器只在 `screenSetup` 可见时 `setLobbyPlayers`，而房主此时在茶绘（`screenSetup` 隐藏）只走了 `handleOfflinePlayers()`，不会补回新 id 的玩家，也不更新 `S.players`；离开茶绘回大厅 `applyLobbyAfterLounge()` 又没从权威名册重建。
- 根因二：`app.js` 先注册了 `#startBtn → startGame`，`menu.js` 的 `#startBtn` 校验处理器后执行。2 人接龙点击开始时房主先本地 `startGame()`，随后 menu 校验才发现 `activeCount < 4` 并 `return`，于是只广播失败、客机完全没收到 `start`。这是“房主独自进入 + 人数不足 toast”同时出现的原因。
- 修复一：新增 `syncLobbyAppPlayers(list)`：从服务器 `players`（只取非 offline）重建 `S.players`，按 id 找本机、按 host 标记房主，并同步 ready；当大厅可见、设置/加入等非对局界面（`#app aria-hidden`）或当前 `mode === 'lounge'` 时收到权威名册就调用它。`applyLobbyAfterLounge()` 回大厅前也从 `DG_Net.state.players` 重建。正式竞猜/接龙/机器眼/漫画对局中仍走原 `handleOfflinePlayers` 标记 offline，不破坏快照/分数状态。
- 修复二：删除 `app.js` 对 `#startBtn` 的直接 `startGame` 监听；`menu.js` 的 `#startBtn` 先做主机/人数校验，通过后房主广播 `start`，再调用 `DG_App.startNet(window.DG_CONFIG, startPlayers)` 启动房主本地对局；客机由原有 `DG_Net.on('start') → DG_App.startNet` 启动。离线单机通过同一入口 `startNet(cfg, null)`。不满足条件的点击会留在房间页并只显示 toast。
- 验证：双端无头 Edge（8788）复现：两玩家进同一房间→房主点茶绘→两边“进入画布”→客机 `#ltLeave` 退出（服务端名册 1 人、房主 S.players 1 人）→客机从加入弹层重进（服务器与房主 S.players 都恢复 2 人，且当时仍在 lounge）→房主点房间回大厅，两端玩家卡均为两人。切到接龙（2 人在线）→客机准备→房主点开始：房主/客机都仍在大厅，toast 为“此模式至少需要 4 人（当前在线 2 人）”，无人进游戏。切到竞猜（2 人可开）→点击开始：两端同时进入 guess、S.players 均为 2 人。新增 9 条断言全过，无异常；整套 14 组浏览器回归 121 PASS / 0 FAIL；缓存版本升到 `20261305`。

## 20261306 漫画出题阶段同步

- 现象：2 人漫画开局时房主和房客都出现“自己出一个词”；房主一提交就进入作画（词 321321、59 秒计时），房客还在输入（剩余 41 秒）。
- 原版语义：`ComicRoundManager.StartChooseWordsPhase()` 给每位玩家建立 `GameChainStartPickedWord`，并等 `AllSubmitted()` 后才进入 `PrepareDrawingPhase()`。所以**每位玩家各为自己的一本漫画选择起始词本身是正确行为**；错误在于我们此前没有把选词当房主同步阶段，各客户端本地提交后立刻各自 `comicBeginPanel()`。
- 修复：`prepareComic()` 只调用 `comicAskWord()`；客机提交 `comicWord` 给房主，房主在 `comicHostReceiveWord()` 收集所有玩家的词；只有 `count === players.length` 才广播 `comicWordsReady` 并调用 `comicBeginPanel()` 开始第 1 格；客机收到 `comicWordsReady` 写入同一词组后一起作画。房主尚未提交自己的词时，即使先收到客机的词也保留房主输入页不被等待层盖掉。顺带修复 `showOwnWordInput()` 手动提交未 `stopPickTimer()` 的问题，避免 45 秒后超时回调再次提交随机词覆盖玩家输入。
- 验证：双端（8788）无头 Edge：进入漫画后两端同在 `comic-word`；房主提交“房主词”后仅房主进入 `comic-word-wait`（`running=false`、等待层可见、`pickTimer` 已清），客机仍可输入；客机提交“房客词”后两端同时 `phase='panel'`/`running=true`，且两端 `S.comics[].word` 都为 `['房主词','房客词']`、输入/交接层均隐藏。新增 8 条断言全过；整套 15 组浏览器回归 129 PASS / 0 FAIL。缓存版本升到 `20261306`。

## 20261307 自定义出题单字中文修复

- 现象：画面出现“用这个词”按钮，输入框已显示“鸡”，点击却无法提交，倒计时继续走。
- 根因：`showOwnWordInput()` 沿用了错误的 `v.length < 2` 最小长度校验。原版 `TypeWordPrompt.ValidateInput()` 为 `input.Length > 0 && !string.IsNullOrWhiteSpace(input)`，单字中文词合法；原版提交到主机后才 `Trim().Truncate(47)`。
- 修复：自定义出题仅拒绝空/全空白，允许单字；提示文案改成 `1–12 字`（输入框保持 12 字符上限），同步更新 `web/README.md` 旧说明；保留 20261306 的漫画全员提交同步。缓存版本升到 `20261307`。
- 验证：双端（8788）漫画：房主填“鸡”、客机填“猫”，均可提交；房主提交后仍先等待，客机提交后两端同时 `panel/running`，且 `S.comics[].word` 均为 `['鸡','猫']`；原 8 条断言全部通过（改为单字输入）且无异常。

## 20261308 漫画排班：首格不画自己的漫画

- 原版规则：`ComicRoundManager` 在每次 `PrepareDrawingPhase()` 同时给**所有仍在场的玩家**各分配一个格子（每个玩家同一时间只画一格，不是合画同一张）；`ComicDrawScheduleBuilder.GetCandidates()` 首格明确 `currentPanelNum != 1 || comicOwnerIdx != drawerIdx`，即第 1 格不能画自己的漫画，相邻格也不能重复同一本。`ComicDrawScheduleBuilder.Build` 还会按历史配对计数 + 随机选择平衡排班。画完后每本漫画在展示环节由发起人选一格合作者画格，首次购买才结算 +75/+25。
- 此前网页版错误：`comicBeginPanel()` 的 `c = (me - step) mod n` 让第 1 格每个人画自己的书（图上左边显示“鸡”、右边显示“鸭”并各自作画），与首格禁自画冲突。
- 修复：增加 `comicOwnerForStep()`，按 `c = (me - step - 1) mod n` 的固定错位轮转；第 1 格一定画别人的漫画，相邻格不重复、每 n 格遍历所有漫画。`comicBeginPanel()` 与 `applySnapshot()` 重连恢复都使用同一排班函数。与原版的区别：网页版用确定性轮转，不照搬原版按历史配对随机平衡的随机排班。
- 验证：双端（8788）漫画，房主填“鸡”、客机填“猫”：两词收齐前都不作画；开始后两端同时 `panel/running=true`，房主（me=0）`comicMine=1`、`word='猫'`，客机（me=1）`comicMine=0`、`word='鸡'`；既有三端 2 格漫画全流程（换书、提交、评选、展览会倒计时）复跑 7 条全过。缓存版本升到 `20261308`。

## 20261309 漫画提前完成 / 退出确认（复核原版）

- **原版确认有提前提交**：此前 8e86fba 以“原版没有手动完成按钮”为由隐藏了自造按钮，这个判断不成立。`IngameDrawModule` 有 `protected ProgressButton SubmitButton`；`ComicDrawModule.StartDrawTimer()` 在启动计时时 `SubmitButtonController.SetInteractable(true)`，`SubmitDrawing()` 调用 `timer.RemoveAction()` 后立刻提交当前画作；`ChainDrawModule`、`MLDrawModule` 同样以 `timer.Activate(timerState, SubmitDrawing)` 绑定超时，并有可交互的 `SubmitButton`。现在网页版漫画作画时显示「画完这一格」（接龙「画完了」、机器眼「完成作画」），点击只为本人立即提交并停本人计时，不替其他玩家提交；全员提交后进入下一格/结算。
- **退出按钮重复**：原 HUD 同时有 `hudBackLobby` 和 `toMenuBtn` 两个都用 `back-white.png` 的图标。前者直接本地回大厅且完全不通知服务器；后者直接回主菜单且没有 `DG_Net.leave()`，造成幽灵房间/不同步。原版 `RoundManager.GetLeavePrompt_Host/Client` 只有一个退出入口，弹出 `BoxManager.ShowLeaveReturnLobbyBox`（房主，含返回大厅）/ `ShowLeaveBox`（客机）；选退出还要 `ConfirmLeavingGame` 确认。
- 修复：删除重复的 `hudBackLobby` 按钮及处理器，HUD 只保留一个 `toMenuBtn`（title=退出游戏）。点击先弹「退出游戏」确认框并保留 `取消`；房主额外显示「返回等候房间」→ 广播 `abortLobby` 并本地 `dg-abort-lobby`，两端回到等待厅且连接保留；「退出到主菜单」先 `DG_Net.leave()` 再 `DG_App.quit()` 并回主菜单。客机只有「退出到主菜单 / 取消」；底线不足时房主会自动回房间。
- 验证：双端（8788）漫画，双方提前提交后约数百毫秒从第 1 格进入第 2 格（未等 60 秒）；HUD 只有 1 个退出入口。房主点退出弹窗三选项、取消后计时继续、选返回等候房间后两端都回到大厅且保持连接；客机弹窗只有两选项，确认退出后客机回主菜单并断线、房主因人数不足回大厅。新增 10 条断言全过；整套 16 组浏览器回归 140 PASS / 0 FAIL。缓存版本升到 `20261309`。

## 20261310 全量差异复核：撤销/重做、画册翻页、终局联网、接龙投票与漫画评选超时

这轮重新读了 `DrawingToolHub` / `UndoSystem` / `DrawModule` / `ArtbookViewer*` / `EndingManager` / `ChainRoundCutoffController` / `ChainModeVoteMatches` / `ComicRoundManager` / `ComicRoundCutoffController` 等原版代码，并检查了网页对局、大厅、画册、设置。补齐的 6 组：

1. **撤销后的重做**：原版 `DrawingToolHub.Redo()`、`DrawModule.Redo()`（`DrawingToolHub.cs:219`、`DrawModule.cs:548`）与默认 Ctrl+Z/Ctrl+Y。网页旧版只有 `undoStack`，没有 redo；快捷键还是无修饰的 Z/C。现在加「重做」按钮、redo 栈（新笔迹清空 redo 分支，上限沿用 8）、Ctrl+Z/Ctrl+Y/Ctrl+Shift+Z。共享画布模式改为发送完整 `canvasSnapshot` 并清空接收端旧历史；原版的跨端撤销/重做因此不再只作用于本地。
2. **佳作簿翻页**：原版 `ArtbookViewerPageModule.ShowNextPage/ShowPreviousPage`，每页 9 格。网页旧 `render()` 固定只画前 18 格，`pages()` 还按 9 算导致页码/页内容不一致；第 19 张起永远看不到。现在每跨页 18 格，上一页/下一页按钮、正确 1/N、边界禁用、删除后夹紧页码；创建/克隆会回到第一页让新画可见。
3. **终局联网**：`#againBtn` 旧版只本地 `startGame()`，客机留在终局；`#backSetupBtn` 只在本地切 DOM，还同时绑了两次。现在房主点「再来一局」会广播 `start`，客机由已有 `start` 监听重开，全部先进入正常起画提示；客机点击会提示等待房主。终局「回大厅」广播 `abortLobby` 并离开终局，两端回到房间且保留连接。说明：原版 `EndingManager.OnBackToLobbyClick` 只发 ReturnToLobbyAnnounce（别人只收聊天提示）并发起者本地回厅，不会强制把所有人拉回；网页版为了不让 LAN 端卡死在终局，等价实现为全体回大厅。
4. **竞猜猜中后砍计时到 10 秒是直播观众分支规则**：原版 `SyncRoundManager.ReduceGuessTimerInState` 只在 `StreamingBridge.AnyConnected` 时调用；网页旧版每次有人猜中（未全员）就 `cutGuessTimer()`。现在删除该调用，普通 LAN 竞猜不再因猜中缩短倒计时。
5. **接龙投票通过门槛与超时**：原版 `ChainModeVoteMatches.EvaluateVotesAndTryShowCurateDrawing` 通过线为 `yes >= ceil(人数 × 0.64)`，不是简单多数；`ChainRoundCutoffController` 的 PresentAndVote 为 16 秒，超时把缺票玩家自动按「同意」补票。网页旧版只用 `yes > no` 且不投票会永久卡。现在补 16 秒定时器、超时自动补同意票、通过门槛 64%，清理/换链后自动重排下一次计时。
6. **漫画评选超时**：原版 `ComicRoundManager.GoFromPresentationToCuratorPick` 给评选阶段 `10 + 格数` 秒，`ComicRoundCutoffController` 的 Picking 9 秒兜底并有 `PickRandomValidCuratorForActiveComic`。网页旧版只等作者点击，作者离线或不动就无限停。现在评选显示倒计时（10+格数秒），房主到点随机选有效画格（仍遵守「多人画过时不能选自己」），并广播 `comicCurated` 推进；同时修了新一轮展示 `comicShownCi` 未重置的问题。

**本轮明确仍未补齐（已确认，留给下一批）**：房主全桌暂停/继续；接龙完整逐段回放、链首选画 +1、投票超时后接续；接龙 `provideOwnWords` 的邻座提案/接受拒绝（网页仍本人直接输入）；断线等待重连期间的全桌暂停和永久离开按阶段转移画手；竞猜结算后 5 秒自动推进；`DrawingToolHub` 的形状/吸管/多线擦除/整线删除及漫画气泡；`comicShowAll`（设置可见但无行为）；`anonVote`；`fastShow` 只接了漫画没接接龙/机器眼；非基础皮肤装备；设置里的键位录制；本地词库编辑器；画廊筛选/翻页/取消点赞；自动保存图片设置；大厅非房主查看资料/举报；终局聊天与称赞；大逃杀、重力、TTS、全 Skin Spine、本地化仍是结构性近似。

**验证**：新增 2 端/3 端/4 端脚本——`parity-extra-controls-test.js` 12 条（跨端撤销/重做、Ctrl+Z/Y、redo 清空、25 张画册翻页）；`parity-rematch-lobby-test.js` 6 条（客机不能私自再来、房主 again 全员重开、终局回大厅联网）；`parity-comic-timeout-test.js` 7 条（完全不点评选，3 本漫画靠超时随机选格进 convention）；`parity-chain-vote-timeout-test.js` 10 条（16.05s 首个投票自动推进，之后全部缺票自动同意直到终局）。加上原 16 组 140 条，整套 20 组 **175 PASS / 0 FAIL**。缓存版本升到 `20261310`。

## 20261311 房主全桌暂停 / 接龙整链回放与链首选画

- **房主全桌暂停/继续**：原版 `GamePause` 的 PauseButton/PlayButton 只给房主，`PauseForEveryone/ResumeForEveryone` 经 `MatchSyncController.SetPause` 广播，客户端 `GamePause.SetPauseLocally` 置零 `Time.timeScale`，所有模式计时冻结。现在 HUD 有房主专用 `pauseBtn`；点击广播 `pause` 并本地 `applyPaused`。暂停时双端显示「游戏已暂停」全屏遮罩，输入框失焦、画布输入和快捷键被拦截；非房主只显示等待文案，不显示「继续游戏」。主回合 deadline、选词、漫画展览会、漫画评选、接龙投票、接龙选画 deadline 都按暂停时长平移；`comicCurateTimer`、`chainVoteTimer`、`chainCurateTimer` 暂停时清除、继续时按剩余时间重建；机器人、隐形淡出、机器眼评估 fallback 暂停时延后。房主迁移/开局/回大厅/退出会清掉暂停状态。
- **接龙整链回放**：原版 `ChainPresentationModule` 回放整链内容后投票；网页旧版只显示最后猜词。现在接龙投票/选画界面都会生成 `chain-replay` 时间线：起始词 + 链上每一格画（缩略图）与猜词，带依次入场动画。说明：这是整链内容展示式回放，未复制原版按 TTS/时间逐页推进的节奏与配音。
- **链首选画 +1**：原版 `ChainModeVoteMatches.HandleMatchVoteResultAndTryStartCurate` / `CurateOrPresentationDone` 判断链首可挑选其他画手的格（若只有一个画手则允许自己的），被选中画者 +1；Picking 10 秒，超时随机兜底。现在投票完毕（无论通过与否）只要存在合法画格就进入 `chain-curate`：只有链首能点有效画卡，其他玩家看到禁用卡/等待；房主收到 `chainCuratePick` 后 `chainHostCurate` 校验候选、给画者 +1、广播 `chainCurateDone`/`scores` 并推进到下一链；10 秒超时由房主随机选一格。保留了上一轮的 64% 门槛和 16 秒缺票自动同意。
- **验证**：`parity-pause-test.js` 9 条（双端遮罩、仅房主可继续、暂停 3 秒期间时钟/阶段不推进、继续后 deadline 平移并正常到时）；`parity-chain-curate-test.js` 13 条（整链 5 张卡片、16 秒无投票后进入选画、只有链首有可点击卡、点击后画者 +1 并推进，之后四链自动选画到终局）。整套回归 **21 组 187 PASS / 0 FAIL**。缓存版本升到 `20261311`。
