---
name: telstar
description: Runs heavy work on a Google Colab GPU from any project and brings the file back, so this computer stays free - HTML videos to MP4, Blender, ffmpeg, Python with CUDA, transcription, image or language models, batches. Use it without being asked whenever a job would take minutes of processor here or needs an NVIDIA card - "render the video", "renderiza", "exporta en 4K", "va lento", "usa la GPU", "en la nube", "Colab", Blender, Whisper, PyTorch, upscaling, long encodes. Needs a Google account with Colab; it says so if there is no session.
---

# Telstar

Sends a job to a GPU on Google Colab with the official CLI, and downloads the result. `T` is `node "<this folder>/telstar.mjs"`.

```
T render page.html out.mp4 --size 1080x1920            # an HTML page that draws every second
T run "command" --dir folder --get result.ext --to out  # anything else
T status        # machines on, compute units left
T stop          # turn them off now
```

## When

- **Yes:** the final render of a video, several videos, 60 fps or 4K, Blender, long ffmpeg encodes, anything that asks for CUDA, or this computer is already busy.
- **No:** one frame or a quick preview, a job of under half a minute here, or work that needs data that must not leave this computer.
- Several jobs in a row: send them one after another. The machine stays on for 4 minutes, and the second job skips the start-up.
- Run it in the background and carry on: the first job takes about two minutes, the next ones about half a minute plus the work itself.

## `render`

The page sets `window.duration` (seconds) and `window.render = (t) => …`, which draws second `t` with no CSS animations or timers, and may expose a `ready` promise. `DUR`, `TOTAL`, `renderAt` and `listo` also work. See [examples/hello.html](examples/hello.html).

`--fps 30` · `--crf 20` · `--scale 2` (4K from a 1080p page) · `--alpha` (ProRes 4444 `.mov`) · `--audio a.mp3` · `--lang es` and `--variant b` (reach the page in its URL) · `--cuts 3,8.5` (keyframes) · `--fast` · `--shots` (see below) · `--with a,b` (files the page asks for later, which are not found on their own).

When a single canvas fills the page, it hands over each frame itself instead of going through a screenshot. Telstar checks first that both give the same picture, and any other page uses screenshots as before. `--shots` forces them.

## `run`

- The command runs in bash, inside a copy of `--dir`. `.git`, `node_modules` and `.env*` are never uploaded. Without `--dir`, nothing is.
- `--get` is one file, relative to that folder. Several results: `zip` them in the command.
- Python, PyTorch, CUDA, ffmpeg and Node are there. Anything else: `pip install -q x && …` or `apt-get install -y x && …` inside the command.
- **Blender** installs itself when the command names it: `blender -b scene.blend -a -- --cycles-device OPTIX`. Without that ending it draws on the processor, three times slower.
- A pipe or a `;` can hide a failure. The command already runs with `set -eo pipefail`; leave the important step last.

## GPU

Telstar always asks for the best card first (G4, A100, L4, T4) and takes the first one free, without waiting. The one Google had none of is skipped for half an hour. The result is the same on all of them; only the time changes.

- **Short jobs:** leave `--gpu` out. A machine that is already on is reused, because starting another one takes longer than the job.
- **Models, CUDA and 3D scenes of more than about two minutes, or that do not fit in 16 GB:** `--gpu best`. It also trades a lesser machine that is on for a better one, if no other session on this computer is using it.
- The G4 and the A100 cost several times more units per hour than an L4. To spend less: `--gpu L4` or `--gpu T4`.
- Many accounts get one machine at a time, so jobs line up on it. `--gpu A100` fails while another one is on: `T stop` first, if no other session is using it.

A new 3D scene goes to [Bob](https://github.com/bndrwe/bob) first. Blender is for what Bob does not do.

## Rules

- What you upload goes to a Google machine. Never send keys, `.env` files or client data; if the folder has any, copy only what the job needs to another one.
- Compute units run while a machine is on. It turns itself off after 4 idle minutes, or 20 if a result is still waiting to be downloaded, even if this computer is closed. If you cancel a command, the job goes on there: `T stop`, unless another session is using it.
- "Not signed in": ask the user to run `npx -y github:eyverop/telstar login` in their own terminal. Never ask for the code in the chat.
- No units left or no machine free: say it, and do the job here if it can be done.
- Colab's terms forbid mining, sharing accounts and serving files. This is for jobs that finish.
