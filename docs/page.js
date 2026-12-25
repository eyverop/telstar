const root = document.documentElement, $ = (s) => document.querySelector(s);
const words = { en: { copy: 'Copy', copied: 'Copied', film: 'Telstar product film, 20 seconds', other: 'Ver en español' }, es: { copy: 'Copiar', copied: 'Copiado', film: 'Video de Telstar, 20 segundos', other: 'Read in English' } };
function speak() {
  const l = root.lang = root.lang === 'es' ? 'es' : 'en';
  for (const e of document.querySelectorAll('[data-en]')) e.textContent = e.dataset[l];
  $('#lang').textContent = l === 'es' ? 'EN' : 'ES'; $('#lang').setAttribute('aria-label', words[l].other); $('#said').textContent = words[l].copy;
  const v = $('video'); v.src = `telstar-${l}.mp4`; v.poster = `telstar-${l}.webp`; v.setAttribute('aria-label', words[l].film);
}
speak();
$('#lang').onclick = () => { root.lang = root.lang === 'es' ? 'en' : 'es'; try { localStorage.telstarLang = root.lang; } catch {} speak(); };
let back;
$('#copy').onclick = async () => {
  const code = $('#copy code');
  try { await navigator.clipboard.writeText(code.textContent); $('#said').textContent = words[root.lang].copied; }
  catch { getSelection().selectAllChildren(code); } // no permission: leave it selected
  clearTimeout(back); back = setTimeout(() => { $('#said').textContent = words[root.lang].copy; }, 1800);
};
// Sections live at clean paths (/telstar/how), never at #how. how.html and limits.html send a direct visit here.
const go = (id) => { const to = id && document.getElementById(id); if (to) { to.scrollIntoView(); to.focus({ preventScroll: true }); } else scrollTo(0, 0); };
for (const a of document.querySelectorAll('a[href="./"],a[href="how"],a[href="limits"]')) a.onclick = (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // new tab or window: let the browser do it
  e.preventDefault(); const to = a.href; if (to !== location.href) history.pushState(null, '', to); go(to.split('/').pop());
};
let route = location.hash.slice(1);
try { route = sessionStorage.telstarRoute || route; sessionStorage.removeItem('telstarRoute'); } catch {}
if (['how', 'limits'].includes(route)) { history.replaceState(null, '', route); go(route); }
// The satellite: windows light up one by one, the way a job advances. It rests when it is not on screen.
const canvas = $('canvas'), sat = createSatellite(canvas), still = matchMedia('(prefers-reduced-motion:reduce)');
if (sat) {
  let on = false, last = 0, t = 6;
  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, tall = w < 821, d = Math.min(devicePixelRatio || 1, tall ? 1.5 : 1.25);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    const c = t % 16, a = w / h;
    sat.draw({ cam: tall ? [a * .22, .17, Math.min(.19, a * .40)] : [a * .25, .08, Math.min(.31, a * .19)], spin: -t * .1, lit: c < 11 ? 1.06 * Math.max(0, (c - 2.4) / 7) : 1.06 * Math.max(0, 1 - (c - 11) / 2.5),
      beamUp: c < 4 ? c * .75 : 0, beamDown: c > 10.5 ? (c - 10.5) * .6 : 0, stars: t * .35, earth: .82 });
  };
  const tick = (now) => { if (!on) return; if (now - last > 30) { t += Math.min(.1, (now - last) / 1000); last = now; draw(); } requestAnimationFrame(tick); };
  const start = (yes) => { yes &&= !still.matches && !document.hidden; if (yes && !on) { on = true; last = performance.now(); requestAnimationFrame(tick); } else if (!yes) on = false; };
  let seen = true;
  draw();
  new IntersectionObserver(([e]) => start(seen = e.isIntersecting)).observe(canvas);
  document.addEventListener('visibilitychange', () => start(seen)); still.addEventListener('change', () => start(seen));
  addEventListener('resize', () => { if (!on) draw(); });
}
