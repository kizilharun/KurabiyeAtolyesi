// Kurabiye Atölyesi — deneyim sunucusu
// - /api/products        : ürün listesini döner (herkese açık)
// - /api/products (POST/PUT/DELETE) : admin şifresi ile ürün ekleme/düzenleme/silme
// - /api/requests (POST) : müşteri talebi (numune / sipariş / etkinlik teklifi) — herkese açık
// - /api/requests (GET/PUT/DELETE), /api/venues : admin talep kutusu ve işletme (QR) yönetimi
// - /uploads/*           : yüklenen ürün görselleri
// Geliştirmede Vite middleware olarak çalışır (npm run dev), üretimde dist/ klasörünü sunar (npm start).
import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'data', 'products.json');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const REQ_DIR = path.join(UPLOAD_DIR, 'requests');
const REQUESTS_FILE = path.join(ROOT, 'data', 'requests.json');
const VENUES_FILE = path.join(ROOT, 'data', 'venues.json');
const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT || 5173);
// Yönetim şifresi ortam değişkeninden gelir. Yalnızca yerel geliştirmede (--dev) yedek şifre vardır;
// canlıda ADMIN_PASSWORD yoksa yönetim paneli tamamen kapalı kalır.
const DEV_PASSWORD = process.env.DEV_ADMIN_PASSWORD || '123456';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (DEV ? DEV_PASSWORD : '');

if (!process.env.ADMIN_PASSWORD) {
  console.warn(DEV ? '⚠  Geliştirme modu: yerel yönetim şifresi kullanılıyor (ADMIN_PASSWORD ile değiştirebilirsiniz)' : '⚠  ADMIN_PASSWORD tanımlı değil: yönetim paneli kapalı');
}

fssync.mkdirSync(REQ_DIR, { recursive: true });

const readData = async () => JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
let writing = Promise.resolve();
const writeData = (data) => {
  // Eşzamanlı yazımları sıraya al, atomik yaz
  writing = writing.then(async () => {
    const tmp = DATA_FILE + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmp, DATA_FILE);
  });
  return writing;
};

/** Küçük JSON deposu: dosya yoksa varsayılanla başlar, yazımlar sıraya alınır */
function jsonStore(file, empty) {
  let queue = Promise.resolve();
  return {
    read: async () => {
      try {
        return JSON.parse(await fs.readFile(file, 'utf8'));
      } catch {
        return structuredClone(empty);
      }
    },
    write: (data) => {
      queue = queue.then(async () => {
        await fs.writeFile(file + '.tmp', JSON.stringify(data, null, 2), 'utf8');
        await fs.rename(file + '.tmp', file);
      });
      return queue;
    },
  };
}
const requestsDb = jsonStore(REQUESTS_FILE, { requests: [] });
const venuesDb = jsonStore(VENUES_FILE, { venues: [], sources: {} });

const WORLDS = ['classics', 'concept'];
const MAX_IMAGES = 8;
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ALLOWED[file.mimetype]}`),
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, Boolean(ALLOWED[file.mimetype])),
});

const app = express();
app.set('trust proxy', 'loopback'); // nginx vb. ters vekil arkasında gerçek ziyaretçi IP'si
app.use(express.json());

const auth = (req, res, next) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'Yönetim paneli kapalı: sunucuda ADMIN_PASSWORD ayarlanmamış' });
  const given = Buffer.from(String(req.get('x-admin-password') || ''));
  const real = Buffer.from(ADMIN_PASSWORD);
  if (given.length === real.length && crypto.timingSafeEqual(given, real)) return next();
  res.status(401).json({ error: 'Şifre hatalı' });
};

/* ---------------------------------------------------------- kategoriler */
const DEFAULT_CATEGORIES = {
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
};
// Örnek ürünlerin başlangıç kategorileri
const SEED_CATEGORY = {
  cc1: 'kafe', cc2: 'kafe', cc3: 'kafe', cc4: 'cay', cc5: 'cay', cc6: 'cay', cc7: 'kutu', cc8: 'kafe',
  ck1: 'yilbasi', ck2: 'yilbasi', ck3: 'yilbasi', ck4: 'dogum-gunu', ck5: 'dogum-gunu', ck6: 'baby-shower', ck7: 'baby-shower', ck8: 'kurumsal',
};

/** Eski veri dosyalarını kategori yapısına taşır; ürünü olmayan geçersiz kategori bırakmaz */
function normalize(data) {
  let changed = false;
  data.categories ||= {};
  for (const w of WORLDS) {
    if (!Array.isArray(data.categories[w]) || !data.categories[w].length) {
      data.categories[w] = structuredClone(DEFAULT_CATEGORIES[w]);
      changed = true;
    }
    for (const c of data.categories[w]) {
      if ('emoji' in c) {
        delete c.emoji; // simgeler kaldırıldı
        changed = true;
      }
    }
    const ids = new Set(data.categories[w].map((c) => c.id));
    for (const p of data[w]) {
      // tek fotoğraftan çoklu fotoğrafa geçiş: images[0] kapaktır, image her zaman kapağı gösterir
      if (!Array.isArray(p.images) || !p.images.length) {
        p.images = p.image ? [p.image] : [];
        changed = true;
      }
      if (p.image !== p.images[0]) {
        p.image = p.images[0];
        changed = true;
      }
      if (!ids.has(p.category)) {
        p.category = ids.has(SEED_CATEGORY[p.id]) ? SEED_CATEGORY[p.id] : data.categories[w][0].id;
        changed = true;
      }
    }
  }
  return changed;
}

const slugify = (s) =>
  String(s)
    .normalize('NFC')
    .toLocaleLowerCase('tr')
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // kalan aksan işaretleri
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'kategori';

const clean = (body, data, world) => {
  const cats = data.categories[world];
  return {
    name: String(body.name || '').trim().slice(0, 80),
    price: Math.max(0, Number(body.price) || 0),
    description: String(body.description || '').trim().slice(0, 600),
    unit: String(body.unit || 'adet').trim().slice(0, 40) || 'adet',
    minQty: Math.max(0, Math.floor(Number(body.minQty) || 0)),
    shelfLife: String(body.shelfLife || '').trim().slice(0, 60),
    category: cats.some((c) => c.id === body.category) ? body.category : cats[0].id,
  };
};

const removeImage = async (img) => {
  if (!img || !img.startsWith('/uploads/') || img.startsWith('/uploads/seed/')) return;
  await fs.rm(path.join(UPLOAD_DIR, path.basename(img)), { force: true });
};

app.get('/api/products', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await readData());
});

app.post('/api/login', auth, (_req, res) => res.json({ ok: true }));

const dropFiles = (req) => Promise.all((req.files || []).map((f) => fs.rm(f.path, { force: true })));
const uploaded = (req) => (req.files || []).map((f) => `/uploads/${f.filename}`);

app.post('/api/products', auth, upload.array('images', MAX_IMAGES), async (req, res) => {
  const world = req.body.world;
  const fail = async (msg) => {
    await dropFiles(req);
    res.status(400).json({ error: msg });
  };
  if (!WORLDS.includes(world)) return fail('Geçersiz alan');
  if (!req.files?.length) return fail('En az bir fotoğraf gerekli (jpg, png, webp)');
  const data = await readData();
  const images = uploaded(req);
  const item = { id: crypto.randomUUID().slice(0, 8), ...clean(req.body, data, world), image: images[0], images };
  if (!item.name) return fail('Ürün adı gerekli');
  data[world].push(item);
  await writeData(data);
  res.json(item);
});

/**
 * Ürün güncelleme. Fotoğraflar: body.keep = mevcut fotoğraflardan kalanlar (istenen sırayla, JSON dizi),
 * yeni yüklenenler sona eklenir. Listeden çıkarılan fotoğraflar diskten silinir. İlk fotoğraf kapaktır.
 * body.coverNew = yeni yüklenenlerden birinin sırası verilirse o fotoğraf kapak yapılır.
 */
app.put('/api/products/:id', auth, upload.array('images', MAX_IMAGES), async (req, res) => {
  const data = await readData();
  for (const w of WORLDS) {
    const item = data[w].find((p) => p.id === req.params.id);
    if (!item) continue;
    const old = item.images?.length ? item.images : [item.image].filter(Boolean);
    let keep = old;
    if (req.body.keep != null) {
      try {
        const k = JSON.parse(req.body.keep);
        keep = Array.isArray(k) ? [...new Set(k.filter((u) => old.includes(u)))] : old;
      } catch {
        keep = old;
      }
    }
    let images = [...keep, ...uploaded(req)];
    const cn = Number(req.body.coverNew);
    if (req.body.coverNew != null && req.body.coverNew !== '' && cn >= 0 && cn < (req.files || []).length) {
      const cover = images[keep.length + cn];
      images = [cover, ...images.filter((u) => u !== cover)];
    }
    if (!images.length) {
      await dropFiles(req);
      return res.status(400).json({ error: 'Ürünün en az bir fotoğrafı olmalı' });
    }
    if (images.length > MAX_IMAGES) {
      await dropFiles(req);
      return res.status(400).json({ error: `En fazla ${MAX_IMAGES} fotoğraf eklenebilir` });
    }
    for (const u of old) if (!images.includes(u)) await removeImage(u);
    Object.assign(item, clean({ ...item, ...req.body }, data, w), { images, image: images[0] });
    await writeData(data);
    return res.json(item);
  }
  await dropFiles(req);
  res.status(404).json({ error: 'Ürün bulunamadı' });
});

app.post('/api/reorder', auth, async (req, res) => {
  const { world, ids } = req.body || {};
  if (!WORLDS.includes(world) || !Array.isArray(ids)) return res.status(400).json({ error: 'Geçersiz istek' });
  const data = await readData();
  const byId = new Map(data[world].map((p) => [p.id, p]));
  data[world] = [...ids.map((id) => byId.get(id)).filter(Boolean), ...data[world].filter((p) => !ids.includes(p.id))];
  await writeData(data);
  res.json({ ok: true });
});

/** Bir dünyanın kategori listesinin tamamını kaydeder (ad ve sıra). Silinen kategorinin ürünleri ilk kategoriye taşınır. */
app.put('/api/categories', auth, async (req, res) => {
  const { world, categories } = req.body || {};
  if (!WORLDS.includes(world) || !Array.isArray(categories) || !categories.length || categories.length > 30) {
    return res.status(400).json({ error: 'En az bir kategori olmalı' });
  }
  const used = new Set();
  const list = [];
  for (const c of categories) {
    const name = String(c?.name || '').trim().slice(0, 40);
    if (!name) return res.status(400).json({ error: 'Kategori adı boş olamaz' });
    let id = typeof c.id === 'string' && /^[a-z0-9-]{1,40}$/.test(c.id) ? c.id : slugify(name);
    while (used.has(id)) id += '-2';
    used.add(id);
    list.push({ id, name });
  }
  const data = await readData();
  data.categories[world] = list;
  normalize(data);
  await writeData(data);
  res.json({ categories: list, products: data[world] });
});

app.put('/api/brand', auth, async (req, res) => {
  const data = await readData();
  const b = req.body || {};
  for (const k of ['name', 'tagline', 'whatsapp', 'instagram', 'phone', 'email']) {
    if (typeof b[k] === 'string') data.brand[k] = b[k].trim().slice(0, 120);
  }
  await writeData(data);
  res.json(data.brand);
});

app.delete('/api/products/:id', auth, async (req, res) => {
  const data = await readData();
  for (const w of WORLDS) {
    const i = data[w].findIndex((p) => p.id === req.params.id);
    if (i < 0) continue;
    const [item] = data[w].splice(i, 1);
    for (const u of new Set([item.image, ...(item.images || [])])) await removeImage(u);
    await writeData(data);
    return res.json({ ok: true });
  }
  res.status(404).json({ error: 'Ürün bulunamadı' });
});

/* ---------------------------------------------------------- müşteri talepleri */
const REQUEST_TYPES = ['numune', 'siparis', 'etkinlik'];
const STATUSES = ['yeni', 'iletisim', 'numune', 'teklif', 'siparis', 'teslim', 'iptal'];
const refUpload = multer({
  storage: multer.diskStorage({
    destination: REQ_DIR,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ALLOWED[file.mimetype]}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => cb(null, Boolean(ALLOWED[file.mimetype])),
});
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const slugOk = (s) => typeof s === 'string' && /^[a-z0-9-]{1,40}$/.test(s);

// basit hız sınırı: aynı IP'den 10 dakikada en fazla 10 talep
const hits = new Map();
const rateLimited = (ip) => {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 10;
};

app.post('/api/requests', refUpload.array('photos', 4), async (req, res) => {
  const drop = () => Promise.all((req.files || []).map((f) => fs.rm(f.path, { force: true })));
  const b = req.body || {};
  if (b.website) {
    await drop();
    return res.json({ ok: true }); // bal küpü: botlara başarılı görün
  }
  if (rateLimited(req.ip)) {
    await drop();
    return res.status(429).json({ error: 'Çok fazla talep gönderildi, lütfen biraz sonra tekrar deneyin' });
  }
  const type = REQUEST_TYPES.includes(b.type) ? b.type : 'siparis';
  const name = str(b.name, 80);
  const phone = str(b.phone, 30);
  if (!name || phone.replace(/\D/g, '').length < 10) {
    await drop();
    return res.status(400).json({ error: 'Ad ve geçerli bir telefon numarası gerekli' });
  }
  let items = [];
  try {
    const parsed = JSON.parse(b.items || '[]');
    if (Array.isArray(parsed)) {
      items = parsed.slice(0, 40).map((it) => ({
        world: WORLDS.includes(it.world) ? it.world : 'classics',
        id: str(it.id, 20),
        name: str(it.name, 80),
        qty: Math.max(0, Math.min(100000, Math.floor(Number(it.qty) || 0))),
      }));
    }
  } catch {}
  const venues = await venuesDb.read();
  const venue = slugOk(b.ref) ? venues.venues.find((v) => v.slug === b.ref) : null;
  const now = new Date().toISOString();
  const item = {
    id: crypto.randomUUID().slice(0, 8),
    type,
    status: 'yeni',
    createdAt: now,
    name,
    phone,
    email: str(b.email, 120),
    business: str(b.business, 120) || venue?.name || '',
    city: str(b.city, 120),
    note: str(b.note, 1500),
    items,
    eventDate: str(b.eventDate, 20),
    quantity: str(b.quantity, 30),
    theme: str(b.theme, 120),
    colors: str(b.colors, 120),
    budget: str(b.budget, 40),
    photos: (req.files || []).map((f) => `/uploads/requests/${f.filename}`),
    ref: venue?.slug || '',
    source: str(b.source, 40),
    notes: '',
    history: [{ at: now, status: 'yeni' }],
  };
  const db = await requestsDb.read();
  db.requests.unshift(item);
  await requestsDb.write(db);
  if (venue) {
    venue.requests = (venue.requests || 0) + 1;
    await venuesDb.write(venues);
  }
  console.log(`  ✉  yeni talep: ${type} — ${name} ${item.business ? '(' + item.business + ')' : ''}`);
  res.json({ ok: true, id: item.id });
});

app.get('/api/requests', auth, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await requestsDb.read());
});

app.put('/api/requests/:id', auth, async (req, res) => {
  const db = await requestsDb.read();
  const item = db.requests.find((r) => r.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Talep bulunamadı' });
  const b = req.body || {};
  if (STATUSES.includes(b.status) && b.status !== item.status) {
    item.status = b.status;
    item.history.push({ at: new Date().toISOString(), status: b.status });
  }
  if (typeof b.notes === 'string') item.notes = b.notes.slice(0, 3000);
  await requestsDb.write(db);
  res.json(item);
});

app.delete('/api/requests/:id', auth, async (req, res) => {
  const db = await requestsDb.read();
  const i = db.requests.findIndex((r) => r.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Talep bulunamadı' });
  const [item] = db.requests.splice(i, 1);
  for (const p of item.photos || []) await fs.rm(path.join(REQ_DIR, path.basename(p)), { force: true });
  await requestsDb.write(db);
  res.json({ ok: true });
});

/* ---------------------------------------------------------- işletmeler (QR) ve kaynak takibi */
// Herkese açık: QR ile gelen işletmeyi selamlamak için sadece adı döner
app.get('/api/venue/:slug', async (req, res) => {
  const db = await venuesDb.read();
  const v = db.venues.find((x) => x.slug === req.params.slug);
  if (!v) return res.status(404).json({ error: 'Bulunamadı' });
  res.json({ slug: v.slug, name: v.name });
});

// Ziyaret sayacı: ?ref=<işletme> veya source=instagram gibi kaynaklar
app.post('/api/visit', async (req, res) => {
  const { ref, source } = req.body || {};
  const db = await venuesDb.read();
  let changed = false;
  if (slugOk(ref)) {
    const v = db.venues.find((x) => x.slug === ref);
    if (v) {
      v.visits = (v.visits || 0) + 1;
      v.lastVisit = new Date().toISOString();
      changed = true;
    }
  }
  const src = slugOk(source) ? source : null;
  if (src) {
    db.sources[src] = (db.sources[src] || 0) + 1;
    changed = true;
  }
  if (changed) await venuesDb.write(db);
  res.json({ ok: true });
});

app.get('/api/venues', auth, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await venuesDb.read());
});

const cleanVenue = (b) => ({
  name: str(b.name, 80),
  contact: str(b.contact, 80),
  phone: str(b.phone, 30),
  address: str(b.address, 200),
  note: str(b.note, 600),
});

app.post('/api/venues', auth, async (req, res) => {
  const body = cleanVenue(req.body || {});
  if (!body.name) return res.status(400).json({ error: 'İşletme adı gerekli' });
  const db = await venuesDb.read();
  let slug = slugify(req.body.slug || body.name);
  while (db.venues.some((v) => v.slug === slug)) slug = `${slug.slice(0, 36)}-${crypto.randomBytes(1).toString('hex')}`;
  const v = { slug, ...body, createdAt: new Date().toISOString(), visits: 0, requests: 0 };
  db.venues.unshift(v);
  await venuesDb.write(db);
  res.json(v);
});

app.put('/api/venues/:slug', auth, async (req, res) => {
  const db = await venuesDb.read();
  const v = db.venues.find((x) => x.slug === req.params.slug);
  if (!v) return res.status(404).json({ error: 'İşletme bulunamadı' });
  const body = cleanVenue({ ...v, ...req.body });
  if (!body.name) return res.status(400).json({ error: 'İşletme adı gerekli' });
  Object.assign(v, body);
  await venuesDb.write(db);
  res.json(v);
});

app.delete('/api/venues/:slug', auth, async (req, res) => {
  const db = await venuesDb.read();
  const i = db.venues.findIndex((x) => x.slug === req.params.slug);
  if (i < 0) return res.status(404).json({ error: 'İşletme bulunamadı' });
  db.venues.splice(i, 1);
  await venuesDb.write(db);
  res.json({ ok: true });
});

// talep fotoğrafları sadece admin tarafından görüntülenir (dosya adları tahmin edilemez)
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

// Açılışta veri dosyasını güncel şemaya taşı (mevcut ürünler korunur)
{
  const data = await readData();
  if (normalize(data)) {
    await writeData(data);
    console.log('  products.json kategori yapısına taşındı');
  }
}

app.use((err, _req, res, _next) => {
  console.error(err);
  const known = { LIMIT_FILE_SIZE: [413, 'Fotoğraflardan biri çok büyük (en fazla 8-12MB)'], LIMIT_UNEXPECTED_FILE: [400, 'Fotoğraf sayısı sınırı aşıldı'], LIMIT_FILE_COUNT: [400, 'Fotoğraf sayısı sınırı aşıldı'] };
  const [status, msg] = known[err.code] || [500, 'Sunucu hatası'];
  res.status(status).json({ error: msg });
});

if (DEV) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'mpa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(ROOT, 'dist'), { maxAge: '1h' }));
}

app.listen(PORT, () => {
  console.log(`\n  Kurabiye Atölyesi →  http://localhost:${PORT}`);
  console.log(`  Yönetim paneli    →  http://localhost:${PORT}/admin.html\n`);
});
