<p align="center">
  <img src="./.github/banner-en.png" alt="telstar" width="100%">
</p>

<p align="center">
  <b>Up, and back.</b><br>
  <i>A Google Colab GPU for every Claude Code project.</i><br>
  <sub>Version 1.2.0 · <a href="https://eyver.top/telstar/">Website</a></sub>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#limits">Limits</a> ·
  <a href="#brand">Brand</a>
</p>

<p align="center"><sub>English · <a href="README-ES.md">Español</a> · <a href="README-ZH.md">中文</a></sub></p>

<p align="center">
  <img src="./docs/imagenes/portada-en.webp" alt="The Telstar satellite with half of its windows lit, next to a render of 300 frames that took 9.7 seconds on the GPU machine" width="900">
</p>

## Install

```sh
npx -y github:eyverop/telstar install
```

That line installs the official Colab CLI (and `uv`, if it is missing), adds the skill to Claude Code for all your projects and opens Google's sign-in. Sign in with the account that has your Colab plan. Then open Claude Code anywhere and ask for a render, a Blender scene or a Python script with CUDA.

On a slow npm, or without Git, this one does the same and fetches the package in about 4 seconds instead of 16 to 25. It is tied to one version:

```sh
npx -y https://codeload.github.com/eyverop/telstar/tar.gz/v1.2.0 install
```

You need [Claude Code](https://claude.com/claude-code), Node 22 or newer, Git, and a Google account that can use [Colab](https://colab.research.google.com/). Run the same line again to update.

If you keep several Claude Code profiles, set `CLAUDE_CONFIG_DIR` and run it once for each.

## What it does

Claude Code sends the heavy work to a GPU machine on Google Colab and puts the finished file in your project. Your computer stays free meanwhile. Claude decides when it is worth it, and you can also use the commands yourself:

| Command | What it does |
|---|---|
| `telstar render page.html out.mp4` | Draws an HTML video on the GPU: any size, 60 fps, 4K, transparent background, with sound |
| `telstar run "command" --dir folder --get result` | Runs anything else there: Blender, ffmpeg, PyTorch, transcription, a model |
| `telstar status` | Machines that are on, and compute units left |
| `telstar stop` | Turns the machines off now |

`telstar` stands for `npx -y github:eyverop/telstar`, or `node ~/.claude/skills/telstar/telstar.mjs` once it is installed. The options are in [SKILL.md](SKILL.md).

### What it took

A 10-second video, 1080×1350 at 30 fps, measured on 25 December 2026:

| | Time |
|---|---|
| Drawing the 300 frames on an L4 | 9.7 s |
| From the order to the file on disk, machine already on | 27 s |
| The same, turning the machine on first | 2 min 5 s |
| Drawing the frames on a T4 with 8 cores | 13 s |
| Drawing the frames on a standard T4, 2 cores | 44 to 54 s |

Times depend on the video, your connection and the machine Google has free.

### An HTML video

The page says how long it lasts and draws any second it is asked for:

```html
<script>
  window.duration = 4;
  window.render = (t) => { /* draw second t */ };
</script>
```

There is a complete one in [examples/hello.html](examples/hello.html).

## How it works

1. **It goes up.** Telstar opens the page once to see which files it uses, and packs only those. At the same time it asks Colab for a machine: the one that is already on, else the best one free.
2. **It works there.** Eight browsers share the frames and ffmpeg joins them. For `run`, your command runs in bash inside a copy of the folder. Blender installs itself if the command names it.
3. **It comes back.** The file is downloaded, checked with SHA-256 and moved to its place in one step, so a cut connection never leaves half a file. If it drops while the job runs, Telstar picks the same job up again without repeating it.

Everything on your side shares one Python process, because starting Python again for every step was slower than the render itself.

A machine turns itself off after 4 idle minutes, even if you close your computer. If a finished file is still waiting to be downloaded, it waits 20.

## Limits

- **Plan and units.** GPUs such as the L4 need a paid Colab plan or compute units, and units are spent while a machine is on. Google AI Plus includes 50 units a month and AI Pro 200, according to [Google](https://one.google.com/about/google-ai-plans/) on 25 December 2026. A T4 with 8 cores cost 2.17 units an hour and a standard one 1.32 on the day it was measured.
- **Availability.** Telstar asks for a G4, an A100, an L4 and a T4, in that order, and takes the first one free. If there is none it says so and Claude does the job on your computer. The first two spend several times more units per hour; `--gpu L4` or `--gpu T4` picks a cheaper one. `--gpu best` also trades a lesser machine that is on and idle; if nothing better is free you get a T4 back about two minutes later, and it may be the 2-core one. Many accounts get one machine at a time.
- **Privacy.** What the job needs is uploaded to a Google machine. `.git`, `node_modules` and `.env*` stay out, but other files with keys or client data do not: keep them out of the folder.
- **Small jobs.** Anything that takes under half a minute on your computer is faster there.
- **Cancelling.** If you stop a command, the job goes on in the cloud until it ends or you run `telstar stop`.
- **Tested on** Windows 11. macOS and Linux have their own code paths, but nobody has run them yet.
- [Colab's terms](https://research.google.com/colaboratory/faq.html) forbid mining, sharing accounts and serving files.

## Files

| File | What it does |
|---|---|
| `telstar.mjs` | The commands, the installer and the packing |
| `local.py` | Drives the Colab CLI from a single process |
| `remote.py` | Runs on the machine: installs what is missing, runs the job, turns it off |
| `engine/` | HTML to MP4 with Chrome and ffmpeg |
| `SKILL.md` | Tells Claude Code when and how to use it |
| `docs/` | The website and the film |
| `marca/` | Logo, tokens, brand guidelines and the source of the film |

`npm test` runs the checks. They need no Google account.

To uninstall: delete `~/.claude/skills/telstar` and run `uv tool uninstall google-colab-cli`.

## Brand

Telstar 1 relayed the first live television across the Atlantic [in July 1962](https://www.nasa.gov/history/telstar-opened-era-of-global-satellite-television): the picture went up from one continent and came down on the other. It was a ball covered in solar cells, with a ring of small antennas around its waist. The logo is that ring. In the film and on the website its windows light up one by one, the way a job advances.

<p align="center">
  <img src="./docs/imagenes/marca.webp" alt="Cover and colour page of the Telstar brand guidelines" width="900">
</p>

- **Cells** `#1C2BB8` · **Aluminium** `#E3E6E6` · **Ink** `#1B1C1F` · **Night** `#0B0F2B` · **Signal** `#FFB000`, only for what is moving.
- Saira for the brand and headlines, IBM Plex Sans for text and IBM Plex Mono for code (all OFL).
- [Logo files](marca/logo), [tokens](marca/tokens) and [brand guidelines, PDF](marca/manual/telstar-guidelines.pdf).

<p align="center">
  <a href="./docs/telstar-en.mp4"><img src="./docs/telstar-en.webp" alt="Watch the film" width="900"></a>
  <br><a href="./docs/telstar-en.mp4">▶ Watch the film</a> <sub>(20 s, rendered with Telstar; the music is original)</sub>
</p>

## Licence and credits

[MIT](LICENSE). It uses the official [Google Colab CLI](https://github.com/googlecolab/google-colab-cli) (Apache-2.0) and [uv](https://github.com/astral-sh/uv) (MIT or Apache-2.0), which are installed from their own sources. Fonts: [Saira](marca/fonts/OFL-saira.txt) and [IBM Plex](marca/fonts/OFL-ibm-plex.txt), SIL OFL.

An independent project, not affiliated with Google, Anthropic or the makers of the satellite. Made by [eyverop](https://github.com/eyverop).
