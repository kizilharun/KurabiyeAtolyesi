/**
 * Karakter önerisi: küçük pastacı kız. 6 karelik yürüme döngüsü SVG olarak çizilir.
 * Kare boyutu 450x774 (oyundaki 225:387 oranıyla aynı, 2 kat çözünürlük).
 *   node tools/character.mjs  →  tools/character-sheet.html  (tools/render.mjs PNG'ye çevirir)
 */
import fs from 'node:fs';

const W = 450;
const H = 774;
const OUT = '#5a3a2e'; // çizgi rengi
const SW = 5; // çizgi kalınlığı

const C = {
  skin: '#ffe3cf',
  skinShade: '#f6c9b0',
  blush: '#ff9fae',
  hair: '#7a4a30',
  hairDark: '#5c3421',
  hairLight: '#9a6342',
  dress: '#ec8fa6',
  dressShade: '#d8728c',
  apron: '#fff7ea',
  apronShade: '#f3e4cc',
  hat: '#ffffff',
  hatShade: '#efe8e2',
  sock: '#ffffff',
  shoe: '#8a4b35',
  shoeShade: '#6e3826',
  tray: '#d9a066',
  trayShade: '#b97f47',
  cookie: '#e8b56e',
  cookieShade: '#c98f45',
};

const rad = (d) => (d * Math.PI) / 180;

/** kalça etrafında dönen bacak (çorap + ayakkabı) */
function leg(x, y, angle, back) {
  const sock = back ? '#eee6e6' : C.sock;
  const shoe = back ? C.shoeShade : C.shoe;
  // dizden hafif bükülme: geri giden bacakta alt bacak biraz daha geride
  const knee = angle < 0 ? angle * 0.6 : 0;
  return `
  <g transform="rotate(${angle} ${x} ${y})">
    <path d="M${x - 17} ${y} L${x + 17} ${y} L${x + 15} ${y + 40} L${x - 15} ${y + 40} Z" fill="${C.skin}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
    <g transform="rotate(${knee} ${x} ${y + 38}) translate(0 -22)">
      <path d="M${x - 16} ${y + 56} L${x + 16} ${y + 56} L${x + 15} ${y + 104} L${x - 15} ${y + 104} Z" fill="${sock}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M${x - 15} ${y + 56} Q${x} ${y + 64} ${x + 16} ${y + 56}" fill="none" stroke="${OUT}" stroke-width="3" opacity=".35"/>
      <path d="M${x - 19} ${y + 100} Q${x - 20} ${y + 132} ${x - 4} ${y + 134} L${x + 34} ${y + 134} Q${x + 46} ${y + 132} ${x + 40} ${y + 116} Q${x + 30} ${y + 100} ${x + 14} ${y + 98} Z" fill="${shoe}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M${x - 12} ${y + 108} L${x + 20} ${y + 106}" stroke="${OUT}" stroke-width="4" stroke-linecap="round" opacity=".55"/>
      <ellipse cx="${x + 24}" cy="${y + 112}" rx="7" ry="3.5" fill="#fff" opacity=".35"/>
    </g>
  </g>`;
}

/** arkada sallanan kol */
function backArm(x, y, angle) {
  return `
  <g transform="rotate(${angle} ${x} ${y})">
    <path d="M${x - 15} ${y} Q${x - 18} ${y + 60} ${x - 8} ${y + 98} L${x + 12} ${y + 98} Q${x + 18} ${y + 60} ${x + 15} ${y} Z" fill="${C.dressShade}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
    <circle cx="${x + 2}" cy="${y + 108}" r="17" fill="${C.skinShade}" stroke="${OUT}" stroke-width="${SW}"/>
  </g>`;
}

/** önde tepsi taşıyan kol + tepside 3 kurabiye */
function trayArm(x, y, bob) {
  const ty = y + 96 + bob * 0.3;
  return `
  <path d="M${x - 14} ${y} Q${x - 10} ${y + 70} ${x + 30} ${y + 88} L${x + 40} ${y + 70} Q${x + 14} ${y + 52} ${x + 16} ${y} Z" fill="${C.dress}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
  <!-- tepsi -->
  <g>
    <ellipse cx="${x + 92}" cy="${ty + 6}" rx="92" ry="20" fill="${C.trayShade}" stroke="${OUT}" stroke-width="${SW}"/>
    <ellipse cx="${x + 92}" cy="${ty}" rx="88" ry="16" fill="${C.tray}" stroke="${OUT}" stroke-width="3"/>
    <!-- yuvarlak çikolatalı kurabiye -->
    <ellipse cx="${x + 46}" cy="${ty - 12}" rx="34" ry="16" fill="${C.cookieShade}" stroke="${OUT}" stroke-width="4"/>
    <ellipse cx="${x + 46}" cy="${ty - 17}" rx="32" ry="13" fill="${C.cookie}" stroke="${OUT}" stroke-width="3"/>
    <ellipse cx="${x + 36}" cy="${ty - 19}" rx="5" ry="3" fill="#5a3322"/>
    <ellipse cx="${x + 54}" cy="${ty - 14}" rx="5" ry="3" fill="#5a3322"/>
    <ellipse cx="${x + 50}" cy="${ty - 23}" rx="4" ry="2.5" fill="#5a3322"/>
    <!-- pembe kalp (şeker hamuru) -->
    <g transform="translate(${x + 100} ${ty - 40})">
      <path d="M0 30 C-34 8 -30 -18 -12 -18 C-4 -18 0 -10 0 -6 C0 -10 4 -18 12 -18 C30 -18 34 8 0 30 Z" fill="${C.cookieShade}" stroke="${OUT}" stroke-width="4" transform="translate(0 6)"/>
      <path d="M0 26 C-28 8 -25 -13 -11 -13 C-4 -13 0 -7 0 -3 C0 -7 4 -13 11 -13 C25 -13 28 8 0 26 Z" fill="#ffb3c4" stroke="${OUT}" stroke-width="3"/>
      <path d="M-14 -4 Q-10 -9 -5 -8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="7" cy="6" r="2.4" fill="#fff"/><circle cx="-6" cy="10" r="2.4" fill="#fff"/><circle cx="2" cy="16" r="2.4" fill="#fff"/>
    </g>
    <!-- sarı yıldız -->
    <g transform="translate(${x + 152} ${ty - 18}) rotate(-8)">
      <path d="M0 -24 L7 -8 L24 -7 L11 4 L15 21 L0 12 L-15 21 L-11 4 L-24 -7 L-7 -8 Z" fill="#ffe08a" stroke="${OUT}" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="0" cy="0" r="4" fill="#fff" opacity=".8"/>
    </g>
  </g>
  <!-- tepsiyi tutan el -->
  <ellipse cx="${x + 40}" cy="${ty + 8}" rx="17" ry="14" fill="${C.skin}" stroke="${OUT}" stroke-width="${SW}"/>`;
}

function frame(i) {
  const t = (i / 6) * Math.PI * 2;
  const swing = Math.sin(t);
  const bob = -Math.abs(Math.cos(t)) * 10 + 5; // adım anında hafif yükselme
  const hipX = 215;
  const hipY = 604 + bob;
  const legA = swing * 26;
  const armA = -swing * 22;
  const by = bob; // gövde dikey kayması
  const hairSway = Math.sin(t + 0.8) * 4;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="cheek${i}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${C.blush}" stop-opacity=".85"/><stop offset="1" stop-color="${C.blush}" stop-opacity="0"/></radialGradient>
    <linearGradient id="dress${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f29db2"/><stop offset="1" stop-color="${C.dressShade}"/></linearGradient>
    <linearGradient id="hat${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${C.hatShade}"/></linearGradient>
  </defs>

  <g transform="translate(0 66)">
  <!-- arka bacak ve kol -->
  ${leg(hipX - 8, hipY, -legA, true)}
  ${backArm(160, 416 + by, armA * 1.2 + 8)}

  <!-- arka saç -->
  <path d="M${118 + hairSway} ${330 + by} Q104 ${420 + by} 146 ${428 + by} Q176 ${424 + by} 184 ${396 + by} L300 ${396 + by} Q316 ${424 + by} 336 ${414 + by} Q356 ${390 + by} 340 ${318 + by} Z" fill="${C.hairDark}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>

  <!-- gövde: elbise -->
  <path d="M170 ${400 + by} Q140 ${520 + by} 104 ${612 + by} Q215 ${646 + by} 326 ${612 + by} Q290 ${520 + by} 262 ${400 + by} Q215 ${384 + by} 168 ${400 + by} Z" fill="url(#dress${i})" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
  <!-- etek kıvrımları -->
  <path d="M150 ${548 + by} Q140 ${584 + by} 130 ${620 + by}" stroke="${OUT}" stroke-width="3" fill="none" opacity=".35"/>
  <path d="M282 ${548 + by} Q292 ${584 + by} 300 ${620 + by}" stroke="${OUT}" stroke-width="3" fill="none" opacity=".35"/>
  <!-- önlük -->
  <path d="M184 ${428 + by} L256 ${428 + by} Q262 ${520 + by} 272 ${590 + by} Q262 ${606 + by} 250 ${598 + by} Q238 ${612 + by} 226 ${600 + by} Q214 ${612 + by} 202 ${600 + by} Q190 ${612 + by} 178 ${598 + by} Q166 ${606 + by} 160 ${590 + by} Q176 ${520 + by} 184 ${428 + by} Z" fill="${C.apron}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
  <path d="M192 ${428 + by} L196 ${406 + by} M248 ${428 + by} L244 ${406 + by}" stroke="${OUT}" stroke-width="${SW}" stroke-linecap="round"/>
  <!-- önlük cebi: kurabiye kalp -->
  <path d="M216 ${540 + by} C190 ${522 + by} 196 ${500 + by} 208 ${500 + by} C213 ${500 + by} 216 ${505 + by} 216 ${508 + by} C216 ${505 + by} 219 ${500 + by} 224 ${500 + by} C236 ${500 + by} 242 ${522 + by} 216 ${540 + by} Z" fill="${C.cookie}" stroke="${OUT}" stroke-width="4"/>
  <circle cx="209" cy="${512 + by}" r="2.6" fill="#7b4a2c"/><circle cx="223" cy="${516 + by}" r="2.6" fill="#7b4a2c"/><circle cx="216" cy="${526 + by}" r="2.6" fill="#7b4a2c"/>
  <!-- yaka -->
  <path d="M178 ${404 + by} Q198 ${428 + by} 214 ${410 + by} Q232 ${428 + by} 254 ${404 + by} Q216 ${392 + by} 178 ${404 + by} Z" fill="#fff" stroke="${OUT}" stroke-width="4" stroke-linejoin="round"/>

  <!-- ön bacak -->
  ${leg(hipX + 12, hipY, legA, false)}

  <!-- baş -->
  <g transform="translate(0 ${by})">
    <ellipse cx="232" cy="262" rx="128" ry="122" fill="${C.skin}" stroke="${OUT}" stroke-width="${SW}"/>
    <!-- kulak -->
    <ellipse cx="130" cy="282" rx="17" ry="22" fill="${C.skinShade}" stroke="${OUT}" stroke-width="${SW}"/>
    <!-- yanaklar -->
    <ellipse cx="196" cy="318" rx="30" ry="18" fill="url(#cheek${i})"/>
    <ellipse cx="318" cy="316" rx="26" ry="17" fill="url(#cheek${i})"/>
    <!-- gözler -->
    <g>
      <ellipse cx="222" cy="282" rx="20" ry="27" fill="#3b2318"/>
      <ellipse cx="216" cy="270" rx="8" ry="10" fill="#fff"/>
      <circle cx="228" cy="294" r="4" fill="#fff" opacity=".85"/>
      <ellipse cx="296" cy="280" rx="17" ry="25" fill="#3b2318"/>
      <ellipse cx="291" cy="269" rx="7" ry="9" fill="#fff"/>
      <circle cx="301" cy="291" r="3.5" fill="#fff" opacity=".85"/>
      <path d="M196 252 Q206 244 220 246" stroke="${OUT}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M282 248 Q294 242 306 248" stroke="${OUT}" stroke-width="4" fill="none" stroke-linecap="round"/>
    </g>
    <!-- burun ve ağız -->
    <path d="M262 304 Q266 310 260 312" stroke="${OUT}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M244 326 Q262 344 280 324 Q262 332 244 326 Z" fill="#c4505f" stroke="${OUT}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M254 333 Q262 338 270 332" fill="#ff8a98" opacity=".8"/>

    <!-- ön saç (kahkül) -->
    <path d="M${112 + hairSway} 300 Q96 170 210 150 Q312 136 352 214 Q362 246 350 262 Q330 218 300 212 Q312 236 300 246 Q280 206 246 202 Q252 230 238 240 Q228 204 196 210 Q172 232 160 300 Q144 330 ${126 + hairSway} 334 Z" fill="${C.hair}" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M170 186 Q210 164 262 166" stroke="${C.hairLight}" stroke-width="9" fill="none" stroke-linecap="round" opacity=".8"/>
    <!-- saç tokası: küçük kurabiye -->
    <circle cx="160" cy="236" r="15" fill="${C.cookie}" stroke="${OUT}" stroke-width="4"/>
    <circle cx="155" cy="232" r="2.6" fill="#7b4a2c"/><circle cx="165" cy="240" r="2.6" fill="#7b4a2c"/>

    <!-- pastacı şapkası -->
    <path d="M150 164 Q140 92 186 82 Q196 34 246 40 Q292 30 306 78 Q354 88 334 162 Q240 186 150 164 Z" fill="url(#hat${i})" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M196 88 Q204 120 200 150 M250 70 Q258 110 254 156 M296 90 Q298 124 292 154" stroke="${OUT}" stroke-width="3" fill="none" opacity=".28" stroke-linecap="round"/>
    <path d="M146 150 Q240 176 338 148 L340 178 Q240 204 146 180 Z" fill="#fff" stroke="${OUT}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M150 166 Q240 190 336 164" stroke="${C.dress}" stroke-width="7" fill="none"/>
  </g>

  <!-- ön kol ve tepsi -->
  ${trayArm(250, 420 + by, bob)}
  </g>
</svg>`;
}

const frames = Array.from({ length: 6 }, (_, i) => frame(i));
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:transparent}
.sheet{display:flex;width:${W * 6}px;height:${H}px}
.sheet svg{flex:none;display:block}
</style></head><body><div class="sheet">${frames.join('')}</div></body></html>`;
fs.writeFileSync(new URL('./character-sheet.html', import.meta.url), html);
console.log('ok');
