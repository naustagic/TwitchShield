<div align="center">

<img src="assets/banner.svg" alt="TwitchShield" width="100%" />

<br />

[![English](https://img.shields.io/badge/Language-English-1F6FEB?style=for-the-badge)](README.md)
[![Português (Brasil)](https://img.shields.io/badge/Idioma-Portugu%C3%AAs%20(BR)-9146FF?style=for-the-badge)](README.pt-BR.md)
[![Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-D97706?style=for-the-badge)](README.es.md)

<br />

[![Versão](https://img.shields.io/badge/TwitchShield-v38.0.0--shield-9146FF?style=flat-square&logo=twitch&logoColor=white)](shield-core/twitch-shield.user.js)
[![Chrome](https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-Suportado-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#método-1-userscript-instalação-em-1-clique--recomendado)
[![Firefox](https://img.shields.io/badge/Firefox-Suportado-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)](#método-2-ublock-origin-mv2--firefox)
[![Licença](https://img.shields.io/badge/License-MIT-333333?style=flat-square)](LICENSE)

</div>

---

## Instalação em 1 Clique e Banners dos Ad Blockers

> **Não combine vários bloqueadores específicos da Twitch ao mesmo tempo.** Escolha **apenas um** método abaixo.

<div align="center">

<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-tampermonkey.svg" alt="Instalar com Tampermonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js"><img src="assets/card-violentmonkey.svg" alt="Instalar com Violentmonkey" width="32%" /></a>
<a href="https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js"><img src="assets/card-ublock.svg" alt="Script uBlock Origin MV2" width="32%" /></a>

<br /><br />

[![Instalar Legado Legacy Swap](https://img.shields.io/badge/INSTALAR%20LEGADO-LEGACY--SWAP-4B5563?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js)

</div>

| Script | Motor | Ideal Para | Link Direto |
| :--- | :--- | :--- | :--- |
| **TwitchShield Core (Userscript)** | Pre-warm Source + matching de codec + saída sem pausa | Chrome, Edge, Brave, Firefox, Opera, Safari | [Instalar `twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js) |
| **TwitchShield Core (uBlock Origin)** | Mesmo motor v38.0 para uBO MV2 | Firefox / uBlock Origin com `userResourcesLocation` | [Abrir `twitch-shield-ublock.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js) |
| **Legacy Swap** | Fallback legado em baixa resolução | Alternativa caso o TwitchShield Core apresente problemas | [Instalar `legacy-swap.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/legacy-swap/legacy-swap.user.js) |

> [!WARNING]
> **Usa Chrome / Edge / Brave com uBlock Origin Lite (Manifest V3)?**
> O **uBlock Origin Lite NÃO suporta `userResourcesLocation`** nem injeção de scriptlets JS customizados, portanto não consegue bloquear os anúncios em vídeo (SSAI) da Twitch sozinho.
> Use o **Método 1 (Userscript)** abaixo com **Tampermonkey** ou **Violentmonkey**.

---

## Como Usar

### Método 1: Userscript (Instalação em 1 Clique — Recomendado)

1. **Instale um Gerenciador de Userscripts** *(escolha um — Greasemonkey não funciona)*:
   - [Tampermonkey](https://www.tampermonkey.net/) — Chrome, Edge, Brave, Firefox, Safari
   - [Violentmonkey](https://violentmonkey.github.io/) — Firefox, Edge, Chrome
   - [Userscripts](https://apps.apple.com/us/app/userscripts/id1463298887) — Safari / iOS
2. **Passo Obrigatório no Chrome / Edge / Brave (Manifest V3):**
   - Abra `chrome://extensions`
   - Clique em **Detalhes** no Tampermonkey ou Violentmonkey
   - Ative **Permitir scripts de usuário** *(Allow user scripts — sem isso o script não é injetado)*
3. **Clique em um dos botões de Instalação 1-Clique acima** (ou acesse [`twitch-shield.user.js`](https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js)).
   - O gerenciador intercepta o arquivo `.user.js` automaticamente e abre a tela de importação — clique em **Instalar**.
4. **Atualize a Twitch** (`F5`). Abra o Console do DevTools (`F12`) e confirme que `hookWorkerFetch (TwitchShield)` aparece nos logs.

---

### Método 2: uBlock Origin (MV2 / Firefox)

1. Abra o **Painel de Controle do uBlock Origin** (opções da extensão).
2. Na aba **Meus filtros** (`My filters`), adicione:
   ```text
   twitch.tv##+js(twitch-videoad)
   ```
3. Na aba **Configurações** (`Settings`), marque **Sou um usuário avançado** (`I am an advanced user`) e clique na **engrenagem** que aparecer ao lado.
4. Altere o valor de `userResourcesLocation` para:
   ```text
   https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield-ublock.js
   ```
   *(Se já houver outra URL configurada, adicione um espaço antes de colar a nova URL.)*
5. Clique em **Aplicar alterações** e desative/reative o uBlock Origin (ou reinicie o navegador).

---

## Como o TwitchShield Funciona

<div align="center">
<img src="assets/architecture.svg" alt="Fluxo de Arquitetura TwitchShield" width="100%" />
<br /><br />
<img src="https://quickchart.io/chart?bkg=%230b0812&w=820&h=320&c=%7Btype%3A%27bar%27%2Cdata%3A%7Blabels%3A%5B%27Sem%20AdBlock%27%2C%27Legacy%20Strip%27%2C%27Legacy%20Swap%27%2C%27TwitchShield%20(v38.0)%27%5D%2Cdatasets%3A%5B%7Blabel%3A%27Retencao%20Qualidade%20Source%20(%25)%27%2Cdata%3A%5B0%2C20%2C45%2C98%5D%2CbackgroundColor%3A%27%239146FF%27%7D%2C%7Blabel%3A%27Neutralizacao%20de%20Ads%20(%25)%27%2Cdata%3A%5B0%2C85%2C92%2C99%5D%2CbackgroundColor%3A%27%2310B981%27%7D%5D%7D%2Coptions%3A%7Bplugins%3A%7Btitle%3A%7Bdisplay%3Atrue%2Ctext%3A%27TwitchShield%20v38.0%20vs%20Metodos%20Legados%27%2Ccolor%3A%27%23FFFFFF%27%7D%2Clegend%3A%7Blabels%3A%7Bcolor%3A%27%23D5CCE6%27%7D%7D%7D%2Cscales%3A%7Bx%3A%7Bticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.06)%27%7D%7D%2Cy%3A%7Bmax%3A100%2Cticks%3A%7Bcolor%3A%27%23D5CCE6%27%7D%2Cgrid%3A%7Bcolor%3A%27rgba(255%2C255%2C255%2C0.08)%27%7D%7D%7D%7D%7D" alt="Gráfico Comparativo TwitchShield" width="100%" />
</div>

<br />

A Twitch injeta anúncios **SSAI (Server-Side Ad Insertion)** dentro das playlists HLS (`*.playlist.ttvnw.net/v1/playlist/...`) usando tags `#EXT-X-DATERANGE` (`CLASS="twitch-stitched-ad"`) e segmentos `Amazon|<id>` dentro do **Web Worker WASM do Amazon IVS**.

O **TwitchShield Core (`v38.0.0-shield`)** intercepta esse Web Worker de forma limpa:
- **Pre-Warm em Source e Matching de Codec:** Pré-aquece a playlist `embed` 750ms após abrir a live, usa rota rápida em cache ou corrida `raceForClean` entre `embed` e `popout`, preservando codec (`h264`/`av1`/`hevc`), resolução, taxa de quadros (`59.94` vs `60`) e bitrate.
- **Saída de Anúncio Sem Pausa (Zero-Pause):** Quando o stream reserva mantém a mesma qualidade/codec sem segmentos removidos, a transição de volta ao stream principal ocorre sem pausar nem recarregar o player.
- **Stripping HLS Compatível com o Container:** Neutraliza rastreadores e verificações OMID, limpa `#EXT-X-TWITCH-PREFETCH:`, e entrega pacote nulo MPEG-TS de 188 bytes para `.ts` ou MP4 vazio em memória para fMP4 (0ms, seguro contra CSP).
- **Recuperação em Camadas e Timeouts:** Protege chamadas GQL/Usher com timeouts de abort, evita falsos positivos em abas ocultas ou reprodução ativa, e recupera travamentos por camadas (salto de lacuna no buffer -> pausa/play assíncrono -> reload).

---

## Solução de Problemas

- **Os anúncios continuam aparecendo?**
  - Abra o DevTools (`F12` -> Console) em uma live e procure por `hookWorkerFetch (TwitchShield)`.
  - Se não aparecer no Chrome/Edge/Brave, confirme se **Permitir scripts de usuário** está ativado em `chrome://extensions` -> Detalhes.
  - Certifique-se de não ter outro script ou extensão bloqueadora da Twitch ativa ao mesmo tempo.
- **Mais detalhes:** Consulte [issues.md](issues.md) e [full-list.md](full-list.md).

---

## Créditos

- Baseado em [pixeltris/TwitchAdSolutions](https://github.com/pixeltris/TwitchAdSolutions) e [cleanlock/VideoAdBlockForTwitch](https://github.com/cleanlock/VideoAdBlockForTwitch).
- Reforçado e mantido no **TwitchShield** por [naustagic](https://github.com/naustagic/TwitchShield).
