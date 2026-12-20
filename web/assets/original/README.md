# 原版素材归档（20261302）

本目录保存从已安装原版 `Draw & Guess` beta 解包得到的全量素材副本，便于继续补齐界面/玩法。它们是**归档数据**，不是当前页面默认引用的全部运行资源。

| 目录 | 来源 | 数量 | 形式 |
| --- | --- | ---: | --- |
| `../audio/original/` | `assets/audio` 的 267 个 AudioClip | 267 | Ogg Vorbis q4，约 30 MB；原 WAV 合计 363 MB |
| `sprites/` | `assets/sprites` 的 2620 个 PNG | 2620 | WebP q90，约 48 MB；原 PNG 合计 208 MB |

- 两个目录分别有 `manifest.json`，记录原文件的相对路径、字节数、文件名；音频还记录原始名称。Sprite 保留原文件名（改扩展名为 `.webp`）。
- 归档使用有损重编码降低仓库体积，不保证逐像素/逐采样与原 PNG/WAV 相同；未重编码的解包原件仍在 `D:\仓库\DrawAndGuessDecompiled\assets`。
- 当前运行页面仍使用 `../audio/` 下精选的 27 个 WAV；归档没有改变它们的映射或播放行为。后续接入可按两份 `manifest.json` 做名称映射。
- 版权归 Draw & Guess / Acureus 及原作者所有，仅供学习研究，请勿商用或再分发。
