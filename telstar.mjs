#!/usr/bin/env node
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { constants, homedir, setPriority, tmpdir } from 'node:os';
import { basename, delimiter, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HELP = `telstar install                       set everything up: Colab CLI, Claude Code skill and Google sign-in
telstar render page.html out.mp4      draw an HTML video on the GPU
        [--size 1920x1080] [--fps 30] [--crf 20] [--scale 2] [--alpha] [--audio a.mp3] [--lang en]
        [--variant b] [--cuts 3,8.5] [--fast] [--shots] [--with extra1,extra2]
telstar run "command" [--dir folder] [--get result] [--to file]
                                      run anything there: Blender, ffmpeg, Python, a model
telstar status                        machines that are on, and compute units left
telstar stop                          turn the machines off now
telstar login                         sign in to Google

--gpu best|G4|A100|L4|T4   without it: the machine that is on, else the best one free. best: also trades an idle lesser one`;

const CLI_VERSION = '0.8.1'; // local.py drives this version's commands
const GPUS = ['L4', 'T4', 'G4', 'A100'];
const WIN = process.platform === 'win32';
const TAR = WIN ? join(process.env.SystemRoot, 'System32/tar.exe') : 'tar';
const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const command = args.shift();
const say = (text) => console.error(text);
const take = (name, fallback) => {
  const i = args.indexOf('--' + name);
  if (i < 0) return fallback;
  const value = args.splice(i, 2)[1];
  if (value === undefined) throw new Error(`--${name} needs a value`);
  return value;
};

// Where `uv tool install` leaves the CLI, and the Python that can import it
function python() {
  const tools = process.env.UV_TOOL_DIR || (WIN ? join(process.env.APPDATA, 'uv/tools') : join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'uv/tools'));
  const tool = join(tools, 'google-colab-cli');
  const cfg = join(tool, 'pyvenv.cfg');
  if (!existsSync(cfg)) return null;
  if (!WIN) return { exe: join(tool, 'bin/python'), env: {} };
  // Windows children do not inherit a raised priority and the venv's python.exe is only a launcher: open the real one
  const base = readFileSync(cfg, 'utf8').match(/^home = (.+)$/m)[1].trim();
  return { exe: join(base, 'python.exe'), env: { PYTHONPATH: join(tool, 'Lib/site-packages') } };
}

// Starts local.py. `send` gives it the job once packed; `result` is its last line
function local(config) {
  const py = python();
  if (!py) throw new Error('Telstar is not set up yet. Run: npx -y github:eyverop/telstar install');
  const p = spawn(py.exe, [join(here, 'local.py'), JSON.stringify(config)], {
    stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true, env: { ...process.env, PYTHONUTF8: '1', ...py.env },
  });
  // On a busy computer Python takes over a minute to start at normal priority and 8 s at this one; it hardly uses the processor
  if (WIN) try { setPriority(p.pid, constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* only slower */ }
  let out = '';
  p.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
  p.stdin.on('error', () => {}); // it failed before reading the job: its own message says why
  const result = new Promise((ok, no) => {
    p.on('error', no);
    p.on('close', (code) => {
      if (!code) return ok(out);
      let error = out;
      try { error = JSON.parse(out.trim().split('\n').at(-1)).error; } catch { /* not ours: show it as it came */ }
      no(new Error(error === 'NOT_SIGNED_IN' ? 'Not signed in to Google Colab. In a terminal of your own, run:\n  npx -y github:eyverop/telstar login' : error || `The Colab CLI ended with code ${code}`));
    });
  });
  result.catch(() => {}); // reported where it is awaited
  return { send: (job) => p.stdin.end(JSON.stringify(job) + '\n'), cancel: () => p.stdin.end(), result };
}

// The deepest folder that holds every path
export function commonRoot(paths) {
  const parts = paths.map((p) => resolve(p).split(sep));
  let n = 0;
  while (n < Math.min(...parts.map((p) => p.length)) - 1 && parts.every((p) => (WIN ? p[n].toLowerCase() === parts[0][n].toLowerCase() : p[n] === parts[0][n]))) n++;
  if (!n) throw new Error('The files are on different drives: put them on one.');
  return parts[0].slice(0, n).join(sep) + sep;
}

export const quote = (x) => `'${String(x).replaceAll("'", `'\\''`)}'`;

// `loose` files go to the top of the package by name, wherever they are: they may live on another drive
function pack(file, root, paths, loose = []) {
  const list = file + '.txt';
  const chdir = process.platform === 'linux' ? '-C ' : '-C\n'; // inside the list, GNU tar wants it on one line and bsdtar on two
  writeFileSync(list, [...paths.map((p) => relative(root, p).replaceAll('\\', '/') || '.'),
    ...loose.map((f) => `${chdir}${dirname(f)}\n${basename(f)}`)].join('\n'));
  execFileSync(TAR, ['-czf', file, '--exclude', '.git', '--exclude', 'node_modules', '--exclude', '.env*', '-C', root, '-T', list]);
  say(`Package: ${(statSync(file).size / 1e6).toFixed(1)} MB`);
}

async function work({ gpu, tools, prepare }) {
  if (gpu && gpu !== 'BEST' && !GPUS.includes(gpu)) throw new Error('--gpu best|' + GPUS.join('|'));
  const id = randomBytes(6).toString('hex');
  const tmp = mkdtempSync(join(tmpdir(), 'telstar-'));
  try {
    const remote = readFileSync(join(here, 'remote.py'), 'utf8');
    const boot = join(tmp, 'boot.py');
    writeFileSync(boot, `${remote}\n_boot(${JSON.stringify(tools)})\n`);
    // The machine is requested now, while the files are still being packed
    const cli = local({ gpu: !gpu || gpu === 'BEST' ? 'G4' : gpu, auto: !gpu || gpu === 'BEST', swap: gpu === 'BEST', boot });
    let job;
    try {
      job = await prepare(join(tmp, id + '.tgz'));
    } catch (e) {
      say(e.message);
      cli.cancel();
      await cli.result.catch(() => {}); // leaving in the middle of the request could leave a machine on
      throw new Error('Nothing was sent.');
    }
    const spec = Buffer.from(JSON.stringify({ id, tools, command: job.command, get: job.get ?? null, package: !!job.package })).toString('base64');
    const script = join(tmp, 'job.py');
    writeFileSync(script, `${remote}\n_job(json.loads(base64.b64decode("${spec}")))\n`);
    const result = job.get ? join(tmp, 'result') : null;
    cli.send({ id, script, package: job.package ?? null, result });
    const done = JSON.parse((await cli.result).trim().split('\n').at(-1));
    if (result) {
      if (createHash('sha256').update(readFileSync(result)).digest('hex') !== done.sha256) throw new Error('The file arrived damaged: run the command again');
      mkdirSync(dirname(job.to), { recursive: true });
      copyFileSync(result, job.to + '.part');
      renameSync(job.to + '.part', job.to);
    }
    const [machine, upload, run, download] = done.seconds;
    console.log(`ok ${job.to ?? ''}  ${done.machine} · machine ${machine} s · upload ${upload} s · job ${run} s · download ${download} s`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// What the page really asks Chrome for, also after drawing five moments of it. Anything it requests later goes in --with
export async function dependencies(html, query) {
  const { open } = await import('./engine/chrome.mjs');
  const b = await open();
  try {
    await b.go(pathToFileURL(html) + query);
    const listed = await b.evaluate(`(async () => {
      await (window.ready ?? window.listo);
      const draw = window.render ?? window.renderAt, length = Number(window.duration ?? window.DUR ?? window.TOTAL);
      if (typeof draw === 'function' && length > 0) for (const k of [0, .25, .5, .75, .99]) { await draw(k * length); await new Promise((ok) => setTimeout(ok, 60)); await document.fonts.ready; }
      return [...document.querySelectorAll('[src],link[href],image')].map((e) => e.src || e.href?.baseVal || e.href);
    })()`);
    return [...new Set([...b.requests, ...listed])].filter((u) => typeof u === 'string' && u.startsWith('file:'))
      .map((u) => fileURLToPath(u.split(/[?#]/)[0])).filter((f) => existsSync(f));
  } finally { await b.close(); }
}

async function render() {
  const gpu = take('gpu')?.toUpperCase();
  const extra = (take('with') ?? '').split(',').filter(Boolean).map((p) => resolve(p));
  const sound = take('audio');
  const audio = sound && resolve(sound);
  if (audio && !existsSync(audio)) throw new Error(`There is no ${audio}`);
  const [html, out, ...options] = args;
  if (!html || !out || html.startsWith('--')) throw new Error(HELP);
  const page = resolve(html);
  if (!existsSync(page)) throw new Error(`There is no ${page}`);
  await work({
    gpu, tools: ['chrome'],
    async prepare(file) {
      const value = (n, d) => { const i = options.indexOf('--' + n); return i < 0 ? d : options[i + 1]; };
      const found = await dependencies(page, `?lang=${value('lang', 'en')}&variant=${encodeURIComponent(value('variant', 'a'))}&t=0`);
      const paths = [...new Set([page, ...found, ...extra])];
      const root = commonRoot(paths);
      const track = audio && join(dirname(file), 'telstar-audio' + extname(audio));
      if (track) copyFileSync(audio, track);
      pack(file, root, paths, track ? [track] : []);
      const rel = (p) => relative(root, p).replaceAll('\\', '/');
      // The engine travels inside the command: it may live on another drive than the page
      const engine = ['render.mjs', 'chrome.mjs'].map((f) => `echo ${readFileSync(join(here, 'engine', f)).toString('base64')} | base64 -d > "$E/${f}"`).join('\n');
      const get = 'telstar-result' + out.slice(out.lastIndexOf('.'));
      return {
        package: file, get, to: resolve(out),
        command: `set -e\nE=$(mktemp -d)\n${engine}\nnode "$E/render.mjs" ${[rel(page), get, ...options, ...(audio ? ['--audio', basename(track)] : [])].map(quote).join(' ')} --browsers $(( $(nproc) < 8 ? $(nproc) + 1 : 8 ))`,
      };
    },
  });
}

async function run() {
  const gpu = take('gpu')?.toUpperCase();
  const dir = take('dir'), get = take('get'), to = take('to');
  const [order, ...rest] = args;
  if (!order || rest.length) throw new Error(HELP);
  if (dir && !existsSync(dir)) throw new Error(`There is no ${dir}`);
  await work({
    gpu, tools: /\bblender\b/.test(order) ? ['blender'] : [],
    prepare: async (file) => {
      if (dir) pack(file, resolve(dir) + sep, [resolve(dir)]);
      return { command: `set -eo pipefail\n${order}`, package: dir && file, get, to: get && resolve(to ?? get.split('/').at(-1)) };
    },
  });
}

const which = (name) => (process.env.PATH ?? '').split(delimiter).concat(join(homedir(), '.local/bin'), join(homedir(), '.cargo/bin'))
  .map((d) => join(d, WIN ? name + '.exe' : name)).find((f) => existsSync(f));

function login() {
  const py = python();
  if (!py) throw new Error('First: npx -y github:eyverop/telstar install');
  say('\nSign in with the Google account that has your Colab plan. Open the link, accept, and paste the code here.\n');
  return !spawnSync(py.exe, ['-c', 'from colab_cli.cli import main; main()', 'whoami'], { stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1', ...py.env } }).status;
}

async function install() {
  // 1. The official Colab CLI, in its own environment
  if (python()) say('Colab CLI: already installed');
  else {
    if (!which('uv')) {
      say('Installing uv…');
      if (WIN) execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-c', 'irm https://astral.sh/uv/install.ps1 | iex'], { stdio: ['ignore', 'ignore', 'inherit'] });
      else execFileSync('sh', ['-c', 'curl -LsSf https://astral.sh/uv/install.sh | sh'], { stdio: ['ignore', 'ignore', 'inherit'] });
    }
    say('Installing the Colab CLI…');
    execFileSync(which('uv') ?? 'uv', ['tool', 'install', '--quiet', `google-colab-cli==${CLI_VERSION}`], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
  // 2. The skill, for every project
  const skill = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'skills', 'telstar');
  mkdirSync(skill, { recursive: true });
  if (realpathSync(skill) !== realpathSync(here))
    for (const f of JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).files.concat('package.json')) cpSync(join(here, f), join(skill, f), { recursive: true });
  say(`Skill: ${skill}`);
  // 3. The Google account
  let state = await status().catch((e) => e);
  if (state instanceof Error && /Not signed in/.test(state.message) && process.stdin.isTTY) {
    if (login()) state = await status().catch((e) => e);
  }
  if (state instanceof Error) throw state;
  console.log(`${state}\n\nReady. Open Claude Code in any project and ask for a render, or try:\n  node "${join(skill, 'telstar.mjs')}" render "${join(skill, 'examples', 'hello.html')}" hello.mp4`);
}

const status = async () => { const c = local({ do: 'status' }); c.cancel(); return (await c.result).trim(); };
const stop = async () => { const c = local({ do: 'stop', gpus: GPUS }); c.cancel(); return (await c.result).trim() || 'Nothing was on'; };

async function test() {
  const { deepEqual, equal, throws } = await import('node:assert');
  const r = resolve('/a');
  equal(commonRoot([join(r, 'b', 'x.html'), join(r, 'c', 'y.js')]), r + sep);
  equal(commonRoot([join(r, 'b', 'x.html')]), join(r, 'b') + sep);
  if (WIN) throws(() => commonRoot(['C:/a/x', 'E:/a/y']));
  equal(quote("a'b $c"), `'a'\\''b $c'`);
  // A font used only in the middle of the video has to travel too
  const dir = mkdtempSync(join(tmpdir(), 'telstar-test-'));
  writeFileSync(join(dir, 'late.woff2'), 'not a font');
  writeFileSync(join(dir, 'a.css'), '@font-face{font-family:Late;src:url(late.woff2)}');
  writeFileSync(join(dir, 'p.html'), '<link rel="stylesheet" href="a.css"><p></p><script>duration = 4; render = (t) => { document.querySelector("p").innerHTML = t > 1 && t < 3 ? "<b style=font-family:Late>x</b>" : ""; };</script>');
  const found = (await dependencies(join(dir, 'p.html'), '')).map((f) => basename(f)).sort();
  // Sound may come from another folder or drive
  mkdirSync(join(dir, 'far'));
  writeFileSync(join(dir, 'far', 'sound.wav'), 'x');
  pack(join(dir, 'p.tgz'), dir + sep, [join(dir, 'p.html')], [join(dir, 'far', 'sound.wav')]);
  // Only a canvas that is all there is to see may skip the screenshots
  if (!spawnSync('ffmpeg', ['-version']).error) {
    const page = (extra) => `<style>body{margin:0}canvas{display:block}p{position:absolute;top:0}</style><canvas width="320" height="240"></canvas>${extra}<script>duration = 1; const g = document.querySelector('canvas').getContext('2d'); render = (t) => { g.fillStyle = '#c33'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#fff'; g.fillRect(t * 200, 90, 60, 60); };</script>`;
    for (const [extra, how] of [['', 'from the canvas'], ['<p>text on top</p>', 'from screenshots']]) {
      writeFileSync(join(dir, 'c.html'), page(extra));
      const said = execFileSync(process.execPath, [join(here, 'engine', 'render.mjs'), join(dir, 'c.html'), join(dir, 'c.mp4'), '--size', '320x240', '--fps', '10'], { encoding: 'utf8' });
      equal(said.includes(how), true, said);
    }
  }
  const packed = execFileSync(TAR, ['-tzf', join(dir, 'p.tgz')], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  rmSync(dir, { recursive: true, force: true });
  deepEqual(found, ['a.css', 'late.woff2', 'p.html']);
  deepEqual(packed, ['p.html', 'sound.wav']);
  const py = python();
  if (!py) return console.log('ok (local.py not tested: the Colab CLI is not installed)');
  execFileSync(py.exe, ['-c', `import sys; sys.path.insert(0, sys.argv[1])
import os, tempfile, local
from local import alone, better, plan
assert plan("G4", True, set(), set()) == ["G4", "A100", "L4", "T4"]
assert better({"T4"}, set()) == ["G4", "A100", "L4"]
assert better({"L4"}, {"G4", "A100"}) == [] == better({"G4"}, set()) == better(set(), set())
assert plan("L4", True, set(), {"L4"}) == ["T4"]
assert plan("L4", True, set(), {"L4", "T4"}) == ["T4"]
assert plan("L4", True, {"T4"}, set()) == ["T4"]
assert plan("L4", True, {"T4", "L4"}, {"L4"}) == ["L4"]
assert plan("L4", True, {"A100"}, set()) == ["A100"]
assert plan("G4", True, set(), {"A100"}) == ["G4", "L4", "T4"]
assert plan("A100", False, {"T4"}, {"A100"}) == ["A100"]
with tempfile.TemporaryDirectory() as local.TMP:
    mark = os.path.join(local.TMP, "telstar-job-1")
    assert alone()
    open(mark, "w").close()
    assert not alone()  # another session is working: its machine stays on
    os.utime(mark, (0, 0))
    assert alone()
compile(open(sys.argv[1] + "/remote.py", encoding="utf8").read(), "remote.py", "exec")`, here], { stdio: 'inherit', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...py.env } });
  console.log('ok');
}

const commands = {
  install, render, run, test,
  status: async () => console.log(await status()),
  stop: async () => console.log(await stop()),
  login: async () => { if (!login()) process.exitCode = 1; },
};
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!Object.hasOwn(commands, command ?? '')) { console.log(HELP); process.exitCode = command && command !== '--help' ? 1 : 0; }
  else commands[command]().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
