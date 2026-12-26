// node render.mjs page.html out.mp4 [--size 1920x1080] [--fps 30] [--crf 20] [--scale 2] [--alpha] [--audio a.mp3] [--lang en] [--variant b] [--cuts 3,8.5] [--fast] [--browsers 8] [--shots]
// The page gives its length in seconds (duration, DUR or TOTAL), draws the second t in render(t) or renderAt(t), and may expose a `ready` promise.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open, ffmpeg } from './chrome.mjs';

const [html, out] = process.argv.slice(2);
const flag = (n) => process.argv.includes('--' + n);
const opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const [width, height] = opt('size', '1920x1080').split('x').map(Number);
const fps = Number(opt('fps', 30)), scale = Number(opt('scale', 1)), browsers = Number(opt('browsers', 1));
const alpha = flag('alpha'), audio = opt('audio'), cuts = opt('cuts');
if (!(width > 0 && height > 0 && fps > 0 && scale > 0)) throw new Error('--size 1920x1080 --fps 30 --scale 1');
if (cuts !== undefined && !/^\d+(?:\.\d+)?(?:,\d+(?:\.\d+)?)*$/.test(cuts)) throw new Error('--cuts 3,8.5,14');

// The JPEG frames are full range and BT.601; without converting and tagging, each player shows a different colour.
// zscale uses every core; with `scale` this step cost more than drawing the video.
const COLOR = ['-vf', 'setparams=range=pc:colorspace=smpte170m:color_primaries=bt709:color_trc=bt709,zscale=rangein=full:matrixin=170m:primariesin=709:transferin=709:range=limited:matrix=709:primaries=709:transfer=709:filter=bicubic,format=yuv420p',
  '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];

// When one canvas is all there is to see, it hands over its own JPEG, which costs far less than a screenshot of the page
const jpeg = (draw, t) => `(async () => {
  await window.${draw}(${t});
  const b = await new Promise((k) => document.querySelector('canvas').toBlob(k, 'image/jpeg', .94));
  return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(b); });
})()`;
const onlyCanvas = async (b, length, draw) => {
  const W = width * scale, H = height * scale;
  try {
    if (!await b.evaluate(`(() => {
      const c = document.querySelector('canvas'), r = c?.getBoundingClientRect(), s = c && getComputedStyle(c);
      const others = [...document.body.querySelectorAll('*')].filter((e) => e !== c && !e.matches('script,style,link,meta,title,template') && e.getClientRects().length);
      return !!c && !others.length && c.width === ${W} && c.height === ${H} && !r.x && !r.y && r.width === ${width} && r.height === ${height}
        && s.filter === 'none' && s.opacity === '1' && s.transform === 'none';
    })()`)) return false;
    // The proof: at four moments, both ways give the same picture
    for (const k of [0, .3, .6, .95]) {
      const own = await b.evaluate(jpeg(draw, k * length));
      const shot = (await b.shot('jpeg', 94)).toString('base64');
      if (!await b.evaluate(`(async () => {
        const pixels = async (data) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + data; await i.decode(); const g = new OffscreenCanvas(${W}, ${H}).getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, ${W}, ${H}).data; };
        const a = await pixels('${shot}'), c = await pixels('${own}'); let far = 0;
        for (let j = 0; j < a.length; j++) if (Math.abs(a[j] - c[j]) > 8) far++;
        return far <= a.length / 1000;
      })()`)) return false;
    }
    return true;
  } catch { return false; } // for example, a canvas with an image the browser does not let us read
};

const pages = [];
let ff;
try {
  const url = `${pathToFileURL(resolve(html))}?lang=${opt('lang', 'en')}&variant=${encodeURIComponent(opt('variant', 'a'))}&variante=${encodeURIComponent(opt('variant', 'a'))}&t=0&scale=${scale}`;
  const prepare = async () => {
    const b = await open({ width, height, scale });
    pages.push(b);
    await b.go(url);
    if (alpha) await b.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await b.evaluate('window.ready ?? window.listo');
    return b;
  };
  const first = await prepare();
  const { length, draw } = await first.evaluate(`({
    length: Number(window.duration ?? window.DUR ?? window.TOTAL),
    draw: ['render', 'renderAt'].find((n) => typeof window[n] === 'function'),
  })`);
  if (!(length > 0) || !draw) throw new Error('The page must set window.duration (seconds) and window.render = (t) => { … }');
  const n = Math.round(length * fps);
  const canvas = !alpha && !flag('shots') && await onlyCanvas(first, length, draw);
  ff = spawn(ffmpeg(), ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', alpha ? 'png' : 'mjpeg', '-framerate', String(fps), '-i', '-',
    ...(audio ? ['-i', audio, '-c:a', 'aac', '-b:a', '160k', '-shortest'] : []),
    ...(alpha ? ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le']
      : ['-c:v', 'libx264', '-preset', flag('fast') ? 'veryfast' : 'slow', ...(cuts ? ['-force_key_frames', cuts] : []), '-crf', opt('crf', '20'), ...COLOR, '-movflags', '+faststart']),
    out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const ended = once(ff, 'close');
  // Each browser draws one of every `browsers` frames; they are written in order, with few of them waiting in memory
  const group = await Promise.all([first, ...Array.from({ length: Math.min(browsers, n) - 1 }, prepare)]);
  const turn = group.map(() => Promise.resolve());
  const ask = (i) => {
    const k = i % group.length;
    const p = turn[k].then(async () => { if (canvas) return Buffer.from(await group[k].evaluate(jpeg(draw, i / fps)), 'base64'); await group[k].evaluate(`window.${draw}(${i / fps})`); return group[k].shot(...(alpha ? ['png'] : ['jpeg', 94])); });
    p.catch(() => {}); // thrown below, when its frame is due
    return turn[k] = p;
  };
  const queue = [];
  for (let i = 0, j = 0; i < n; i++) {
    while (j < n && j < i + group.length * 2) queue.push(ask(j++));
    if (!ff.stdin.write(await queue.shift())) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  if ((await ended)[0]) throw new Error('ffmpeg failed');
  const errors = [...new Set(pages.flatMap((p) => p.errors))];
  if (errors.length) throw new Error('Errors in the page (a missing file? add it with --with):\n' + errors.join('\n'));
  console.log(`${n} frames, ${length} s of video, from ${canvas ? 'the canvas' : 'screenshots'}`);
} finally {
  ff?.kill();
  await Promise.all(pages.map((p) => p.close()));
}
