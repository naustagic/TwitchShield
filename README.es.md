<div align="center">

<img src="assets/banner.svg" alt="TwitchShield" width="100%" />

<br />

[![English](https://img.shields.io/badge/Language-English-1F6FEB?style=for-the-badge)](README.md)
[![Português (Brasil)](https://img.shields.io/badge/Idioma-Portugu%C3%AAs%20(BR)-10B981?style=for-the-badge)](README.pt-BR.md)
[![Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-9146FF?style=for-the-badge)](README.es.md)

<br />

[![Versión](https://img.shields.io/badge/TwitchShield-v38.0.0--shield-9146FF?style=flat-square&logo=twitch&logoColor=white)](shield-core/twitch-shield.user.js)
[![Chrome](https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-Compatible-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#método-1-userscript-instalación-en-1-clic--recomendado)
[![Firefox](https://img.shields.io/badge/Firefox-Compatible-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)](#método-2-ublock-origin-mv2--firefox)
[![Licencia](https://img.shields.io/badge/License-MIT-333333?style=flat-square)](LICENSE)

</div>

---

## Instalación en 1 Clic y Banners de Ad Blockers

> **No combines varios bloqueadores específicos de Twitch al mismo tiempo.** Elige **un solo** método abajo.

<div align="center">

<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-tampermonkey.svg" alt="Instalar con Tampermonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-violentmonkey.svg" alt="Instalar con Violentmonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js"><img src="assets/card-ublock.svg" alt="Script uBlock Origin MV2" width="32%" /></a>

<br /><br />

[![Instalar Legado Legacy Swap](https://img.shields.io/badge/INSTALAR%20LEGADO-LEGACY--SWAP-4B5563?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js)

</div>

| Script | Motor | Ideal Para | Enlace Directo |
| :--- | :--- | :--- | :--- |
| **TwitchShield Core (Userscript)** | Pre-warm Source + emparejamiento de códec + salida sin pausa | Chrome, Edge, Brave, Firefox, Opera, Safari | [Instalar `twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js) |
| **TwitchShield Core (uBlock Origin)** | Mismo motor v38.0 para uBO MV2 | Firefox / uBlock Origin con `userResourcesLocation` | [Abrir `twitch-shield-ublock.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js) |
| **Legacy Swap** | Fallback legado en baja resolución | Alternativa si TwitchShield Core tiene problemas | [Instalar `legacy-swap.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js) |

> [!WARNING]
> **¿Usas Chrome / Edge / Brave con uBlock Origin Lite (Manifest V3)?**
> **uBlock Origin Lite NO soporta `userResourcesLocation`** ni inyección de scriptlets JS personalizados, por lo que no puede bloquear los anuncios de video (SSAI) de Twitch por sí solo.
> Usa el **Método 1 (Userscript)** abajo con **Tampermonkey** o **Violentmonkey**.

---

## Cómo Usar

### Método 1: Userscript (Instalación en 1 Clic — Recomendado)

1. **Instala un Gestor de Userscripts** *(elige uno — Greasemonkey no es compatible)*:
   - [Tampermonkey](https://www.tampermonkey.net/) — Chrome, Edge, Brave, Firefox, Safari
   - [Violentmonkey](https://violentmonkey.github.io/) — Firefox, Edge, Chrome
   - [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887) — Safari / iOS
2. **Paso Obligatorio en Chrome / Edge / Brave (Manifest V3):**
   - Abre `chrome://extensions`
   - Haz clic en **Detalles** en Tampermonkey o Violentmonkey
   - Activa **Permitir scripts de usuario** *(Allow user scripts — sin esto el script no se inyectará)*
3. **Haz clic en uno de los botones de Instalación en 1 Clic arriba** (o abre [`twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js)).
   - Tu gestor intercepta `.user.js` automáticamente y abre la pantalla de importación — haz clic en **Instalar**.
4. **Recarga Twitch** (`F5`). Abre la consola de DevTools (`F12`) y verifica que aparezca `hookWorkerFetch (TwitchShield)`.

---

### Método 2: uBlock Origin (MV2 / Firefox)

1. Abre el **Panel de Control de uBlock Origin** (opciones de la extensión).
2. En la pestaña **Mis filtros** (`My filters`), añade:
   ```text
   twitch.tv##+js(twitch-videoad)
   ```
3. En la pestaña **Configuración** (`Settings`), marca **Soy un usuario avanzado** (`I am an advanced user`) y haz clic en el **engranaje** que aparece al lado.
4. Cambia el valor de `userResourcesLocation` a:
   ```text
   https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js
   ```
   *(Si ya tienes otra URL configurada, añade un espacio antes de pegar la nueva.)*
5. Aplica los cambios y desactiva/reactiva uBlock Origin (o reinicia el navegador).

---

## Cómo Funciona TwitchShield

<div align="center">
<img src="assets/architecture.svg" alt="Flujo de Arquitectura TwitchShield" width="100%" />
<br /><br />
<img src="https://quickchart.io/chart?bkg=%230b0812&w=820&h=320&c=%7Btype%3A%27bar%27%2Cdata%3A%7Blabels%3A%5B%27Sin%20AdBlock%27%2C%27Legacy%20Strip%27%2C%27Legacy%20Swap%27%2C%27TwitchShield%20(v38.0)%27%5D%2Cdatasets%3A%5B%7Blabel%3A%27Retencion%20Calidad%20Source%20(%25)%27%2Cdata%3A%5B0%2C20%2C45%2C98%5D%2CbackgroundColor%3A%27%239146FF%27%7D%2C%7Blabel%3A%27Neutralizacion%20de%20Ads%20(%25)%27%2Cdata%3A%5B0%2C85%2C92%2C99%5D%2CbackgroundColor%3A%27%2310B981%27%7D%5D%7D%2Coptions%3A%7Bplugins%3A%7Btitle%3A%7Bdisplay%3Atrue%2Ctext%3A%27TwitchShield%20v38.0%20vs%20Metodos%20Legados%27%2Ccolor%3A%27%23FFFFFF%27%7D%2Clegend%3A%7Blabels%3A%7Bcolor%3A%27%23D5CCE6%27%7D%7D%7D%2Cscales%3A%7Bx%3A%7Bticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.06)%27%7D%7D%2Cy%3A%7Bmax%3A100%2Cticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.08)%27%7D%7D%7D%7D%7D" alt="Gráfico Comparativo TwitchShield" width="100%" />
</div>

<br />

Twitch inserta anuncios **SSAI (Server-Side Ad Insertion)** dentro de las listas HLS (`*.playlist.ttvnw.net/v1/playlist/...`) mediante etiquetas `#EXT-X-DATERANGE` (`CLASS="twitch-stitched-ad"`) y segmentos `Amazon|<id>` dentro del **Web Worker WASM de Amazon IVS**.

**TwitchShield Core (`v38.0.0-shield`)** intercepta ese Web Worker de forma limpia:
- **Pre-Warm Source y Emparejamiento de Códec:** Precalienta la lista maestra `embed` 750ms tras abrir el directo, usa ruta rápida en caché o carrera `raceForClean` entre `embed` y `popout`, manteniendo códec (`h264`/`av1`/`hevc`), resolución, FPS (`59.94` vs `60`) y bitrate.
- **Salida de Anuncio Sin Pausa (Zero-Pause):** Cuando el stream de respaldo mantiene la misma calidad y códec sin segmentos eliminados, el regreso al directo ocurre sin pausar ni recargar el reproductor.
- **Stripping HLS Adaptado al Contenedor:** Neutraliza rastreadores y verificaciones OMID, limpia `#EXT-X-TWITCH-PREFETCH:`, y entrega un paquete nulo MPEG-TS de 188 bytes para `.ts` o un MP4 vacío en memoria para fMP4 (0ms, seguro frente a CSP).
- **Recuperación por Niveles y Timeouts:** Protege las peticiones GQL y Usher con timeouts de cancelación, evita falsos positivos en pestañas ocultas o reproducción activa, y recupera bloqueos por niveles (salto de hueco en buffer -> pausa/play asíncrono -> recarga).

---

## Solución de Problemas

- **¿Siguen apareciendo anuncios?**
  - Abre DevTools (`F12` -> Consola) en un directo y busca `hookWorkerFetch (TwitchShield)`.
  - Si no aparece en Chrome/Edge/Brave, verifica que **Permitir scripts de usuario** esté activado en `chrome://extensions` -> Detalles.
  - Asegúrate de no tener otro script o extensión bloqueadora de Twitch activa al mismo tiempo.
- **Más detalles:** Consulta [issues.md](issues.md) y [full-list.md](full-list.md).

---

## Créditos

- Basado en [pixeltris/TwitchAdSolutions](https://github.com/pixeltris/TwitchAdSolutions) y [cleanlock/VideoAdBlockForTwitch](https://github.com/cleanlock/VideoAdBlockForTwitch).
- Reforzado y mantenido en **TwitchShield** por [naustagic](https://github.com/naustagic/TwitchShield).
