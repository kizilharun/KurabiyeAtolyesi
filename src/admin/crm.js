import QRCode from 'qrcode';

/**
 * Talep kutusu (numune / sipariş / etkinlik) ve işletmeler (QR kartları).
 */
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const JSON_H = { 'Content-Type': 'application/json' };

const TYPE = { numune: 'Numune', siparis: 'Sipariş', etkinlik: 'Etkinlik' };
const STATUS = {
  yeni: 'Yeni',
  iletisim: 'İletişime geçildi',
  numune: 'Numune bırakıldı',
  teklif: 'Teklif verildi',
  siparis: 'Sipariş alındı',
  teslim: 'Teslim edildi',
  iptal: 'İptal / olumsuz',
};
const CLOSED = new Set(['teslim', 'iptal']);
const FOLLOW_DAYS = 5;
const DAY = 864e5;

let api;
let getData;
let requests = [];
let venueDb = { venues: [], sources: {} };
let filter = 'open';
let query = '';
let editingVenue = null;
let started = false;

const ago = (iso) => {
  const d = (Date.now() - new Date(iso)) / 1000;
  if (d < 60) return 'az önce';
  if (d < 3600) return `${Math.floor(d / 60)} dk önce`;
  if (d < 86400) return `${Math.floor(d / 3600)} saat önce`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR');
};
const dateTr = (s) => (s ? new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const lastChange = (r) => new Date(r.history?.at(-1)?.at || r.createdAt).getTime();
/** Numune bırakıldıysa 5 gün sonra dönüş için hatırlat */
const needsFollow = (r) => r.status === 'numune' && Date.now() - lastChange(r) > FOLLOW_DAYS * DAY;
const waNumber = (p) => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '9' + d;
  else if (d.length === 10) d = '90' + d;
  return d;
};
const venueLink = (slug) => `${location.origin}/#/i/${encodeURIComponent(slug)}`;

export function initCrm(deps) {
  api = deps.api;
  getData = deps.data;
  if (started) return;
  started = true;
  bind();
  loadRequests();
  loadVenues();
  setInterval(() => document.visibilityState === 'visible' && loadRequests(), 60000);
}
export function showCrm(view) {
  if (view === 'requests') loadRequests();
  else loadVenues();
}

/* ============================================================ TALEPLER */
async function loadRequests() {
  try {
    requests = (await api('/api/requests')).requests;
    renderRequests();
  } catch (err) {
    $('#req-list').innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

function matches(r) {
  if (filter === 'open' && CLOSED.has(r.status)) return false;
  if (filter === 'done' && !CLOSED.has(r.status)) return false;
  if (filter === 'yeni' && r.status !== 'yeni') return false;
  if (TYPE[filter] && r.type !== filter) return false;
  if (query) {
    const hay = `${r.name} ${r.business} ${r.phone} ${r.email} ${r.city} ${r.note} ${r.theme}`.toLocaleLowerCase('tr');
    if (!hay.includes(query)) return false;
  }
  return true;
}

function renderRequests() {
  const n = requests.filter((r) => r.status === 'yeni').length;
  const badge = $('#new-count');
  badge.textContent = n;
  badge.hidden = !n;
  document.title = n ? `(${n}) Yönetim Paneli` : 'Yönetim Paneli';

  const month = new Date().toISOString().slice(0, 7);
  const follow = requests.filter(needsFollow).length;
  const stat = (v, l, cls = '') => `<div class="stat ${cls}"><b>${v}</b><span>${l}</span></div>`;
  $('#req-stats').innerHTML =
    stat(n, 'yeni talep', n ? 'hot' : '') +
    stat(follow, `dönüş bekleyen numune (${FOLLOW_DAYS}+ gün)`, follow ? 'warn' : '') +
    stat(requests.filter((r) => !CLOSED.has(r.status)).length, 'açık talep') +
    stat(requests.filter((r) => r.createdAt.startsWith(month)).length, 'bu ay gelen') +
    stat(requests.filter((r) => r.status === 'siparis' || r.status === 'teslim').length, 'siparişe dönen');

  const list = requests.filter(matches).sort((a, b) => needsFollow(b) - needsFollow(a) || (b.status === 'yeni') - (a.status === 'yeni'));
  $('#req-list').innerHTML = list.length
    ? list.map(reqCard).join('')
    : `<p class="empty">${requests.length ? 'Bu filtrede talep yok.' : 'Henüz talep yok. Sitedeki “Numune iste”, “Sipariş ver” ve “Etkinlik teklifi al” formlarından gelen talepler burada görünür.'}</p>`;
}

function reqCard(r) {
  const venue = r.ref ? venueDb.venues.find((v) => v.slug === r.ref) : null;
  const first = r.name.split(' ')[0];
  const waText =
    r.type === 'numune'
      ? `Merhaba ${first}, Kurabiye Atölyesi'nden yazıyoruz. Numune talebiniz için teşekkürler! Sizi ziyaret etmek için uygun bir gün/saat var mı?`
      : r.type === 'etkinlik'
        ? `Merhaba ${first}, Kurabiye Atölyesi'nden yazıyoruz. ${r.eventDate ? dateTr(r.eventDate) + ' tarihli ' : ''}etkinliğiniz için teklifimizi hazırlıyoruz.`
        : `Merhaba ${first}, Kurabiye Atölyesi'nden yazıyoruz. Siparişiniz bize ulaştı, detayları netleştirmek isteriz.`;
  const items = r.items?.length
    ? `<ul class="r-items">${r.items.map((it) => `<li>${esc(it.name)}${it.qty ? ` <b>× ${it.qty}</b>` : ''}</li>`).join('')}</ul>`
    : '';
  const ev =
    r.type === 'etkinlik'
      ? `<dl class="r-event">
          ${r.theme ? `<div><dt>Tür</dt><dd>${esc(r.theme)}</dd></div>` : ''}
          ${r.eventDate ? `<div><dt>Tarih</dt><dd>${dateTr(r.eventDate)}</dd></div>` : ''}
          ${r.quantity ? `<div><dt>Adet</dt><dd>${esc(r.quantity)}</dd></div>` : ''}
          ${r.budget ? `<div><dt>Bütçe</dt><dd>${esc(r.budget)}</dd></div>` : ''}
          ${r.colors ? `<div class="wide"><dt>Renk / tema</dt><dd>${esc(r.colors)}</dd></div>` : ''}
        </dl>`
      : '';
  const photos = r.photos?.length ? `<div class="r-photos">${r.photos.map((u) => `<a href="${esc(u)}" target="_blank"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : '';
  return `
    <article class="card r-card t-${r.type} s-${r.status}${needsFollow(r) ? ' follow' : ''}" data-id="${esc(r.id)}">
      <header class="r-head">
        <span class="r-type">${TYPE[r.type] || r.type}</span>
        ${r.status === 'yeni' ? '<span class="r-new">Yeni</span>' : ''}
        ${needsFollow(r) ? `<span class="r-follow">Dönüş zamanı · ${Math.floor((Date.now() - lastChange(r)) / DAY)} gün oldu</span>` : ''}
        <span class="r-time" title="${new Date(r.createdAt).toLocaleString('tr-TR')}">${ago(r.createdAt)}</span>
      </header>
      <div class="r-main">
        <div class="r-who">
          <h3>${esc(r.business || r.name)}</h3>
          ${r.business ? `<p>${esc(r.name)}</p>` : ''}
          <p class="r-contact">
            <a href="tel:${esc(r.phone.replace(/\s/g, ''))}">${esc(r.phone)}</a>
            ${r.email ? ` · <a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ''}
            ${r.city ? ` · ${esc(r.city)}` : ''}
          </p>
          <p class="r-src">
            ${venue ? `<span class="chip">QR: ${esc(venue.name)}</span>` : r.ref ? `<span class="chip">QR: ${esc(r.ref)}</span>` : ''}
            ${r.source ? `<span class="chip">Kaynak: ${esc(r.source)}</span>` : ''}
          </p>
        </div>
        <div class="r-what">
          ${items}${ev}
          ${r.note ? `<p class="r-note">“${esc(r.note)}”</p>` : ''}
          ${photos}
        </div>
      </div>
      <footer class="r-foot">
        <label class="r-status">Durum
          <select data-status>${Object.entries(STATUS)
            .map(([k, v]) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${v}</option>`)
            .join('')}</select>
        </label>
        <textarea data-notes rows="1" placeholder="Kendi notunuz (sadece siz görürsünüz)">${esc(r.notes)}</textarea>
        <a class="btn primary sm" target="_blank" rel="noopener" href="https://wa.me/${waNumber(r.phone)}?text=${encodeURIComponent(waText)}">WhatsApp'tan yaz</a>
        <button class="btn danger sm" data-del-req>Sil</button>
      </footer>
      ${r.history?.length > 1 ? `<p class="r-hist">${r.history.map((h) => `${STATUS[h.status] || h.status} <small>${new Date(h.at).toLocaleDateString('tr-TR')}</small>`).join(' → ')}</p>` : ''}
    </article>`;
}

async function updateReq(id, body) {
  const updated = await api(`/api/requests/${encodeURIComponent(id)}`, { method: 'PUT', headers: JSON_H, body: JSON.stringify(body) });
  const i = requests.findIndex((r) => r.id === id);
  if (i >= 0) requests[i] = updated;
  return updated;
}

/* ============================================================ İŞLETMELER */
async function loadVenues() {
  try {
    venueDb = await api('/api/venues');
    if (requests.length) renderRequests();
    renderVenues();
  } catch (err) {
    $('#venue-list').innerHTML = `<p class="empty">${esc(err.message)}</p>`;
  }
}

async function renderVenues() {
  const src = venueDb.sources || {};
  const igLink = `${location.origin}/#/instagram`;
  const names = { instagram: 'Instagram', qr: 'QR kartları' };
  const rows = Object.entries(src).sort((a, b) => b[1] - a[1]);
  $('#src-card').innerHTML = `
    <div>
      <h2>Instagram bağlantısı</h2>
      <p class="muted">Instagram profilinizdeki “bağlantı” alanına bunu koyun. Buradan gelen ziyaret ve talepler “instagram” kaynağıyla işaretlenir.</p>
      <div class="copy-row"><code>${esc(igLink)}</code><button class="btn ghost sm" data-copy="${esc(igLink)}">Kopyala</button></div>
    </div>
    <div class="src-stats">
      <h3>Ziyaret kaynakları</h3>
      ${rows.length ? rows.map(([k, v]) => `<p><span>${esc(names[k] || k)}</span><b>${v}</b></p>`).join('') : '<p class="muted">Henüz kayıt yok</p>'}
    </div>`;

  const list = venueDb.venues;
  $('#venue-list').innerHTML = list.length
    ? list
        .map(
          (v) => `
      <article class="card v-card" data-slug="${esc(v.slug)}">
        <canvas class="v-qr" width="148" height="148"></canvas>
        <div class="v-body">
          <h3>${esc(v.name)}</h3>
          <p class="muted">${[v.contact, v.phone, v.address].filter(Boolean).map(esc).join(' · ')}</p>
          ${v.note ? `<p class="v-note">${esc(v.note)}</p>` : ''}
          <p class="v-stats"><span><b>${v.visits || 0}</b> ziyaret</span><span><b>${v.requests || 0}</b> talep</span>${v.lastVisit ? `<span>son: ${ago(v.lastVisit)}</span>` : ''}</p>
          <div class="copy-row"><code>${esc(venueLink(v.slug))}</code></div>
          <div class="v-actions">
            <button class="btn primary sm" data-print>QR kartını yazdır</button>
            <button class="btn ghost sm" data-copy="${esc(venueLink(v.slug))}">Linki kopyala</button>
            <button class="btn ghost sm" data-edit-venue>Düzenle</button>
            <button class="btn danger sm" data-del-venue>Sil</button>
          </div>
        </div>
      </article>`,
        )
        .join('')
    : `<p class="empty">Henüz işletme yok. Numune bıraktığınız ilk kafeyi yukarıdan ekleyin; ona özel QR kartını yazdırıp numuneyle birlikte bırakabilirsiniz.</p>`;
  for (const el of document.querySelectorAll('.v-card')) {
    QRCode.toCanvas(el.querySelector('canvas'), venueLink(el.dataset.slug), { width: 148, margin: 1, color: { dark: '#4a2c22', light: '#ffffff' } });
  }
}

async function printCard(v) {
  const brand = getData().brand || {};
  const url = venueLink(v.slug);
  const qr = await QRCode.toDataURL(url, { width: 600, margin: 1, color: { dark: '#4a2c22', light: '#ffffff' } });
  const w = open('', '_blank');
  if (!w) return alert('Açılır pencereye izin verin');
  w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(v.name)} — QR kartı</title>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@1,500&family=Nunito:wght@600;800&display=swap" rel="stylesheet">
  <style>
    @page { size: A6; margin: 0 }
    body { margin: 0; font-family: Nunito, sans-serif; color: #4a2c22; display: grid; place-items: center; min-height: 100vh; background: #f4ece4 }
    .card { width: 105mm; height: 148mm; box-sizing: border-box; padding: 12mm 10mm; background: #fffaf3; border-radius: 6mm; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: space-between }
    .k { font-weight: 800; font-size: 9pt; letter-spacing: .2em; text-transform: uppercase; color: #c0803d }
    h1 { font-family: Fraunces, serif; font-style: italic; font-weight: 500; font-size: 24pt; margin: 2mm 0 0; line-height: 1 }
    .for { margin: 3mm 0 0; font-size: 11pt }
    .for b { font-family: Fraunces, serif; font-style: italic; font-size: 14pt }
    img { width: 56mm; height: 56mm; padding: 3mm; background: #fff; border-radius: 4mm; box-shadow: 0 2mm 6mm rgba(74,44,34,.12) }
    .steps { font-size: 9.5pt; line-height: 1.5; margin: 0 }
    .foot { font-size: 8.5pt; color: #8b6a5a }
    @media print { body { background: none } .card { border-radius: 0 } }
  </style></head><body>
  <div class="card">
    <div><div class="k">Tadım numunesi</div><h1>${esc(brand.name || 'Kurabiye Atölyesi')}</h1><p class="for">Afiyet olsun, <b>${esc(v.name)}</b></p></div>
    <img src="${qr}" alt="QR">
    <p class="steps">Kameranızla okutun:<br><b>tek dokunuşla sipariş</b> verin ya da<br>yeni numune isteyin.</p>
    <div class="foot">${[brand.phone, brand.instagram ? '@' + brand.instagram : ''].filter(Boolean).map(esc).join(' · ')}</div>
  </div>
  <script>document.fonts.ready.then(() => setTimeout(() => print(), 300))<\/script>
  </body></html>`);
  w.document.close();
}

function resetVenueForm() {
  editingVenue = null;
  $('#venue-form').reset();
  $('#venue-form-title').textContent = 'İşletme ekle';
  $('#venue-submit').textContent = 'Ekle';
  $('#venue-cancel').hidden = true;
}

/* ============================================================ olaylar */
function bind() {
  $('#req-filter').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.f;
    [...$('#req-filter').children].forEach((x) => x.classList.toggle('active', x === b));
    renderRequests();
  });
  $('#req-search').addEventListener('input', (e) => {
    query = e.target.value.trim().toLocaleLowerCase('tr');
    renderRequests();
  });
  $('#req-refresh').addEventListener('click', loadRequests);

  $('#req-list').addEventListener('change', async (e) => {
    const card = e.target.closest('.r-card');
    if (!card) return;
    try {
      if (e.target.matches('[data-status]')) {
        await updateReq(card.dataset.id, { status: e.target.value });
        renderRequests();
      }
    } catch (err) {
      alert(err.message);
    }
  });
  $('#req-list').addEventListener(
    'blur',
    async (e) => {
      if (!e.target.matches?.('[data-notes]')) return;
      const card = e.target.closest('.r-card');
      const r = requests.find((x) => x.id === card.dataset.id);
      if (r && r.notes !== e.target.value) {
        try {
          await updateReq(r.id, { notes: e.target.value });
        } catch (err) {
          alert(err.message);
        }
      }
    },
    true,
  );
  $('#req-list').addEventListener('click', async (e) => {
    const card = e.target.closest('.r-card');
    if (!card) return;
    const r = requests.find((x) => x.id === card.dataset.id);
    if (e.target.closest('[data-del-req]')) {
      if (!confirm(`${r.business || r.name} talebi silinsin mi?`)) return;
      await api(`/api/requests/${encodeURIComponent(r.id)}`, { method: 'DELETE' });
      requests = requests.filter((x) => x !== r);
      renderRequests();
    }
    // WhatsApp'a tıklanınca yeni talep otomatik "iletişime geçildi" olur
    if (e.target.closest('a[href^="https://wa.me"]') && r.status === 'yeni') {
      await updateReq(r.id, { status: 'iletisim' });
      setTimeout(renderRequests, 400);
    }
  });

  $('#venue-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    const msg = $('#venue-msg');
    try {
      if (editingVenue) await api(`/api/venues/${encodeURIComponent(editingVenue)}`, { method: 'PUT', headers: JSON_H, body: JSON.stringify(body) });
      else await api('/api/venues', { method: 'POST', headers: JSON_H, body: JSON.stringify(body) });
      msg.textContent = 'Kaydedildi';
      resetVenueForm();
      await loadVenues();
    } catch (err) {
      msg.textContent = err.message;
    }
    setTimeout(() => (msg.textContent = ''), 3000);
  });
  $('#venue-cancel').addEventListener('click', resetVenueForm);

  document.addEventListener('click', async (e) => {
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      try {
        await navigator.clipboard.writeText(cp.dataset.copy);
        const t = cp.textContent;
        cp.textContent = 'Kopyalandı';
        setTimeout(() => (cp.textContent = t), 1500);
      } catch {
        prompt('Bağlantı:', cp.dataset.copy);
      }
    }
  });
  $('#venue-list').addEventListener('click', async (e) => {
    const card = e.target.closest('.v-card');
    if (!card) return;
    const v = venueDb.venues.find((x) => x.slug === card.dataset.slug);
    if (e.target.closest('[data-print]')) printCard(v);
    if (e.target.closest('[data-edit-venue]')) {
      editingVenue = v.slug;
      const f = $('#venue-form');
      for (const k of ['name', 'contact', 'phone', 'address', 'note']) f[k].value = v[k] || '';
      $('#venue-form-title').textContent = 'İşletmeyi düzenle';
      $('#venue-submit').textContent = 'Kaydet';
      $('#venue-cancel').hidden = false;
      f.scrollIntoView({ behavior: 'smooth' });
    }
    if (e.target.closest('[data-del-venue]')) {
      if (!confirm(`"${v.name}" silinsin mi? QR kartı çalışmaz hale gelir.`)) return;
      await api(`/api/venues/${encodeURIComponent(v.slug)}`, { method: 'DELETE' });
      loadVenues();
    }
  });
}
