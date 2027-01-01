<div align="center">

<img src="assets/banner.svg" alt="TwitchShield" width="100%" />

<br />

[![English](https://img.shields.io/badge/Language-English-9146FF?style=for-the-badge)](README.md)
[![Português (Brasil)](https://img.shields.io/badge/Idioma-Portugu%C3%AAs%20(BR)-1F6FEB?style=for-the-badge)](README.pt-BR.md)
[![Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-D97706?style=for-the-badge)](README.es.md)

<br />

[![Version](https://img.shields.io/badge/TwitchShield-v38.0.0--shield-9146FF?style=flat-square&logo=twitch&logoColor=white)](shield-core/twitch-shield.user.js)
[![Chrome](https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-Supported-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#method-1-userscript-1-click-install-recommended)
[![Firefox](https://img.shields.io/badge/Firefox-Supported-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)](#method-2-ublock-origin-mv2--firefox)
[![License](https://img.shields.io/badge/License-MIT-333333?style=flat-square)](LICENSE)

</div>

---

## 1-Click Install & Ad Blocker Banners

> Do **not** combine multiple Twitch-specific ad blockers. Choose **one** method below.

<div align="center">

<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-tampermonkey.svg" alt="Install with Tampermonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-violentmonkey.svg" alt="Install with Violentmonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js"><img src="assets/card-ublock.svg" alt="uBlock Origin MV2 Script" width="32%" /></a>

<br /><br />

[![Install Legacy Swap](https://img.shields.io/badge/INSTALL%20LEGACY-LEGACY--SWAP-4B5563?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js)

</div>

| Script | Engine | Best For | Direct Link |
| :--- | :--- | :--- | :--- |
| **TwitchShield Core (Userscript)** | Pre-warmed Source race + codec matching + zero-pause HLS stripping | Chrome, Edge, Brave, Firefox, Opera, Safari | [Install `twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js) |
| **TwitchShield Core (uBlock Origin)** | Identical v38.0 engine for uBO MV2 | Firefox / uBlock Origin with `userResourcesLocation` | [Open `twitch-shield-ublock.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js) |
| **Legacy Swap** | Legacy low-res swap fallback | Fallback if TwitchShield Core has issues on your setup | [Install `legacy-swap.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js) |

> [!WARNING]
> **Using Chrome / Edge / Brave with uBlock Origin Lite (Manifest V3)?**
> **uBlock Origin Lite does NOT support `userResourcesLocation`** or custom JavaScript scriptlet injection, so it cannot block Twitch server-side stitched video ads (SSAI) on its own.
> Use **Method 1 (Userscript)** below with **Tampermonkey** or **Violentmonkey**.

---

## How to Use

### Method 1: Userscript (1-Click Install — Recommended)

1. **Install a Userscript Manager** *(choose one — Greasemonkey is not supported)*:
   - [Tampermonkey](https://www.tampermonkey.net/) — Chrome, Edge, Brave, Firefox, Safari
   - [Violentmonkey](https://violentmonkey.github.io/) — Firefox, Edge, Chrome
   - [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887) — Safari / iOS
2. **Required Step on Chrome / Edge / Brave (Manifest V3):**
   - Open `chrome://extensions`
   - Click **Details** on Tampermonkey or Violentmonkey
   - Enable **Allow user scripts** *(without this permission, the script will not inject)*
3. **Click one of the 1-Click Install buttons above** (or open [`twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js)).
   - Your userscript manager automatically intercepts `.user.js` and opens the installation prompt — click **Install**.
4. **Reload Twitch** (`F5`). Open DevTools Console (`F12`) and verify `hookWorkerFetch (TwitchShield)` is logged.

---

### Method 2: uBlock Origin (MV2 / Firefox)

1. Open the **uBlock Origin Dashboard** (extension settings).
2. In the **My filters** tab, add:
   ```text
   twitch.tv##+js(twitch-videoad)
   ```
3. In the **Settings** tab, enable **I am an advanced user**, then click the **gear icon** that appears next to it.
4. Set `userResourcesLocation` to:
   ```text
   https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js
   ```
   *(If you already have a URL there, append it separated by a space.)*
5. Click **Apply changes**, then disable/re-enable uBlock Origin (or restart your browser).

---

## How TwitchShield Works

<div align="center">
<img src="assets/architecture.svg" alt="TwitchShield Architecture Pipeline" width="100%" />
<br /><br />
<img src="https://quickchart.io/chart?bkg=%230b0812&w=820&h=320&c=%7Btype%3A%27bar%27%2Cdata%3A%7Blabels%3A%5B%27No%20AdBlock%27%2C%27Legacy%20Strip%27%2C%27Legacy%20Swap%27%2C%27TwitchShield%20(v38.0)%27%5D%2Cdatasets%3A%5B%7Blabel%3A%27Source%20Quality%20Retention%20(%25)%27%2Cdata%3A%5B0%2C20%2C45%2C98%5D%2CbackgroundColor%3A%27%239146FF%27%7D%2C%7Blabel%3A%27Ad%20Neutralization%20(%25)%27%2Cdata%3A%5B0%2C85%2C92%2C99%5D%2CbackgroundColor%3A%27%2310B981%27%7D%5D%7D%2Coptions%3A%7Bplugins%3A%7Btitle%3A%7Bdisplay%3Atrue%2Ctext%3A%27TwitchShield%20v38.0%20vs%20Legacy%20Methods%20(Estimated%20Behavior)%27%2Ccolor%3A%27%23FFFFFF%27%7D%2Clegend%3A%7Blabels%3A%7Bcolor%3A%27%23D5CCE6%27%7D%7D%7D%2Cscales%3A%7Bx%3A%7Bticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.06)%27%7D%7D%2Cy%3A%7Bmax%3A100%2Cticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.08)%27%7D%7D%7D%7D%7D" alt="TwitchShield Comparison Chart" width="100%" />
</div>

<br />

Twitch delivers **SSAI (Server-Side Ad Insertion)** inside HLS media playlists (`*.playlist.ttvnw.net/v1/playlist/...`) using `#EXT-X-DATERANGE` tags (`CLASS="twitch-stitched-ad"`) and `Amazon|<id>` segments inside the **Amazon IVS WASM Web Worker**.

**TwitchShield Core (`v38.0.0-shield`)** intercepts that Web Worker cleanly:
- **Pre-Warmed Source Race & Codec Matching:** Pre-warms the `embed` master playlist 750ms after stream open, uses a sticky fast-path or `raceForClean` across `embed` and `popout`, and matches video codec family (`h264`/`av1`/`hevc`), resolution, framerate (`59.94` vs `60`), and bandwidth.
- **Zero-Pause Ad Exit:** When a clean Source-quality backup with matching codec/resolution is used without stripped segments, playback transitions back to the main feed with zero pause and zero player reload.
- **Container-Matched HLS Stripping:** Neutralizes ad tracking and OMID verification payloads, clears `#EXT-X-TWITCH-PREFETCH:`, and serves a valid 188-byte MPEG-TS null packet for `.ts` segments or an in-memory blank MP4 for fMP4 segments (0ms, CSP-safe).
- **Tiered Buffer Recovery & Timeouts:** Protects GQL and Usher fetches with strict abort timeouts, avoids false-positive buffer triggers during active playback or hidden tabs, and applies tiered recovery (soft gap-jump -> async pause/play -> reload escalation).

---

## Troubleshooting

- **Ads still appear?**
  - Open DevTools (`F12` -> Console) on a live stream and search for `hookWorkerFetch (TwitchShield)`.
  - If it is missing on Chrome/Edge/Brave, confirm **Allow user scripts** is enabled in `chrome://extensions` -> Details.
  - Ensure no other Twitch ad-blocking script or extension is active simultaneously.
- **Additional guides:** See [issues.md](issues.md) and [full-list.md](full-list.md).

---

## Credits

- Built upon [pixeltris/TwitchAdSolutions](https://github.com/pixeltris/TwitchAdSolutions) and [cleanlock/VideoAdBlockForTwitch](https://github.com/cleanlock/VideoAdBlockForTwitch).
- Hardened and maintained in **TwitchShield** by [naustagic](https://github.com/naustagic/TwitchShield).
