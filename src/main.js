import './style.css';
import * as THREE from 'three';
import Lenis from 'lenis';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { UI, WORLD_META, WORLD_KEYS, storage } from './ui.js';
import { loadCharacterTexture } from './core/Character.js';
import { disposeScene } from './core/utils.js';
import { Hub } from './worlds/Hub.js';
import { RequestPanel, trackArrival, REF_KEY } from './requests.js';

// stil dosyası artık yüklü: index.html'deki kritik stil içeriği gizlemeyi bıraksın
document.documentElement.classList.add('css-ready');

/*
 * Adresler:
 *   #/                       giriş adası
 *   #/klasikler              klasik lezzetler vitrini (yürüyüş)
 *   #/konsept/<ürün>         dünyayı açar, ürünün yanına ışınlar ve ürünü gösterir (paylaşılan bağlantılar)
 *   #/katalog[/<dünya>]      liste görünümünü açar
 *   #/talep[/<tür>]          talep panelini açar (siparis | numune | etkinlik)
 *   #/i/<işletme>            QR kartından gelen işletme: selamlar, talepleri o işletmeye bağlar
 *   #/instagram              Instagram biyografisindeki bağlantı (kaynak takibi)
 */
const ROUTES = { '': 'hub', 'klasikler': 'classics', 'konsept': 'concept' };
const hashFor = (key) => (WORLD_META[key] ? `#/${WORLD_META[key].slug}` : '#/');
function parseHash() {
  const parts = location.hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  if (parts[0] === 'katalog') return { catalog: true, world: ROUTES[parts[1] || ''] };
  if (parts[0] === 'talep') return { req: parts[1] || 'siparis' };
  if (parts[0] === 'i' && parts[1]) return { venue: parts[1].toLowerCase() };
  if (parts[0] === 'instagram') return { source: 'instagram' };
  const key = ROUTES[parts[0] || ''] || 'hub';
  return { key, product: key !== 'hub' ? parts[1] : undefined };
}
const splitRef = (s) => {
  const k = s.indexOf(':');
  return [s.slice(0, k), s.slice(k + 1)];
};

const ui = new UI();
const req = new RequestPanel(ui);
const canvas = document.getElementById('scene');
const spacer = document.getElementById('scroll-space');

// WebGL yoksa (çok eski cihaz, kapalı donanım hızlandırma) site salt liste olarak çalışır
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  console.warn('3B açılamadı, liste görünümüne geçiliyor.', err);
}

const firstVisit = !storage.get('fg-visited');
storage.set('fg-visited', '1');

const lenis = new Lenis({ lerp: 0.075, wheelMultiplier: 0.85, touchMultiplier: 1.4, smoothWheel: true });
const ctx = { renderer, envMap: null, ui, lenis, charTex: null, data: null };

if (renderer) {
  renderer.setPixelRatio(Math.max(0.75, Math.min(devicePixelRatio, 1.75, Math.sqrt(3.0e6 / (innerWidth * innerHeight)))));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (import.meta.env.DEV) window.__renderer = renderer; // performans ölçümü için (sadece geliştirme)
  const pmrem = new THREE.PMREMGenerator(renderer);
  ctx.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  ctx.envMap.userData.shared = true;
}

let world = null;
let worldKey = null;
let transitioning = false;
let walkToProduct = null;
let pending = null; // dünya açılınca gidilecek ürün { id, open }
const timer = new THREE.Timer();
let elapsed = 0;

/* ---------------------------------------------------------- dünyalar */
async function createWorld(key) {
  if (key === 'hub') return new Hub(ctx);
  if (key === 'classics') {
    const { ClassicsWorld } = await import('./worlds/ClassicsWorld.js');
    return new ClassicsWorld(ctx, ctx.data.classics, ctx.data.categories?.classics || []);
  }
  const { ConceptWorld } = await import('./worlds/ConceptWorld.js');
  return new ConceptWorld(ctx, ctx.data.concept, ctx.data.categories?.concept || []);
}

async function show(key, { first = false } = {}) {
  if (transitioning || key === worldKey) return;
  transitioning = true;
  if (!first) await ui.curtainIn(key === 'hub' ? 'hub' : WORLD_META[key].theme);
  ui.closeModal();
  ui.closeCatalog();
  req.close();

  const next = await createWorld(key);
  await next.init();

  if (world) disposeScene(world.scene);
  world = next;
  worldKey = key;
  resetQuality();

  // kaydırma alanı
  if (key === 'hub') {
    spacer.style.height = '100vh';
    lenis.scrollTo(0, { immediate: true, force: true });
    lenis.stop();
    ui.showHub({ quick: !firstVisit });
  } else {
    spacer.style.height = `${world.scrollScreens * 100}vh`;
    lenis.resize();
    lenis.scrollTo(0, { immediate: true, force: true });
    lenis.start();
    // Uzak hedeflere de sakin bir yürüyüşle gidilsin: süre mesafeyle artar
    const walkTo = (p) => {
      const target = p * lenis.limit;
      const d = Math.abs(target - lenis.scroll) / innerHeight;
      lenis.scrollTo(target, { duration: Math.min(2 + d * 0.35, 6), easing: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) });
    };
    walkToProduct = (i) => walkTo(world.progressForProduct(i));
    ui.showWorld(key, world.products, walkToProduct, {
      gates: world.gates,
      onCategory: (g) => walkTo(world.progressForCategory(g)),
    });
    jumpToPending();
  }

  // Isınma: perde/yükleme ekranı kapalıyken sahnenin TAMAMINI bir kez çiz.
  // Gizli ve ekran dışı nesneler dahil tüm shader'lar derlenir, tüm geometri ve dokular GPU'ya yüklenir;
  // böylece yürürken ilk kez görünen bir şey kareyi dondurmaz.
  const saved = [];
  world.scene.traverse((o) => {
    saved.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  renderer.compile(world.scene, world.camera);
  renderer.render(world.scene, world.camera);
  for (const [o, v, f] of saved) {
    o.visible = v;
    o.frustumCulled = f;
  }
  // Tüm dokuları (ürün görselleri, tabelalar) şimdi GPU'ya yükle: ekrana ilk girdiklerinde takılma olmasın
  world.scene.traverse((o) => {
    for (const m of [].concat(o.material || [])) {
      for (const k of ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]);
    }
  });
  world.update(0.016, elapsed, progressNow());
  renderer.render(world.scene, world.camera);

  quality.hold = 2;
  if (first) {
    ui.setLoad(1, 'Hazır!');
    ui.hideLoader();
  } else {
    await ui.curtainOut();
  }
  transitioning = false;
  if (pending?.open) {
    const { id } = pending;
    pending = null;
    setTimeout(() => ui.openModal(worldKey, id), 450);
  }
}

/** Paylaşılan bağlantı veya başka dünyadan "Bahçede gör": kız doğrudan ürünün yanında başlar */
function jumpToPending() {
  if (!pending || !world?.products) return;
  const i = world.products.findIndex((p) => p.id === pending.id);
  if (i < 0) return (pending = null);
  lenis.scrollTo(world.progressForProduct(i) * lenis.limit, { immediate: true, force: true });
  if (!pending.open) pending = null;
  if (location.hash !== hashFor(worldKey)) history.replaceState(null, '', hashFor(worldKey));
}
const progressNow = () => (worldKey === 'hub' ? 0 : lenis.limit > 0 ? lenis.scroll / lenis.limit : 0);

function go(key) {
  const hash = hashFor(key);
  if (location.hash !== hash) location.hash = hash;
  else show(key);
}

/** QR / Instagram girişleri: kaydet, selamla, adayı aç */
async function arrival(r) {
  const params = new URLSearchParams(location.search);
  const source = r.source || params.get('utm_source')?.toLowerCase().replace(/[^a-z0-9-]/g, '') || (r.venue ? 'qr' : '');
  const venue = await trackArrival({ venueSlug: r.venue || params.get('ref'), source });
  if (venue) showVenue(venue);
}
function showVenue(v) {
  const b = document.getElementById('venue-banner');
  document.getElementById('venue-name').textContent = v.name;
  document.getElementById('hub-kicker').textContent = `Hoş geldiniz, ${v.name}`;
  b.hidden = false;
  gsap.fromTo(b, { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, delay: 1.2, ease: 'power3.out' });
  b.querySelector('.vb-close').onclick = () => gsap.to(b, { y: 20, autoAlpha: 0, duration: 0.3, onComplete: () => (b.hidden = true) });
}

async function route() {
  const r = parseHash();
  if (r.venue || r.source) {
    await arrival(r);
    history.replaceState(null, '', hashFor(worldKey || 'hub'));
    if (!worldKey) await show('hub', { first: true });
    return;
  }
  if (r.req) {
    if (!worldKey) await show('hub', { first: true });
    history.replaceState(null, '', hashFor(worldKey));
    req.open(r.req);
    return;
  }
  if (r.catalog) {
    if (!worldKey) await show('hub', { first: true });
    history.replaceState(null, '', hashFor(worldKey));
    ui.openCatalog({ world: r.world, focus: true });
    return;
  }
  if (r.product) pending = { id: r.product, open: true };
  if (r.key === worldKey) {
    jumpToPending();
    if (pending) {
      const { id } = pending;
      pending = null;
      ui.openModal(worldKey, id);
    }
    return;
  }
  await show(r.key, { first: !worldKey });
}
addEventListener('hashchange', () => (renderer ? route() : liteRoute()));

/* ---------------------------------------------------------- etkileşim */
addEventListener('pointermove', (e) => {
  if (!world) return;
  world.setPointer((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (e.target === canvas) {
    const hit = worldKey === 'hub' ? world.hovered : world.hovered >= 0 ? world.hovered : null;
    canvas.style.cursor = hit != null && hit !== -1 ? 'pointer' : '';
  }
});

canvas.addEventListener('click', async (e) => {
  if (!world || transitioning) return;
  world.setPointer((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (worldKey === 'hub') {
    const key = world.pick();
    if (key) enterPortal(key);
  } else {
    const i = world.pick();
    if (i >= 0) ui.openModal(worldKey, world.products[i].id);
  }
});

async function enterPortal(key) {
  if (transitioning || worldKey !== 'hub' || world.busy) return;
  storage.set('fg-pref', 'explore');
  ui.closeModal();
  ui.closeCatalog();
  gsap.to('#hub-ui', { autoAlpha: 0, duration: 0.6, ease: 'power2.out' });
  await world.enter(key);
  go(key);
}

document.addEventListener('click', (e) => {
  const portal = e.target.closest('[data-portal]');
  if (portal) {
    e.preventDefault();
    if (worldKey === 'hub') enterPortal(portal.dataset.portal);
    else go(portal.dataset.portal);
  }
  if (e.target.closest('[data-catalog]')) {
    if (worldKey === 'hub') storage.set('fg-pref', 'list');
    ui.openCatalog({ world: worldKey, focus: true });
    return;
  }
  const walk = e.target.closest('[data-walk]');
  if (walk) {
    const [w, id] = splitRef(walk.dataset.walk);
    ui.closeModal();
    ui.closeCatalog();
    if (w === worldKey) {
      // katalogdan seçilen ürüne kız yürüyerek gider
      const i = world.products.findIndex((p) => p.id === id);
      if (i >= 0) setTimeout(() => walkToProduct?.(i), 350);
    } else {
      pending = { id, open: false };
      if (worldKey === 'hub') enterPortal(w);
      else go(w);
    }
    return;
  }
  const rq = e.target.closest('[data-req]');
  if (rq) {
    ui.closeModal();
    req.open(rq.dataset.req);
    return;
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    req.add(...splitRef(add.dataset.add));
    return;
  }
  const sample = e.target.closest('[data-sample]') || e.target.closest('[data-event]');
  if (sample) {
    const isEvent = !!sample.dataset.event;
    req.add(...splitRef(sample.dataset.sample || sample.dataset.event), { silent: true });
    ui.closeModal();
    req.open(isEvent ? 'etkinlik' : 'numune');
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) ui.openModal(...splitRef(open.dataset.open));
  if (e.target.closest('#back-btn')) go('hub');
  if (e.target.closest('[data-top]')) lenis.scrollTo(0, { duration: 2.5 });
});

ui.onOverlay = (open) => (open ? lenis.stop() : worldKey && worldKey !== 'hub' && lenis.start());

addEventListener('resize', () => {
  quality.max = maxDpr();
  if (quality.dpr > quality.max) {
    quality.dpr = quality.max;
    renderer?.setPixelRatio(quality.dpr);
  }
  renderer?.setSize(innerWidth, innerHeight);
  world?.resize();
  lenis.resize();
});

/* ---------------------------------------------------------- döngü */
/**
 * Uyarlanabilir çözünürlük: kare hızı düşerse piksel oranını kademeli indirir,
 * cihaz rahatlayınca geri yükseltir. Takılma yerine hafifçe daha yumuşak görüntü.
 * En düşük ayarda bile zorlanan cihaza bir kez liste görünümü önerilir.
 */
// Piksel bütçesi: dev monitörlerde çizilen piksel sayısı sınırlanır (fark edilmez, akıcılık çok artar)
const PIXEL_BUDGET = 3.0e6;
// Giriş tek bir görsel çizdiği için ucuz: orada her zaman ekranın gerçek çözünürlüğü (keskin illüstrasyon)
const maxDpr = () =>
  worldKey === 'hub' ? Math.min(devicePixelRatio, 2) : Math.max(0.75, Math.min(devicePixelRatio, 1.75, Math.sqrt(PIXEL_BUDGET / (innerWidth * innerHeight))));
function resetQuality() {
  quality.max = quality.dpr = maxDpr();
  quality.hold = 2;
  quality.good = quality.bad = 0;
  renderer?.setPixelRatio(quality.dpr);
}
const quality = { max: maxDpr(), min: 0.75, dpr: maxDpr(), t: 0, n: 0, good: 0, bad: 0, hold: 2, suggested: false };
function adaptQuality(rawDt) {
  if (transitioning) return;
  // sahne yeni açıldıysa (doku yükleme, shader derleme) ölçme
  if (quality.hold > 0) {
    quality.hold -= rawDt;
    quality.t = quality.n = 0;
    return;
  }
  quality.t += rawDt;
  quality.n++;
  if (quality.t < 1) return;
  const fps = quality.n / quality.t;
  quality.t = quality.n = 0;
  let next = quality.dpr;
  if (fps < 50 && quality.dpr > quality.min) {
    next = Math.max(quality.min, quality.dpr - 0.25);
    quality.good = 0;
  } else if (fps > 58) {
    if (++quality.good >= 4 && quality.dpr < quality.max) {
      next = Math.min(quality.max, quality.dpr + 0.25);
      quality.good = 0;
    }
  } else quality.good = 0;
  if (next !== quality.dpr) {
    quality.dpr = next;
    renderer.setPixelRatio(next);
  }

  if (fps < 30 && quality.dpr <= quality.min) {
    if (++quality.bad >= 3 && !quality.suggested && !ui.catalogOpen) {
      quality.suggested = true;
      ui.toast('Cihazınız 3B görünümde zorlanıyor gibi. Ürünlere listeden daha hızlı ulaşabilirsiniz.', {
        action: 'Listeyi aç',
        onAction: () => ui.openCatalog({ world: worldKey }),
        ms: 10000,
      });
    }
  } else quality.bad = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  lenis.raf(now);
  timer.update(now);
  const rawDt = timer.getDelta();
  const dt = Math.min(rawDt, 1 / 20);
  elapsed += dt;
  if (!world) return;
  if (document.hidden) return;
  // katalog açıkken arkadaki sahne donar: pil ve işlemci boşa harcanmaz
  if ((ui.catalogOpen || ui.reqOpen) && !transitioning) {
    quality.hold = 1;
    return;
  }
  adaptQuality(rawDt);

  const progress = progressNow();
  world.update(dt, elapsed, progress);
  renderer.render(world.scene, world.camera);

  if (worldKey === 'hub') {
    for (const k of ['concept', 'classics']) ui.placePortalLabel(k, world.portalScreenPos(k), world.highlight === k);
  } else {
    ui.updateWorld({ progress, active: world.active, activeCategory: world.activeCategory, labelPos: world.activeScreenPos() });
  }
}

/* ---------------------------------------------------------- başlat */
async function loadData() {
  // statik önizlemede (GitHub Pages) ürünler derlemede üretilen dosyadan okunur
  const r = await fetch(import.meta.env.VITE_STATIC ? `${import.meta.env.BASE_URL}api/products.json` : '/api/products');
  if (!r.ok) throw new Error('Ürünler yüklenemedi');
  return r.json();
}

/** 3B açılamadığında: yalnızca katalog ve ürün penceresi */
function liteRoute() {
  const r = parseHash();
  const w = r.world || r.key;
  ui.openCatalog({ world: WORLD_KEYS.includes(w) ? w : 'classics' });
  if (r.product) ui.openModal(w, r.product);
}
async function bootLite() {
  ui.lite = true;
  document.body.dataset.view = 'lite';
  const data = await loadData();
  ctx.data = data;
  ui.setBrand(data.brand);
  ui.setData(data);
  ui.setLoad(1, 'Hazır!');
  ui.hideLoader();
  const r = parseHash();
  if (r.venue || r.source) await arrival(r);
  liteRoute();
}

/** Sitede kullanılan tüm yazı tipi kesimlerini önceden indir: başlık sonradan değişip kaymasın (en fazla 4 sn bekle) */
function loadFonts() {
  const faces = [
    'italic 500 40px Fraunces',
    'italic 600 40px Fraunces',
    '600 40px Fraunces',
    '400 16px Nunito',
    '600 16px Nunito',
    '700 16px Nunito',
    '800 16px Nunito',
  ];
  const all = Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready);
  return Promise.race([all, new Promise((r) => setTimeout(r, 4000))]);
}

async function boot() {
  try {
    if (!renderer) return await bootLite();
    ui.setLoad(0.1, 'Fırın ısınıyor…');
    const [data, tex] = await Promise.all([loadData(), loadCharacterTexture(renderer), loadFonts()]);
    ctx.data = data;
    ctx.charTex = tex;
    ui.setBrand(data.brand);
    ui.setData(data);
    ui.setLoad(0.55, 'Kurabiyeler süsleniyor…');
    requestAnimationFrame(frame);
    const r = parseHash();
    if (!r.venue) {
      // daha önce QR ile gelmiş işletmeyi hatırla
      try {
        const v = JSON.parse(storage.get(REF_KEY));
        if (v?.name) showVenue(v);
      } catch {}
      if (new URLSearchParams(location.search).has('utm_source') || new URLSearchParams(location.search).has('ref')) arrival({});
    }
    await route();
    // daha önce listeyi tercih eden ziyaretçi doğrudan listeyle karşılanır
    if (!r.catalog && !r.req && !r.venue && worldKey === 'hub' && storage.get('fg-pref') === 'list') setTimeout(() => ui.openCatalog({}), 900);
  } catch (err) {
    console.error(err);
    ui.setLoad(1, 'Bir şeyler ters gitti, lütfen sayfayı yenileyin.');
  }
}
boot();
