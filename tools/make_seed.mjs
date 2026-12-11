/**
 * Örnek (placeholder) kurabiye görselleri + başlangıç data/products.json üretir.
 *   node tools/make_seed.mjs
 * Atölye yönetim panelinden kendi fotoğraflarını yükledikçe bunlar silinebilir.
 * Not: data/products.json zaten varsa üzerine yazmaz (--force ile yazar).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'uploads', 'seed');
fs.mkdirSync(OUT, { recursive: true });
const W = 800;
const H = 1000;

// tekrarlanabilir rastgelelik
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const svg = (body, bg1, bg2) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>
<radialGradient id="dough" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#f6d39a"/><stop offset=".65" stop-color="#e9b46c"/><stop offset="1" stop-color="#d3954b"/></radialGradient>
<radialGradient id="cocoa" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#8a5636"/><stop offset="1" stop-color="#5b3220"/></radialGradient>
<radialGradient id="ginger" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#d0864a"/><stop offset="1" stop-color="#a45a2a"/></radialGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#7a4a26" flood-opacity=".22"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
${body}
</svg>`;

/* ------------------------------------------------------------ şekiller (merkez 0,0) */
const circle = (r) => `M ${-r} 0 a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
const heart = (s) =>
  `M0 ${0.95 * s} C${-1.15 * s} ${0.2 * s} ${-1.05 * s} ${-0.75 * s} ${-0.48 * s} ${-0.78 * s} C${-0.18 * s} ${-0.8 * s} 0 ${-0.55 * s} 0 ${-0.42 * s} C0 ${-0.55 * s} ${0.18 * s} ${-0.8 * s} ${0.48 * s} ${-0.78 * s} C${1.05 * s} ${-0.75 * s} ${1.15 * s} ${0.2 * s} 0 ${0.95 * s} Z`;
function star(R, r, n = 5, round = 0.18) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const rr = i % 2 ? r : R;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  // köşeleri yumuşat
  let d = '';
  pts.forEach((p, i) => {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const a = [p[0] + (prev[0] - p[0]) * round, p[1] + (prev[1] - p[1]) * round];
    const b = [p[0] + (next[0] - p[0]) * round, p[1] + (next[1] - p[1]) * round];
    d += `${i ? 'L' : 'M'}${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)} `;
  });
  return d + 'Z';
}
const tree = `M0 -230 Q14 -228 22 -212 L92 -110 Q100 -96 84 -94 L56 -92 L130 4 Q140 20 122 22 L86 24 L170 132 Q182 150 160 152 L34 156 L34 214 Q34 228 20 228 L-20 228 Q-34 228 -34 214 L-34 156 L-160 152 Q-182 150 -170 132 L-86 24 L-122 22 Q-140 20 -130 4 L-56 -92 L-84 -94 Q-100 -96 -92 -110 L-22 -212 Q-14 -228 0 -230 Z`;
const snowman = `M0 -232 C62 -232 98 -186 96 -132 C94 -104 82 -84 68 -72 C138 -48 172 8 168 76 C162 170 92 228 0 228 C-92 228 -162 170 -168 76 C-172 8 -138 -48 -68 -72 C-82 -84 -94 -104 -96 -132 C-98 -186 -62 -232 0 -232 Z`;
const gingerman = `M0 -236 C56 -236 88 -196 86 -148 C85 -122 74 -104 62 -94 L150 -70 C190 -60 194 -10 152 -6 L84 0 L96 92 L132 186 C148 226 104 250 80 218 L22 132 L-22 132 L-80 218 C-104 250 -148 226 -132 186 L-96 92 L-84 0 L-152 -6 C-194 -10 -190 -60 -150 -70 L-62 -94 C-74 -104 -85 -122 -86 -148 C-88 -196 -56 -236 0 -236 Z`;
const cake = `M-170 220 Q-186 220 -186 204 L-186 40 Q-186 24 -170 24 L-130 24 L-130 -60 Q-130 -76 -114 -76 L-40 -76 L-40 -150 Q-52 -170 -30 -190 Q-6 -210 -4 -240 Q30 -206 22 -176 Q40 -164 40 -150 L40 -76 L114 -76 Q130 -76 130 -60 L130 24 L170 24 Q186 24 186 40 L186 204 Q186 220 170 220 Z`;
const one = `M-30 -230 L56 -230 Q72 -230 72 -214 L72 150 L118 150 Q134 150 134 166 L134 214 Q134 230 118 230 L-110 230 Q-126 230 -126 214 L-126 166 Q-126 150 -110 150 L-48 150 L-48 -110 L-96 -86 Q-114 -78 -118 -96 L-130 -144 Q-134 -160 -118 -168 L-44 -222 Q-38 -230 -30 -230 Z`;
const onesie = `M-62 -222 Q-34 -186 0 -186 Q34 -186 62 -222 L120 -204 Q140 -198 152 -180 L214 -82 Q224 -64 206 -54 L150 -26 Q134 -18 126 -34 L114 -58 L114 120 Q114 150 96 170 L40 226 Q24 240 8 226 L0 218 L-8 226 Q-24 240 -40 226 L-96 170 Q-114 150 -114 120 L-114 -58 L-126 -34 Q-134 -18 -150 -26 L-206 -54 Q-224 -64 -214 -82 L-152 -180 Q-140 -198 -120 -204 Z`;
const teddy = `M-150 -196 C-196 -196 -210 -132 -168 -110 C-190 -78 -196 -40 -190 -6 C-180 60 -124 104 -60 116 C-138 140 -168 196 -140 226 C-110 250 -40 236 0 214 C40 236 110 250 140 226 C168 196 138 140 60 116 C124 104 180 60 190 -6 C196 -40 190 -78 168 -110 C210 -132 196 -196 150 -196 C120 -196 104 -172 102 -158 C70 -176 36 -184 0 -184 C-36 -184 -70 -176 -102 -158 C-104 -172 -120 -196 -150 -196 Z`;
const crescent = `M-200 40 C-196 -110 -60 -196 70 -170 C120 -160 160 -128 184 -94 C110 -130 -10 -96 -40 10 C-60 90 -10 160 60 180 C-50 210 -204 160 -200 40 Z`;

/* ------------------------------------------------------------ kurabiye çizimi */
function specks(n, rx, ry, color = '#c27f3c', size = 4) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd());
    s += `<circle cx="${(Math.cos(a) * r * rx).toFixed(1)}" cy="${(Math.sin(a) * r * ry).toFixed(1)}" r="${(size * (0.5 + rnd())).toFixed(1)}" fill="${color}" opacity="${(0.35 + rnd() * 0.4).toFixed(2)}"/>`;
  }
  return s;
}

/**
 * d: şekil yolu, x/y/s: yerleşim, dough: hamur dolgusu, icing: kaplama rengi (yoksa sade),
 * inner: kaplama ölçeği, extra: kaplamanın üstüne çizilecek süsler
 */
function cookie({ d, x = 400, y = 480, s = 1, rot = 0, dough = 'url(#dough)', edge = '#b7782f', icing, inner = 0.86, extra = '', texture = '' }) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" filter="url(#drop)">
  <path d="${d}" fill="${edge}" transform="translate(0 16)"/>
  <path d="${d}" fill="${dough}" stroke="${edge}" stroke-width="5" stroke-linejoin="round"/>
  ${texture}
  ${
    icing
      ? `<path d="${d}" transform="scale(${inner})" fill="${icing}" stroke="rgba(90,50,30,.12)" stroke-width="4" stroke-linejoin="round"/>
  <path d="${d}" transform="scale(${inner})" fill="url(#gloss)"/>`
      : ''
  }
  ${extra}
</g>`;
}
const shadow = (x, y, rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.13}" fill="#6b3a1c" opacity=".16" filter="url(#soft)"/>`;
const crumbs = (n = 10) => {
  let s = '';
  for (let i = 0; i < n; i++) s += `<circle cx="${(140 + rnd() * 520).toFixed(0)}" cy="${(820 + rnd() * 110).toFixed(0)}" r="${(3 + rnd() * 6).toFixed(1)}" fill="#d9a35c" opacity=".7"/>`;
  return s;
};
const dots = (pts, r, fill) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
const sprinkles = (n, rx, ry, colors) => {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd());
    s += `<rect x="-9" y="-3" width="18" height="6" rx="3" fill="${colors[i % colors.length]}" transform="translate(${(Math.cos(a) * r * rx).toFixed(0)} ${(Math.sin(a) * r * ry).toFixed(0)}) rotate(${(rnd() * 180).toFixed(0)})"/>`;
  }
  return s;
};
const plate = (y = 800, rx = 300) =>
  `<ellipse cx="400" cy="${y + 10}" rx="${rx}" ry="${rx * 0.2}" fill="#e7d3bf"/><ellipse cx="400" cy="${y}" rx="${rx}" ry="${rx * 0.2}" fill="#fffaf3" stroke="#ead9c6" stroke-width="4"/><ellipse cx="400" cy="${y}" rx="${rx * 0.7}" ry="${rx * 0.13}" fill="none" stroke="#f0e2d2" stroke-width="3"/>`;

/* ------------------------------------------------------------ ürünler */
const CREAM = ['#fffaf2', '#f6e3c8'];
const items = [];

// --- TEREYAĞLI KLASİKLER
items.push({
  world: 'classics', file: 'classic-1', category: 'kafe', name: 'Tereyağlı Kurabiye', price: 18, unit: 'adet', minQty: 50, shelfLife: '21 gün',
  description: 'Bol tereyağlı, ağızda dağılan klasik. Kahvenin yanına en çok istenen kurabiyemiz.',
  bg: CREAM,
  body: shadow(400, 840, 260) + plate() + cookie({ d: circle(150), x: 300, y: 690, s: 0.9, rot: -8, texture: specks(20, 120, 120) + `<path d="M-60 -30 L60 -30 M-60 0 L60 0 M-60 30 L60 30" stroke="#c98a42" stroke-width="7" stroke-linecap="round" opacity=".5"/>` }) +
    cookie({ d: circle(170), x: 440, y: 560, s: 1, rot: 6, texture: specks(26, 140, 140) + `<path d="M-70 -36 L70 -36 M-70 0 L70 0 M-70 36 L70 36" stroke="#c98a42" stroke-width="8" stroke-linecap="round" opacity=".5"/>` }) + crumbs(),
});
items.push({
  world: 'classics', file: 'classic-2', category: 'kafe', name: 'Çikolata Parçacıklı', price: 22, unit: 'adet', minQty: 50, shelfLife: '14 gün',
  description: 'Belçika çikolatası parçaları ve tereyağı. Dışı çıtır, içi yumuşacık.',
  bg: CREAM,
  body: shadow(400, 840, 260) + plate() +
    [[290, 680, 0.85], [470, 560, 1.05]]
      .map(([x, y, s]) => cookie({ d: circle(170), x, y, s, rot: rnd() * 30, texture: specks(14, 140, 140) + Array.from({ length: 11 }, () => { const a = rnd() * 6.28; const r = Math.sqrt(rnd()) * 120; return `<path d="M${(Math.cos(a) * r).toFixed(0)} ${(Math.sin(a) * r).toFixed(0)} l12 -8 l12 8 l-6 12 l-14 0 Z" fill="#4a2616" stroke="#2e170c" stroke-width="2"/>`; }).join('') }))
      .join('') + crumbs(),
});
items.push({
  world: 'classics', file: 'classic-3', category: 'kafe', name: 'Fındıklı Kıtır', price: 20, unit: 'adet', minQty: 50, shelfLife: '21 gün',
  description: 'Kavrulmuş Karadeniz fındığı ile çıtır çıtır. Çay ve kahveyle mükemmel uyum.',
  bg: CREAM,
  body: shadow(400, 840, 260) + plate() +
    cookie({ d: star(190, 150, 12, 0.35), x: 400, y: 600, texture: specks(20, 120, 120) + Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.28; return `<ellipse cx="${(Math.cos(a) * 70).toFixed(0)}" cy="${(Math.sin(a) * 70).toFixed(0)}" rx="20" ry="14" fill="#b06a35" stroke="#7a4220" stroke-width="3" transform="rotate(${(a * 57).toFixed(0)} ${(Math.cos(a) * 70).toFixed(0)} ${(Math.sin(a) * 70).toFixed(0)})"/>`; }).join('') + `<ellipse cx="0" cy="0" rx="22" ry="15" fill="#b06a35" stroke="#7a4220" stroke-width="3"/>` }) + crumbs(),
});
items.push({
  world: 'classics', file: 'classic-4', category: 'cay', name: 'Ahududu Reçelli Linzer', price: 28, unit: 'adet', minQty: 30, shelfLife: '10 gün',
  description: 'Ev yapımı ahududu reçeli, bademli tereyağlı hamur ve pudra şekeri.',
  bg: ['#fff6f4', '#f7dcd6'],
  body: shadow(400, 840, 260) + plate() +
    cookie({ d: star(200, 168, 10, 0.4), x: 400, y: 600, dough: '#fbf3ea', edge: '#d9b48a', texture: `<path d="${heart(78)}" fill="#c8243e" stroke="#8e1428" stroke-width="5"/><path d="M-30 -30 Q-20 -44 -4 -40" stroke="#ff7c8f" stroke-width="7" fill="none" stroke-linecap="round"/>` + specks(40, 170, 170, '#ffffff', 5) }),
});
items.push({
  world: 'classics', file: 'classic-5', category: 'cay', name: 'Bademli Hilal', price: 24, unit: 'adet', minQty: 30, shelfLife: '21 gün',
  description: 'Öğütülmüş badem ve tereyağı, üzeri bol pudra şekeri. Çay saatinin yıldızı.',
  bg: CREAM,
  body: shadow(400, 840, 260) + plate() +
    [[300, 660, 0.7, -20], [480, 600, 0.85, 12]].map(([x, y, s, r]) => cookie({ d: crescent, x, y, s, rot: r, dough: '#fbf2e4', edge: '#d8b07c', texture: specks(60, 150, 100, '#ffffff', 6) })).join(''),
});
items.push({
  world: 'classics', file: 'classic-6', category: 'cay', name: 'Kakaolu Damalı', price: 22, unit: 'adet', minQty: 50, shelfLife: '21 gün',
  description: 'Vanilyalı ve kakaolu hamurun dama deseni. Vitrinde en çok dikkat çeken klasik.',
  bg: CREAM,
  body: shadow(400, 840, 260) + plate() +
    [[290, 670, 0.8], [480, 580, 1]].map(([x, y, s]) => {
      let sq = '';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) sq += `<rect x="${-120 + i * 60}" y="${-120 + j * 60}" width="60" height="60" fill="${(i + j) % 2 ? '#6b3b22' : '#f3d29a'}"/>`;
      return cookie({ d: `M-130 -130 L130 -130 L130 130 L-130 130 Z`, x, y, s, rot: (rnd() - 0.5) * 20, dough: '#f3d29a', edge: '#a46a3a', texture: sq });
    }).join('') + crumbs(),
});
items.push({
  world: 'classics', file: 'classic-7', category: 'kutu', name: 'Karışık Hediye Kutusu', price: 450, unit: 'kutu (24 adet)', minQty: 5, shelfLife: '14 gün',
  description: 'Dört çeşit tereyağlı kurabiye, kraft kutu ve kurdele. Kafe vitrini ve hediye için.',
  bg: ['#fff8ef', '#efdcc2'],
  body: shadow(400, 860, 300) +
    `<g filter="url(#drop)"><path d="M120 470 L680 470 L660 850 Q658 870 638 870 L162 870 Q142 870 140 850 Z" fill="#c99a68" stroke="#8d6339" stroke-width="6"/><path d="M110 430 L690 430 L690 490 L110 490 Z" fill="#d8ac7a" stroke="#8d6339" stroke-width="6"/></g>` +
    [[230, 420, 0.42], [350, 400, 0.45], [470, 405, 0.44], [580, 420, 0.42]].map(([x, y, s], k) =>
      cookie({ d: k === 1 ? heart(170) : k === 3 ? star(190, 150, 12, 0.35) : circle(165), x, y, s, rot: (rnd() - 0.5) * 30, texture: k === 2 ? Array.from({ length: 8 }, () => `<circle cx="${((rnd() - 0.5) * 200).toFixed(0)}" cy="${((rnd() - 0.5) * 200).toFixed(0)}" r="14" fill="#4a2616"/>`).join('') : specks(16, 120, 120) })).join('') +
    `<path d="M400 490 L400 870" stroke="#e98fa5" stroke-width="22"/><path d="M400 520 C340 470 330 560 400 520 C470 470 480 560 400 520 Z" fill="#f2a6b8" stroke="#c96b84" stroke-width="5"/><circle cx="400" cy="520" r="16" fill="#e98fa5" stroke="#c96b84" stroke-width="5"/>`,
});
items.push({
  world: 'classics', file: 'classic-8', category: 'kafe', name: 'Kahve Yanı Mini', price: 8, unit: 'adet', minQty: 200, shelfLife: '21 gün',
  description: 'Fincan tabağına sığan mini tereyağlı kurabiyeler. Kafeler için ikram serisi.',
  bg: ['#fbf4ec', '#e9d6c2'],
  body: shadow(400, 850, 280) +
    `<g filter="url(#drop)"><ellipse cx="400" cy="760" rx="280" ry="70" fill="#fff" stroke="#e2d2c2" stroke-width="5"/><path d="M250 470 L550 470 L530 700 Q526 740 486 740 L314 740 Q274 740 270 700 Z" fill="#ffffff" stroke="#e2d2c2" stroke-width="6"/><ellipse cx="400" cy="472" rx="150" ry="34" fill="#5b3320"/><ellipse cx="400" cy="468" rx="120" ry="22" fill="#8c5a3a" opacity=".6"/><path d="M548 520 Q640 520 630 600 Q620 660 540 650" fill="none" stroke="#fff" stroke-width="30"/><path d="M548 520 Q640 520 630 600 Q620 660 540 650" fill="none" stroke="#e2d2c2" stroke-width="5"/></g>` +
    [[210, 770, 0.32], [300, 800, 0.3], [520, 805, 0.3], [600, 770, 0.32]].map(([x, y, s]) => cookie({ d: circle(150), x, y, s, texture: specks(12, 110, 110) })).join('') + `<path d="M330 420 Q350 380 330 340 M400 410 Q420 370 400 330 M470 420 Q490 380 470 340" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" opacity=".7"/>`,
});

// --- KONSEPT KURABİYELER
items.push({
  world: 'concept', file: 'concept-1', category: 'yilbasi', name: 'Yılbaşı Ağacı', price: 65, unit: 'adet', minQty: 20, shelfLife: '30 gün',
  description: 'Şeker hamuru kaplı, inci şekerli yılbaşı ağacı. Kurumsal hediye ve yılbaşı masaları için.',
  bg: ['#f4fbf7', '#d9ece2'],
  body: shadow(400, 860, 230) + cookie({ d: tree, y: 500, icing: '#3f9a6a', inner: 0.88, extra: `<path d="M-60 -120 Q0 -96 60 -122 M-100 -10 Q0 20 104 -12 M-140 100 Q0 136 142 98" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round"/>` + dots([[-40, -150], [50, -60], [-80, 40], [90, 60], [-20, 120], [120, 130], [-130, 130]], 14, '#e63e5a') + dots([[20, -100], [-50, -40], [10, 60], [-110, 90]], 11, '#ffd66b') + `<path d="${star(44, 20, 5, 0.15)}" transform="translate(0 -236)" fill="#ffd66b" stroke="#c99a2a" stroke-width="5"/>` }) + sprinkles(0, 0, 0, []),
});
items.push({
  world: 'concept', file: 'concept-2', category: 'yilbasi', name: 'Kardan Adam', price: 60, unit: 'adet', minQty: 20, shelfLife: '30 gün',
  description: 'Atkılı, havuç burunlu kardan adam. Yılbaşı kutularının en tatlı üyesi.',
  bg: ['#f3f8ff', '#d8e6f6'],
  body: shadow(400, 860, 230) + cookie({ d: snowman, y: 500, icing: '#ffffff', inner: 0.9, extra: `<circle cx="-30" cy="-150" r="11" fill="#3a2418"/><circle cx="30" cy="-150" r="11" fill="#3a2418"/><path d="M0 -126 L58 -116 L0 -108 Z" fill="#f28a2e" stroke="#c45f14" stroke-width="3"/><path d="M-28 -100 Q0 -84 28 -100" stroke="#3a2418" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="-58" cy="-116" rx="14" ry="9" fill="#ffb3c4"/><ellipse cx="58" cy="-116" rx="14" ry="9" fill="#ffb3c4"/><path d="M-100 -64 Q0 -30 100 -64 L104 -36 Q0 0 -104 -36 Z" fill="#e63e5a" stroke="#a8243a" stroke-width="4"/><path d="M60 -44 L82 40 L52 44 L40 -40 Z" fill="#e63e5a" stroke="#a8243a" stroke-width="4"/>` + dots([[0, 40], [0, 100], [0, 160]], 13, '#3a2418') }),
});
items.push({
  world: 'concept', file: 'concept-3', category: 'yilbasi', name: 'Zencefilli Kurabiye Adam', price: 45, unit: 'adet', minQty: 30, shelfLife: '30 gün',
  description: 'Tarçın ve zencefil kokulu, royal icing süslemeli klasik yılbaşı kurabiyesi.',
  bg: ['#fff7ee', '#f2dcc4'],
  body: shadow(400, 860, 230) + cookie({ d: gingerman, y: 490, dough: 'url(#ginger)', edge: '#7a3e18', extra: `<circle cx="-28" cy="-150" r="11" fill="#fff"/><circle cx="28" cy="-150" r="11" fill="#fff"/><path d="M-30 -112 Q0 -92 30 -112" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-150 -40 q12 -12 24 0 q12 12 24 0 M102 -40 q12 -12 24 0 q12 12 24 0 M-104 180 q12 -12 24 0 q12 12 24 0 M56 180 q12 -12 24 0 q12 12 24 0" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-34 -70 L0 -50 L34 -70 L34 -30 L0 -50 L-34 -30 Z" fill="#e63e5a" stroke="#a8243a" stroke-width="3"/>` + dots([[0, 0], [0, 50]], 13, '#3f9a6a') }),
});
items.push({
  world: 'concept', file: 'concept-4', category: 'dogum-gunu', name: 'Doğum Günü Pastası', price: 70, unit: 'adet', minQty: 12, shelfLife: '30 gün',
  description: 'Mumlu, şekerlemeli minik pasta kurabiye. İsim ve yaş yazılabilir.',
  bg: ['#fff6fb', '#f6dcea'],
  body: shadow(400, 860, 240) + cookie({ d: cake, y: 520, icing: '#ffd1de', inner: 0.9, extra: `<path d="M-160 36 Q-120 70 -80 36 Q-40 70 0 36 Q40 70 80 36 Q120 70 160 36" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M-110 -60 Q-74 -30 -38 -60 Q0 -30 38 -60 Q74 -30 110 -60" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round"/><rect x="-26" y="-190" width="52" height="110" rx="10" fill="#9fd3f2" stroke="#5a9cc4" stroke-width="4"/><path d="M0 -196 Q-20 -230 0 -262 Q20 -230 0 -196 Z" fill="#ffcf4d" stroke="#e09a1a" stroke-width="4"/>` + sprinkles(22, 150, 70, ['#ffcf4d', '#7cc6f0', '#9fe0b4', '#ff8fa8', '#c8a2f0']).replace(/translate\(([-\d]+) ([-\d]+)\)/g, (m, x, y) => `translate(${x} ${+y + 130})`) }),
});
items.push({
  world: 'concept', file: 'concept-5', category: 'dogum-gunu', name: 'Rakamlı Yaş Kurabiyesi', price: 55, unit: 'adet', minQty: 12, shelfLife: '30 gün',
  description: 'Her yaş için rakam kurabiye. Renk ve sprinkle seçimi size özel.',
  bg: ['#f6f4ff', '#e2dcf7'],
  body: shadow(400, 860, 200) + cookie({ d: one, y: 500, icing: '#c8a2f0', inner: 0.88, extra: sprinkles(26, 80, 190, ['#ffcf4d', '#7cc6f0', '#9fe0b4', '#ff8fa8', '#ffffff']) }),
});
items.push({
  world: 'concept', file: 'concept-6', category: 'baby-shower', name: 'Bebek Tulumu', price: 60, unit: 'adet', minQty: 20, shelfLife: '30 gün',
  description: 'Pastel tonlarda, isim yazılabilen bebek tulumu. Baby shower ve mevlüt hediyeliği.',
  bg: ['#f2f9ff', '#d6eaf8'],
  body: shadow(400, 860, 230) + cookie({ d: onesie, y: 500, icing: '#a9d6f5', inner: 0.9, extra: `<path d="M-52 -180 Q0 -150 52 -180" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round"/>` + dots([[0, -110], [0, -60], [0, -10]], 11, '#fff') + `<text x="0" y="96" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="60" fill="#ffffff">Ela</text><path d="M-70 150 Q0 176 70 150" stroke="#fff" stroke-width="8" fill="none" stroke-dasharray="4 14" stroke-linecap="round"/>` }),
});
items.push({
  world: 'concept', file: 'concept-7', category: 'baby-shower', name: 'Ayıcık', price: 55, unit: 'adet', minQty: 20, shelfLife: '30 gün',
  description: 'Fiyonklu tatlı ayıcık. Pembe, mavi veya krem tonlarında hazırlanır.',
  bg: ['#fff7f3', '#f6e0d6'],
  body: shadow(400, 860, 230) + cookie({ d: teddy, y: 500, icing: '#f3cfa8', inner: 0.9, extra: `<circle cx="-150" cy="-150" r="22" fill="#f7b9c6"/><circle cx="150" cy="-150" r="22" fill="#f7b9c6"/><circle cx="-56" cy="-50" r="13" fill="#4a2c1c"/><circle cx="56" cy="-50" r="13" fill="#4a2c1c"/><ellipse cx="0" cy="10" rx="46" ry="34" fill="#fbe6d0"/><ellipse cx="0" cy="-2" rx="16" ry="11" fill="#4a2c1c"/><path d="M-14 22 Q0 34 14 22" stroke="#4a2c1c" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M0 118 C-70 70 -86 160 0 118 C86 70 70 160 0 118 Z" fill="#f59ab0" stroke="#d1617f" stroke-width="5"/><circle cx="0" cy="118" r="14" fill="#f59ab0" stroke="#d1617f" stroke-width="5"/>` }),
});
items.push({
  world: 'concept', file: 'concept-8', category: 'kurumsal', name: 'Logolu Kurumsal Kurabiye', price: 50, unit: 'adet', minQty: 100, shelfLife: '30 gün',
  description: 'Firmanızın logosu şeker hamuru üzerine basılır. Lansman, toplantı ve müşteri hediyeleri için.',
  bg: ['#f7f5f2', '#e6e0d8'],
  body: shadow(400, 860, 240) + cookie({ d: circle(210), y: 500, icing: '#ffffff', inner: 0.9, extra: `<circle r="150" fill="none" stroke="#d4af7a" stroke-width="6"/><circle r="128" fill="none" stroke="#d4af7a" stroke-width="2"/><text x="0" y="30" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="92" fill="#2f3a4a" letter-spacing="6">LOGO</text><text x="0" y="78" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="22" fill="#9a8466" letter-spacing="8">FİRMANIZ</text>` }),
});

/* ------------------------------------------------------------ yaz */
for (const it of items) fs.writeFileSync(path.join(OUT, `${it.file}.svg`), svg(it.body, it.bg[0], it.bg[1]));

const dataFile = path.join(ROOT, 'data', 'products.json');
if (!fs.existsSync(dataFile) || process.argv.includes('--force')) {
  const pick = (w) =>
    items
      .filter((it) => it.world === w)
      .map((it, i) => ({
        id: `${w[0]}${w === 'concept' ? 'k' : 'c'}${i + 1}`,
        name: it.name,
        price: it.price,
        unit: it.unit,
        minQty: it.minQty,
        shelfLife: it.shelfLife,
        description: it.description,
        category: it.category,
        image: `/uploads/seed/${it.file}.svg`,
        images: [`/uploads/seed/${it.file}.svg`],
      }));
  const data = {
    brand: {
      name: 'Kurabiye Atölyesi',
      tagline: 'El yapımı tereyağlı ve konsept kurabiyeler',
      whatsapp: '905000000000',
      instagram: 'kurabiyeatolyesi',
      phone: '+90 500 000 00 00',
      email: '',
    },
    categories: {
      classics: [
        { id: 'kafe', name: 'Kafe & Pastane Serisi' },
        { id: 'cay', name: 'Çay Saati' },
        { id: 'kutu', name: 'Hediye Kutuları' },
      ],
      concept: [
        { id: 'yilbasi', name: 'Yılbaşı' },
        { id: 'dogum-gunu', name: 'Doğum Günü' },
        { id: 'baby-shower', name: 'Baby Shower' },
        { id: 'kurumsal', name: 'Kurumsal & Logolu' },
      ],
    },
    classics: pick('classics'),
    concept: pick('concept'),
  };
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
  console.log('products.json yazıldı');
}
console.log(`${items.length} görsel üretildi → uploads/seed`);
