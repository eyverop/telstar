<p align="center">
  <img src="./.github/banner-es.png" alt="telstar" width="100%">
</p>

<p align="center">
  <b>Sube y vuelve.</b><br>
  <i>Una GPU de Google Colab para todos tus proyectos de Claude Code.</i><br>
  <sub>Versión 1.2.0 · <a href="https://eyver.top/telstar/">Web</a></sub>
</p>

<p align="center">
  <a href="#instalar">Instalar</a> ·
  <a href="#qué-hace">Qué hace</a> ·
  <a href="#cómo-funciona">Cómo funciona</a> ·
  <a href="#límites">Límites</a> ·
  <a href="#marca">Marca</a>
</p>

<p align="center"><sub><a href="README.md">English</a> · Español · <a href="README-ZH.md">中文</a></sub></p>

<p align="center">
  <img src="./docs/imagenes/portada-es.webp" alt="El satélite Telstar con la mitad de sus ventanas encendidas, junto a un video de 300 cuadros que tardó 9,7 segundos en la máquina con GPU" width="900">
</p>

## Instalar

```sh
npx -y github:eyverop/telstar install
```

Esa línea instala la CLI oficial de Colab (y `uv`, si falta), añade la skill a Claude Code para todos tus proyectos y abre el inicio de sesión de Google. Entra con la cuenta que tiene tu plan de Colab. Después abre Claude Code donde quieras y pide un video, una escena de Blender o un script de Python con CUDA.

Si npm va lento o no tienes Git, esta hace lo mismo y trae el paquete en unos 4 segundos en vez de 16 a 25. Queda atada a una versión:

```sh
npx -y https://codeload.github.com/eyverop/telstar/tar.gz/v1.2.0 install
```

Necesitas [Claude Code](https://claude.com/claude-code), Node 22 o más nuevo, Git y una cuenta de Google que pueda usar [Colab](https://colab.research.google.com/). Para actualizar, ejecuta la misma línea otra vez.

Si tienes varios perfiles de Claude Code, define `CLAUDE_CONFIG_DIR` y ejecútala una vez para cada uno.

## Qué hace

Claude Code manda el trabajo pesado a una máquina con GPU en Google Colab y deja el archivo terminado en tu proyecto. Mientras tanto, tu equipo queda libre. Claude decide cuándo vale la pena, y también puedes usar las órdenes tú:

| Orden | Qué hace |
|---|---|
| `telstar render pagina.html salida.mp4` | Dibuja en la GPU un video hecho en HTML: cualquier tamaño, 60 fps, 4K, fondo transparente, con sonido |
| `telstar run "orden" --dir carpeta --get resultado` | Ejecuta allá cualquier otra cosa: Blender, ffmpeg, PyTorch, transcripción, un modelo |
| `telstar status` | Máquinas encendidas y unidades de cómputo que quedan |
| `telstar stop` | Apaga las máquinas ya |

`telstar` equivale a `npx -y github:eyverop/telstar`, o a `node ~/.claude/skills/telstar/telstar.mjs` una vez instalado. Las opciones están en [SKILL.md](SKILL.md) (en inglés).

### Lo que tardó

Un video de 10 segundos, 1080×1350 a 30 fps, medido el 25 de diciembre de 2026:

| | Tiempo |
|---|---|
| Dibujar los 300 cuadros en una L4 | 9,7 s |
| De la orden al archivo en el disco, con la máquina encendida | 27 s |
| Lo mismo, encendiendo antes la máquina | 2 min 5 s |
| Dibujar los cuadros en una T4 con 8 núcleos | 13 s |
| Dibujar los cuadros en una T4 normal, 2 núcleos | de 44 a 54 s |

Los tiempos dependen del video, de tu conexión y de la máquina que Google tenga libre.

### Un video en HTML

La página dice cuánto dura y dibuja el segundo que se le pida:

```html
<script>
  window.duration = 4;
  window.render = (t) => { /* dibuja el segundo t */ };
</script>
```

Hay uno completo en [examples/hello.html](examples/hello.html).

## Cómo funciona

1. **Sube.** Telstar abre la página una vez para ver qué archivos usa y empaqueta solo esos. Al mismo tiempo le pide una máquina a Colab: la que ya esté encendida; si no, la mejor que haya libre.
2. **Trabaja allá.** Ocho navegadores se reparten los cuadros y ffmpeg los une. Con `run`, tu orden corre en bash dentro de una copia de la carpeta. Blender se instala solo si la orden lo nombra.
3. **Vuelve.** El archivo se descarga, se comprueba con SHA-256 y pasa a su sitio de una vez, así que un corte de conexión nunca deja medio archivo. Si se corta a mitad del trabajo, Telstar recoge ese mismo trabajo sin repetirlo.

En tu equipo todo comparte un solo proceso de Python, porque abrir Python en cada paso tardaba más que dibujar el video.

Cada máquina se apaga sola tras 4 minutos sin uso, aunque cierres el computador. Si queda un archivo sin descargar, espera 20.

## Límites

- **Plan y unidades.** Las GPU como la L4 piden un plan de Colab de pago o unidades de cómputo, y las unidades se gastan mientras la máquina está encendida. Google AI Plus incluye 50 unidades al mes y AI Pro 200, según [Google](https://one.google.com/about/google-ai-plans/) el 25 de diciembre de 2026. El día de la medición, una T4 con 8 núcleos costaba 2,17 unidades por hora y una normal, 1,32.
- **Disponibilidad.** Telstar pide una G4, una A100, una L4 y una T4, en ese orden, y toma la primera libre. Si no hay ninguna, lo dice y Claude hace el trabajo en tu equipo. Las dos primeras gastan varias veces más unidades por hora; con `--gpu L4` o `--gpu T4` eliges una más barata. `--gpu best` cambia además una máquina peor que esté encendida y sin uso; si no hay nada mejor libre, vuelves a tener una T4 unos dos minutos después, y puede ser la de 2 núcleos. Muchas cuentas solo permiten una máquina a la vez.
- **Privacidad.** Lo que necesita el trabajo se sube a una máquina de Google. `.git`, `node_modules` y `.env*` no viajan, pero otros archivos con claves o datos de clientes sí: déjalos fuera de la carpeta.
- **Trabajos pequeños.** Lo que tarda menos de medio minuto en tu equipo va más rápido ahí.
- **Cancelar.** Si detienes una orden, el trabajo sigue en la nube hasta terminar o hasta que ejecutes `telstar stop`.
- **Probado en** Windows 11. macOS y Linux tienen su propio código, pero nadie lo ha ejecutado todavía.
- Los [términos de Colab](https://research.google.com/colaboratory/faq.html) prohíben minar, compartir cuentas y servir archivos.

## Archivos

| Archivo | Qué hace |
|---|---|
| `telstar.mjs` | Las órdenes, el instalador y el empaquetado |
| `local.py` | Maneja la CLI de Colab desde un solo proceso |
| `remote.py` | Corre en la máquina: instala lo que falta, hace el trabajo y la apaga |
| `engine/` | De HTML a MP4 con Chrome y ffmpeg |
| `SKILL.md` | Le explica a Claude Code cuándo y cómo usarlo |
| `docs/` | La web y la película |
| `marca/` | Logo, tokens, manual y el código de la película |

`npm test` pasa las pruebas. No necesitan cuenta de Google.

Para desinstalar: borra `~/.claude/skills/telstar` y ejecuta `uv tool uninstall google-colab-cli`.

## Marca

El Telstar 1 retransmitió la primera televisión en directo a través del Atlántico [en julio de 1962](https://www.nasa.gov/history/telstar-opened-era-of-global-satellite-television): la imagen subía desde un continente y bajaba en el otro. Era una bola cubierta de celdas solares, con un anillo de antenas pequeñas en la cintura. El logo es ese anillo. En la película y en la web, sus ventanas se encienden una a una, igual que avanza un trabajo.

<p align="center">
  <img src="./docs/imagenes/marca.webp" alt="Portada y página de colores del manual de marca de Telstar" width="900">
</p>

- **Celdas** `#1C2BB8` · **Aluminio** `#E3E6E6` · **Tinta** `#1B1C1F` · **Noche** `#0B0F2B` · **Señal** `#FFB000`, solo para lo que se mueve.
- Saira para la marca y los titulares, IBM Plex Sans para el texto e IBM Plex Mono para el código (todas OFL).
- [Archivos del logo](marca/logo), [tokens](marca/tokens) y [manual de marca en PDF, en inglés](marca/manual/telstar-guidelines.pdf).

<p align="center">
  <a href="./docs/telstar-es.mp4"><img src="./docs/telstar-es.webp" alt="Ver la película" width="900"></a>
  <br><a href="./docs/telstar-es.mp4">▶ Ver la película</a> <sub>(20 s, hecha con Telstar; la música es original)</sub>
</p>

## Licencia y créditos

[MIT](LICENSE). Usa la [CLI oficial de Google Colab](https://github.com/googlecolab/google-colab-cli) (Apache-2.0) y [uv](https://github.com/astral-sh/uv) (MIT o Apache-2.0), que se instalan desde su origen. Fuentes: [Saira](marca/fonts/OFL-saira.txt) e [IBM Plex](marca/fonts/OFL-ibm-plex.txt), SIL OFL.

Proyecto independiente, sin relación con Google, Anthropic ni los creadores del satélite. Hecho por [eyverop](https://github.com/eyverop).
