<p align="center">
  <img src="./.github/banner-zh.png" alt="telstar" width="100%">
</p>

<p align="center">
  <b>送上去，带回来。</b><br>
  <i>为每个 Claude Code 项目接上 Google Colab 的 GPU。</i><br>
  <sub>版本 1.2.0 · <a href="https://eyver.top/telstar/">网站</a></sub>
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#功能">功能</a> ·
  <a href="#工作原理">工作原理</a> ·
  <a href="#限制">限制</a> ·
  <a href="#品牌">品牌</a>
</p>

<p align="center"><sub><a href="README.md">English</a> · <a href="README-ES.md">Español</a> · 中文</sub></p>

<p align="center">
  <img src="./docs/imagenes/portada-zh.webp" alt="Telstar 卫星，一半的窗口亮着，旁边是一段 300 帧的视频，在 GPU 机器上用时 9.7 秒" width="900">
</p>

## 安装

```sh
npx -y github:eyverop/telstar install
```

这一行会安装官方 Colab CLI（缺少 `uv` 时一并安装），把技能添加到 Claude Code 供所有项目使用，并打开 Google 登录。请用拥有 Colab 方案的账号登录。之后在任何项目里打开 Claude Code，直接让它渲染视频、Blender 场景或运行需要 CUDA 的 Python 脚本即可。

如果 npm 较慢或没有安装 Git，可以用下面这一行，效果相同，获取安装包约需 4 秒，而不是 16 到 25 秒。它固定在一个版本：

```sh
npx -y https://codeload.github.com/eyverop/telstar/tar.gz/v1.2.0 install
```

需要 [Claude Code](https://claude.com/claude-code)、Node 22 或更新版本、Git，以及可以使用 [Colab](https://colab.research.google.com/) 的 Google 账号。再次运行同一行即可更新。

如果有多个 Claude Code 配置，请设置 `CLAUDE_CONFIG_DIR`，并为每个配置各运行一次。

## 功能

Claude Code 把繁重的任务交给 Google Colab 上的 GPU 机器，再把成品文件放进你的项目，期间你的电脑不受占用。是否值得上云由 Claude 判断，你也可以自己使用命令：

| 命令 | 作用 |
|---|---|
| `telstar render page.html out.mp4` | 在 GPU 上绘制 HTML 视频：任意尺寸、60 fps、4K、透明背景、带声音 |
| `telstar run "命令" --dir 文件夹 --get 结果` | 在那边运行其他任务：Blender、ffmpeg、PyTorch、语音转写、模型 |
| `telstar status` | 查看开着的机器和剩余计算单元 |
| `telstar stop` | 立即关闭机器 |

`telstar` 即 `npx -y github:eyverop/telstar`，安装后也可用 `node ~/.claude/skills/telstar/telstar.mjs`。全部选项见 [SKILL.md](SKILL.md)（英文）。

### 实测用时

一段 10 秒的视频，1080×1350、30 fps，测于 2026 年 12 月 25 日：

| | 用时 |
|---|---|
| 在 L4 上绘制 300 帧 | 9.7 秒 |
| 机器已开启，从下达命令到文件落盘 | 27 秒 |
| 同上，包含启动机器 | 2 分 5 秒 |
| 在 8 核 T4 上绘制 | 13 秒 |
| 在标准 2 核 T4 上绘制 | 44 至 54 秒 |

实际用时取决于视频内容、网络，以及 Google 当时空闲的机器。

### HTML 视频

页面说明自己的时长，并能绘制任意一秒：

```html
<script>
  window.duration = 4;
  window.render = (t) => { /* 绘制第 t 秒 */ };
</script>
```

完整示例见 [examples/hello.html](examples/hello.html)。

## 工作原理

1. **上传。** Telstar 先打开一次页面，查明它用到哪些文件，只打包这些；同时向 Colab 申请机器：优先用已开启的，否则选当前空闲的最好的一台。
2. **运行。** 八个浏览器分担所有帧，由 ffmpeg 合成。使用 `run` 时，命令在文件夹副本中以 bash 运行；命令里提到 Blender 时会自动安装。
3. **返回。** 文件下载后用 SHA-256 校验，再一次性移到目标位置，断网也不会留下半个文件。如果任务运行途中断线，Telstar 会接回同一个任务，不会重复执行。

本机的所有步骤共用一个 Python 进程，因为每一步都重新启动 Python 比渲染本身还慢。

机器空闲 4 分钟后自动关闭，即使你的电脑已经关机。若还有成品未下载，则等待 20 分钟。

## 限制

- **方案与单元。** L4 等 GPU 需要付费的 Colab 方案或计算单元，机器开着就会消耗单元。据 [Google](https://one.google.com/about/google-ai-plans/) 2026 年 12 月 25 日的说明，Google AI Plus 每月含 50 单元，AI Pro 含 200 单元。测量当天，8 核 T4 每小时 2.17 单元，标准 T4 每小时 1.32 单元。
- **可用性。** Telstar 依次申请 G4、A100、L4、T4，使用第一台空闲的机器；如果都没有，它会说明情况，由 Claude 在本机完成。前两种每小时消耗的单元是其他的数倍，可用 `--gpu L4` 或 `--gpu T4` 选择更省的。`--gpu best` 还会把已开启但闲置的较差机器换成更好的；如果没有更好的空闲机器，大约两分钟后会重新得到一台 T4，可能是 2 核的。许多账号同一时间只能开一台机器。
- **隐私。** 任务所需的文件会上传到 Google 的机器。`.git`、`node_modules` 和 `.env*` 不会上传，但其他含有密钥或客户数据的文件会，请不要放在该文件夹里。
- **小任务。** 本机半分钟内能完成的任务，在本机更快。
- **取消。** 中断命令后，云端任务会继续运行，直到结束或执行 `telstar stop`。
- **测试环境**为 Windows 11。macOS 和 Linux 有各自的代码，但尚未有人运行过。
- [Colab 条款](https://research.google.com/colaboratory/faq.html)禁止挖矿、共享账号和提供文件服务。

## 文件

| 文件 | 作用 |
|---|---|
| `telstar.mjs` | 命令、安装程序和打包 |
| `local.py` | 用单个进程驱动 Colab CLI |
| `remote.py` | 在机器上运行：补装工具、执行任务、关机 |
| `engine/` | 用 Chrome 和 ffmpeg 把 HTML 转成 MP4 |
| `SKILL.md` | 告诉 Claude Code 何时以及如何使用 |
| `docs/` | 网站和影片 |
| `marca/` | 标志、设计令牌、品牌手册和影片源码 |

`npm test` 运行测试，不需要 Google 账号。

卸载：删除 `~/.claude/skills/telstar`，并运行 `uv tool uninstall google-colab-cli`。

## 品牌

[1962 年 7 月](https://www.nasa.gov/history/telstar-opened-era-of-global-satellite-television)，Telstar 1 完成了首次跨大西洋电视直播：画面从一块大陆升空，在另一块大陆落下。它是一个覆盖太阳能电池的球体，腰部环绕着一圈小天线。标志就是这一圈。在影片和网站里，这些窗口逐个亮起，就像任务在推进。

<p align="center">
  <img src="./docs/imagenes/marca.webp" alt="Telstar 品牌手册的封面和色彩页" width="900">
</p>

- **电池蓝** `#1C2BB8` · **铝灰** `#E3E6E6` · **墨色** `#1B1C1F` · **夜色** `#0B0F2B` · **信号黄** `#FFB000`，只用于正在移动的东西。
- 品牌和标题用 Saira，正文用 IBM Plex Sans，代码用 IBM Plex Mono（均为 OFL 许可）。
- [标志文件](marca/logo)、[设计令牌](marca/tokens)和[品牌手册 PDF（英文）](marca/manual/telstar-guidelines.pdf)。

<p align="center">
  <a href="./docs/telstar-en.mp4"><img src="./docs/telstar-en.webp" alt="观看影片" width="900"></a>
  <br><a href="./docs/telstar-en.mp4">▶ 观看影片</a> <sub>（20 秒，由 Telstar 渲染；音乐为原创）</sub>
</p>

## 许可与致谢

[MIT](LICENSE)。使用官方 [Google Colab CLI](https://github.com/googlecolab/google-colab-cli)（Apache-2.0）和 [uv](https://github.com/astral-sh/uv)（MIT 或 Apache-2.0），均从各自来源安装。字体：[Saira](marca/fonts/OFL-saira.txt) 和 [IBM Plex](marca/fonts/OFL-ibm-plex.txt)，SIL OFL。

独立项目，与 Google、Anthropic 及该卫星的制造方均无关联。作者 [eyverop](https://github.com/eyverop)。
