// Reproductor propio de los videos de presentación: monta cada <video data-sonido>. El archivo es idéntico en todas las webs.
// Los colores salen de la paleta de cada una: <script src="autoplay.js" data-acento="#…" data-icono="#…" data-fondo="#…">
//   data-acento: línea de avance y «Activar sonido» · data-icono: iconos y volumen · data-fondo: cristal de los mandos.
// Original: ~/.claude/skills/diseno/reproductor. Se cambia allí y se copia.
// · Arranca al quedar a la vista, con sonido si el navegador lo deja; si no, en silencio hasta el primer clic o tecla.
// · Se pausa en cuanto la persona empieza a desplazarse y sigue cuando el video vuelve a quedar a la vista.
// · Clic en el cuadro: pausa o reproduce. No se puede adelantar: la línea solo acompaña.
// Los estilos van en una hoja construida: la CSP de alguna web no admite <style>.
(() => {
  const { acento: ACENTO = '#e5e5e5', icono: ICONO = '#ffffff', fondo: FONDO = '#16141a' } = document.currentScript.dataset
  const TEXTO = {
    es: { activar: 'Activar sonido', silenciar: 'Silenciar', volumen: 'Volumen', completa: 'Pantalla completa', salir: 'Salir de pantalla completa' },
    en: { activar: 'Turn on sound', silenciar: 'Mute', volumen: 'Volume', completa: 'Full screen', salir: 'Exit full screen' },
    zh: { activar: '开启声音', silenciar: '静音', volumen: '音量', completa: '全屏', salir: '退出全屏' },
  }
  const di = k => (TEXTO[(document.documentElement.lang || 'en').slice(0, 2)] || TEXTO.en)[k]

  const vidrio = 'color:var(--rep-icono);background:color-mix(in srgb,var(--rep-fondo) 84%,transparent);-webkit-backdrop-filter:blur(20px) saturate(1.7);backdrop-filter:blur(20px) saturate(1.7)'
  const hoja = new CSSStyleSheet()
  hoja.replaceSync(`
.rep{position:relative;width:100%;--rep:${ACENTO};--rep-icono:${ICONO};--rep-fondo:${FONDO}}
.rep>video{cursor:pointer}
.rep>video:focus-visible{outline:3px solid var(--rep);outline-offset:4px}
.rep-velo{position:absolute;inset:auto 0 0;height:72px;pointer-events:none;border-radius:inherit;border-top-left-radius:0;border-top-right-radius:0;background:linear-gradient(#0000,#0000003d);opacity:0;transition:opacity .3s}
.rep-linea{position:absolute;left:20px;right:20px;bottom:12px;height:3px;border-radius:9px;background:#ffffff59;box-shadow:0 0 0 .5px #0003;overflow:hidden;pointer-events:none}
.rep-linea i{display:block;height:100%;border-radius:9px;background:var(--rep);transform:scaleX(0);transform-origin:0 50%}
.rep-mandos{position:absolute;right:16px;bottom:26px;z-index:3;display:flex;align-items:center;padding:3px;border-radius:99px;${vidrio};box-shadow:inset 0 1px 0 #ffffff3d,inset 0 0 0 1px #ffffff1f,0 10px 30px #0000004d;transition:opacity .35s,transform .35s cubic-bezier(.23,1,.32,1)}
.rep-mandos button{display:flex;align-items:center;justify-content:center;gap:9px;width:auto;min-width:44px;height:44px;min-height:44px;margin:0;padding:0 11px;border:0;border-radius:99px;background:none;color:inherit;font-family:inherit;font-size:14px;font-weight:600;line-height:1;letter-spacing:0;white-space:nowrap;cursor:pointer;transition:background-color .2s,transform .15s}
.rep-mandos button:active{transform:scale(.94)}
.rep-mandos button:focus-visible,.rep-nivel:has(:focus-visible){outline:2px solid var(--rep-icono);outline-offset:1px}
.rep-mandos svg{display:block;flex:none;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.rep-mandos .cono{fill:currentColor}
.rep-mandos :is(.o1,.o2,.x){transition:opacity .2s}
.rep-mandos [data-nivel="0"] :is(.o1,.o2),.rep-mandos [data-nivel="1"] :is(.o2,.x),.rep-mandos [data-nivel="2"] .x{opacity:0}
.rep-nivel{position:relative;display:flex;align-items:center;gap:3px;width:0;height:44px;border-radius:12px;opacity:0;overflow:hidden;transition:width .35s cubic-bezier(.23,1,.32,1),margin .35s cubic-bezier(.23,1,.32,1),opacity .2s}
.rep-nivel i{flex:none;width:4px;border-radius:9px;background:color-mix(in srgb,var(--rep-icono) 32%,transparent);transition:background-color .12s}
.rep-nivel i.ya{background:var(--rep-icono)}
.rep-nivel input{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;opacity:0;cursor:pointer}
.rep-sonido span{display:none}
.rep[data-forzado] .rep-sonido{background:var(--rep);color:var(--rep-letra);padding:0 18px 0 14px}
.rep[data-forzado] .rep-sonido span{display:inline}
.rep[data-forzado] .rep-sonido :is(.o1,.o2){opacity:1;animation:rep-onda 1.4s ease-in-out infinite}
.rep[data-forzado] .rep-sonido .o2{animation-delay:.25s}
.rep[data-forzado] .rep-sonido .x{opacity:0}
.rep-play{position:absolute;left:50%;top:50%;z-index:2;width:84px;height:84px;margin:-42px;display:grid;place-items:center;border-radius:50%;${vidrio};box-shadow:inset 0 1px 0 #ffffff3d,inset 0 0 0 1px #ffffff1f,0 14px 40px #0000004d;pointer-events:none;opacity:0;transform:scale(.8);transition:opacity .2s,transform .35s cubic-bezier(.23,1,.32,1)}
.rep-play svg{width:34px;height:34px;margin-left:4px;fill:currentColor}
.rep[data-quieto] .rep-play{opacity:1;transform:none}
.rep:is([data-quieto],[data-forzado],:hover) .rep-velo{opacity:1}
@media(hover:hover){
.rep-mandos button:hover{background:#ffffff26}
.rep[data-forzado] .rep-sonido:hover{background:color-mix(in srgb,var(--rep) 86%,#fff)}
.rep:not([data-forzado]) .rep-mandos:is(:hover,:has(:focus-visible)) .rep-nivel,.rep[data-ajusta] .rep-nivel{width:81px;margin:0 8px 0 2px;opacity:1}
.rep[data-solo-imagen]:not([data-forzado],[data-quieto],:has(.rep-mandos :focus-visible)) .rep-mandos{opacity:0;transform:translateY(6px)}
.rep[data-solo-imagen]:not([data-quieto],[data-forzado]) .rep-velo{opacity:0}
.rep[data-solo-imagen]:not([data-quieto])>video{cursor:none}}
@media(hover:none){.rep-nivel{display:none}}
@media(max-width:560px){.rep-linea{left:14px;right:14px;bottom:8px}.rep-mandos{right:10px;bottom:18px;padding:2px}.rep-play{width:64px;height:64px;margin:-32px}.rep-play svg{width:26px;height:26px}}
.rep:is(:fullscreen,.rep-completa){display:block!important;width:100%!important;height:100%!important;max-width:none!important;margin:0!important;border-radius:0!important;background:#000!important}
.rep.rep-completa{position:fixed!important;inset:0;padding:0;border:0;overflow:hidden;z-index:2147483000;height:100dvh!important}
.rep:is(:fullscreen,.rep-completa)>video{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;aspect-ratio:auto!important;object-fit:contain!important;border-radius:0!important;background:#000!important;transform:none!important}
.rep:is(:fullscreen,.rep-completa) .rep-mandos{right:max(24px,env(safe-area-inset-right));bottom:max(36px,env(safe-area-inset-bottom))}
@keyframes rep-onda{0%,100%{opacity:.25}50%{opacity:1}}
@media(prefers-reduced-transparency:reduce){.rep-mandos,.rep-play{background:var(--rep-fondo);-webkit-backdrop-filter:none;backdrop-filter:none}}
@media(prefers-reduced-motion:reduce){.rep-mandos,.rep-mandos *,.rep-play{transition:none!important;animation:none!important}}`)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja]

  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const ALTAVOZ = svg('<path class="cono" d="M3.5 9.6v4.8h3.3l4.2 3.8V5.8L6.8 9.6z"/><path class="o1" d="M14.6 9.2a4 4 0 0 1 0 5.6"/><path class="o2" d="M17.2 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="x" d="m15 9.8 4.4 4.4m0-4.4L15 14.2"/>')
  const ABRIR = svg('<path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5V9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15M15 20h3.5a1.5 1.5 0 0 0 1.5-1.5V15"/>')
  const CERRAR = svg('<path d="M4 9h3.5A1.5 1.5 0 0 0 9 7.5V4M20 9h-3.5A1.5 1.5 0 0 1 15 7.5V4M4 15h3.5A1.5 1.5 0 0 1 9 16.5V20M20 15h-3.5a1.5 1.5 0 0 0-1.5 1.5V20"/>')
  const TRIANGULO = svg('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>')
  const BARRAS = 12

  // Avance que se pinta para un avance real x: al 40 % del video ya marca el 80 %, y el resto va despacio hasta el final.
  const avance = x => {
    if (x >= .4) return Math.min(1, .8 + (x - .4) / 3)
    const s = Math.max(0, x) / .4
    return (s ** 3 - 2 * s ** 2 + s) * 1.2 + (3 * s ** 2 - 2 * s ** 3) * .8 + (s ** 3 - s ** 2) * .4 / 3
  }

  // El texto sobre el acento, negro o blanco según lo que contraste más.
  const canal = i => { const c = parseInt(ACENTO.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }
  const letra = .2126 * canal(1) + .7152 * canal(3) + .0722 * canal(5) > .179 ? '#111' : '#fff'

  const videos = new Map()
  let silencio = false // lo eligió la persona: vale para todos los videos de la página
  let volumen = 1

  function montar(v) {
    v.controls = false; v.disablePictureInPicture = true; v.playsInline = true
    v.addEventListener('contextmenu', ev => ev.preventDefault()) // su menú vuelve a mostrar los controles del navegador
    const caja = document.createElement('div')
    if (v.lang) caja.lang = v.lang // cada idioma esconde el video del otro
    caja.style.borderRadius = getComputedStyle(v).borderRadius
    v.replaceWith(caja); caja.append(v)
    v.tabIndex = 0; v.setAttribute('role', 'button')
    caja.classList.add('rep'); caja.style.setProperty('--rep-letra', letra)
    const crea = (tag, clase, html = '') => { const n = document.createElement(tag); n.className = clase; n.innerHTML = html; return n }
    const velo = crea('div', 'rep-velo'), linea = crea('div', 'rep-linea', '<i></i>'), play = crea('div', 'rep-play', TRIANGULO), mandos = crea('div', 'rep-mandos')
    linea.setAttribute('aria-hidden', 'true')
    const sonido = crea('button', 'rep-sonido', ALTAVOZ + '<span></span>'), nivel = crea('div', 'rep-nivel'), completa = crea('button', 'rep-ampliar', ABRIR)
    sonido.type = completa.type = 'button'
    const rango = document.createElement('input')
    Object.assign(rango, { type: 'range', min: 0, max: 100, value: 100 })
    for (let i = 0; i < BARRAS; i++) { const b = document.createElement('i'); b.style.height = 6 + i * 1.5 + 'px'; nivel.append(b) }
    nivel.append(rango)
    mandos.append(sonido, nivel, completa); caja.append(velo, linea, play, mandos)

    // sigue: lo paró el desplazamiento y volverá solo. parado: lo paró la persona. visto: ya llegó al final.
    const e = { v, caja, forzado: false, nuestro: false, sigue: false, parado: false, visto: false }
    videos.set(v, e)
    const relleno = linea.firstChild
    let antes = 0

    e.pintar = () => {
      const mudo = v.muted || !v.volume, llena = document.fullscreenElement === caja || caja.classList.contains('rep-completa')
      caja.toggleAttribute('data-quieto', v.paused && !e.sigue)
      caja.toggleAttribute('data-forzado', e.forzado && v.muted && !v.paused)
      sonido.dataset.nivel = mudo ? 0 : v.volume < .5 ? 1 : 2
      sonido.lastChild.textContent = di('activar')
      sonido.title = di(mudo ? 'activar' : 'silenciar'); sonido.setAttribute('aria-label', sonido.title)
      const n = mudo ? 0 : v.volume
      rango.value = Math.round(n * 100); rango.setAttribute('aria-label', di('volumen'))
      nivel.querySelectorAll('i').forEach((b, i) => b.classList.toggle('ya', i < Math.ceil(n * BARRAS)))
      if (completa.dataset.llena !== String(llena)) { completa.dataset.llena = llena; completa.innerHTML = llena ? CERRAR : ABRIR }
      completa.title = di(llena ? 'salir' : 'completa'); completa.setAttribute('aria-label', completa.title)
      v.setAttribute('aria-pressed', !v.paused)
      // Sin sonido se leen los subtítulos, si el video los trae.
      for (const s of Array.from(v.textTracks)) {
        s.mode = mudo ? 'showing' : 'hidden'
        // Fuera de los mandos: arriba en un cuadro pequeño, sobre la línea en uno grande.
        for (const c of Array.from(s.cues || [])) { c.snapToLines = false; c.line = caja.clientWidth < 560 ? 5 : 82 }
      }
    }
    const avanza = () => {
      const p = v.ended ? 1 : avance(v.duration ? v.currentTime / v.duration : 0)
      relleno.style.transition = p < antes || v.paused ? 'none' : 'transform .28s linear'
      relleno.style.transform = `scaleX(${p})`; antes = p
    }
    // Ampliar dentro de la página: el popover lo saca de cualquier ancestro con transform. Al volver, la página sigue donde estaba.
    let altura = 0
    e.ampliar = () => {
      const abre = caja.classList.toggle('rep-completa')
      if (abre) { altura = scrollY; if (caja.showPopover) { caja.popover = 'manual'; caja.showPopover() } }
      else { caja.removeAttribute('popover'); scrollTo({ top: altura, behavior: 'instant' }) }
      e.pintar()
    }
    e.pausar = () => { if (!v.paused) { e.nuestro = e.sigue = true; v.pause() } }
    e.sonar = desdeCero => {
      e.forzado = silencio = false
      if (!v.volume) v.volume = volumen = 1
      v.muted = false
      if (desdeCero) v.currentTime = 0
      v.play().catch(() => {}); e.pintar()
    }
    e.arrancar = () => {
      e.sigue = e.parado = e.forzado = false
      for (const otro of videos.values()) if (otro !== e) otro.pausar()
      v.volume = volumen; v.muted = silencio
      v.play().catch(error => {
        if (error.name !== 'NotAllowedError' || v.muted) return
        e.forzado = v.muted = true
        v.play().catch(() => {}); e.pintar()
      })
    }

    v.addEventListener('pause', () => {
      if (e.nuestro) e.nuestro = false
      else if (document.hidden) e.sigue = true
      else if (!v.ended) { e.parado = true; e.sigue = false }
      e.pintar(); avanza()
    })
    v.addEventListener('play', () => { e.parado = e.sigue = false; e.pintar() })
    v.addEventListener('ended', () => { e.visto = true; e.pintar(); avanza() })
    v.addEventListener('volumechange', () => { if (!v.muted) e.forzado = false; e.pintar() })
    v.addEventListener('timeupdate', avanza)
    v.textTracks.addEventListener('addtrack', e.pintar)
    v.addEventListener('loadeddata', e.pintar)
    v.querySelectorAll('track').forEach(n => n.addEventListener('load', e.pintar))
    const alterna = () => {
      if (v.paused) e.arrancar()
      else if (e.forzado && v.muted) e.sonar(false) // el primer clic pide el sonido que el navegador negó
      else v.pause()
    }
    // En captura y sin seguir: la página que también escuchaba el clic no lo repite.
    v.addEventListener('click', ev => { ev.stopImmediatePropagation(); alterna() }, true)
    v.addEventListener('keydown', ev => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); alterna() } })
    sonido.addEventListener('click', () => {
      if (v.muted || !v.volume) e.sonar(e.forzado)
      else { silencio = v.muted = true }
    })
    rango.addEventListener('input', () => {
      const n = rango.value / 100
      e.forzado = false; silencio = !n
      if (n) volumen = v.volume = n
      v.muted = !n; e.pintar()
    })
    rango.addEventListener('pointerdown', () => caja.setAttribute('data-ajusta', ''))
    addEventListener('pointerup', () => caja.removeAttribute('data-ajusta'))
    completa.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen()
      // iPhone solo abre a pantalla completa con los controles del sistema: allí se amplía dentro de la página.
      else if (caja.requestFullscreen && !caja.classList.contains('rep-completa')) caja.requestFullscreen().catch(e.ampliar)
      else e.ampliar()
    })
    addEventListener('keydown', ev => { if (ev.key === 'Escape' && caja.classList.contains('rep-completa')) e.ampliar() })
    caja.addEventListener('fullscreenchange', e.pintar)
    // Con el puntero quieto, los mandos se apartan de la imagen.
    let reposo
    const despierta = () => { caja.removeAttribute('data-solo-imagen'); clearTimeout(reposo); reposo = setTimeout(() => caja.toggleAttribute('data-solo-imagen', !mandos.matches(':hover')), 2400) }
    for (const ev of ['pointermove', 'pointerdown', 'keydown']) caja.addEventListener(ev, despierta)
    v.addEventListener('playing', despierta)
    caja.addEventListener('pointerleave', () => { clearTimeout(reposo); caja.setAttribute('data-solo-imagen', '') })
    e.pintar()
  }

  const lleno = () => !!document.fullscreenElement || !!document.querySelector('.rep-completa')
  // Parte del video que se ve, de 0 a 1; si es más alto que la ventana, parte de la ventana que ocupa.
  const visible = v => {
    const r = v.getBoundingClientRect(), alto = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)
    return r.height && r.left < innerWidth && r.right > 0 ? Math.max(0, alto) / Math.min(r.height, innerHeight) : 0
  }
  function reposar() {
    if (lleno() || document.hidden) return
    const lista = [...videos.values()].map(e => ({ e, n: visible(e.v) })).sort((a, b) => b.n - a.n)
    for (const { e, n } of lista) if (n < .6) e.pausar()
    if (lista.some(({ e }) => !e.v.paused)) return
    const toca = lista.find(({ e, n }) => n >= .6 && (e.sigue || (!e.parado && !e.visto)))?.e
    toca?.arrancar()
  }

  let intento = 0, reposo = scrollY, espera
  const quiere = () => { intento = Date.now() }
  addEventListener('wheel', quiere, { passive: true })
  addEventListener('touchmove', quiere, { passive: true })
  addEventListener('keydown', ev => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(ev.key) && !ev.target.matches?.('input,textarea,select')) quiere() })
  addEventListener('pointerdown', ev => { if (ev.target === document.documentElement) intento = Infinity }) // la barra de desplazamiento
  addEventListener('pointerup', () => { if (intento === Infinity) quiere() })
  // En captura: algunas páginas se desplazan dentro de un panel. Los paneles sin video no cuentan.
  addEventListener('scroll', ({ target }) => {
    const panel = target === document ? document.scrollingElement : target
    if (lleno() || ![...videos.values()].some(e => panel.contains(e.caja))) return
    const y = panel.scrollTop, manda = Date.now() - intento < 900 && Math.abs(y - reposo) > 8
    for (const e of videos.values()) if (!e.v.paused && (manda || visible(e.v) < .6)) e.pausar()
    clearTimeout(espera); espera = setTimeout(() => { reposo = y; reposar() }, 220)
  }, { passive: true, capture: true })
  addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(reposar, 220) })
  document.addEventListener('visibilitychange', () => { if (document.hidden) videos.forEach(e => e.pausar()); else reposar() })

  // Los navegadores solo dan sonido tras un clic o una tecla: el primero, donde sea, se lo da al video que corre en silencio.
  const permiso = ev => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
    for (const e of videos.values()) if (e.forzado && e.v.muted && !e.v.paused && !e.caja.contains(ev.target) && !(ev.type === 'keydown' && ev.target.contains(e.caja) && ev.target !== document.body)) e.sonar(false)
  }
  addEventListener('click', permiso, true); addEventListener('keydown', permiso, true)

  document.querySelectorAll('video[data-sonido]').forEach(montar)
  new MutationObserver(() => { videos.forEach(e => e.pintar()); setTimeout(reposar, 60) }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  reposar()
})()
