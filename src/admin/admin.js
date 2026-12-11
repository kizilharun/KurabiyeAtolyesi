import './admin.css';
import { initCrm, showCrm } from './crm.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });

let password = sessionStorage.getItem('adminpw') || '';
let data = null;
let world = 'requests';
let editing = null;

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'x-admin-password': password, ...(opts.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'İşlem başarısız');
  return body;
}

/* ---------------------------------------------------------- giriş */
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  password = $('#password').value;
  try {
    await api('/api/login', { method: 'POST' });
    sessionStorage.setItem('adminpw', password);
    start();
  } catch (err) {
    $('#login-error').textContent = err.message;
  }
});
$('#logout').addEventListener('click', () => {
  sessionStorage.removeItem('adminpw');
  location.reload();
});

async function start() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  await load();
}

async function load() {
  data = await (await fetch('/api/products', { cache: 'no-store' })).json();
  render();
  fillBrand();
  initCrm({ api, data: () => data });
}

/* ---------------------------------------------------------- sekmeler */
document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
    const w = t.dataset.world;
    const isWorld = w === 'classics' || w === 'concept';
    $('#requests-view').hidden = w !== 'requests';
    $('#venues-view').hidden = w !== 'venues';
    if (w === 'requests' || w === 'venues') showCrm(w);
    $('#brand-view').hidden = w !== 'brand';
    $('#categories-view').hidden = w !== 'categories';
    $('#products-view').hidden = !isWorld;
    if (isWorld) {
      world = w;
      resetForm();
      render();
    }
    if (w === 'categories') loadDraft();
  }),
);

/* ---------------------------------------------------------- liste */
const card = (p, k, n) => `
      <article class="card item" data-id="${esc(p.id)}">
        <div class="thumb"><img src="${esc(p.image)}" alt="" loading="lazy"><span class="order">${k + 1}</span>${p.images?.length > 1 ? `<span class="pcount">${p.images.length} fotoğraf</span>` : ""}</div>
        <div class="item-body">
          <h3>${esc(p.name)}</h3>
          <p class="price">${fmt.format(p.price)} <small>/ ${esc(p.unit || 'adet')}${p.minQty ? ` · en az ${p.minQty}` : ''}${p.shelfLife ? ` · ${esc(p.shelfLife)}` : ''}</small></p>
          <p class="muted desc">${esc(p.description)}</p>
        </div>
        <div class="item-actions">
          <button class="icon" data-move="-1" title="Öne al" ${k === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon" data-move="1" title="Arkaya al" ${k === n - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn ghost sm" data-edit>Düzenle</button>
          <button class="btn danger sm" data-del>Sil</button>
        </div>
      </article>`;

function fillCategorySelect() {
  const sel = $('#category');
  const prev = sel.value;
  sel.innerHTML = data.categories[world].map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

/** Ürünleri kategori bölgelerine göre gruplu göster */
function render() {
  if (world !== 'classics' && world !== 'concept') return;
  fillCategorySelect();
  const list = data[world];
  if (!list.length) {
    $('#grid').innerHTML = `<p class="empty">Henüz ürün yok. Yukarıdan ilk ürününüzü ekleyin.</p>`;
    return;
  }
  $('#grid').innerHTML = data.categories[world]
    .map((c) => {
      const items = list.filter((p) => p.category === c.id);
      return (
        `<h3 class="group-title">${esc(c.name)} <small>${items.length ? `${items.length} ürün` : 'ürün yok — sitede gizli'}</small></h3>` +
        items.map((p, k) => card(p, k, items.length)).join('')
      );
    })
    .join('');
}

$('#grid').addEventListener('click', async (e) => {
  const card = e.target.closest('.item');
  if (!card) return;
  const id = card.dataset.id;
  const list = data[world];
  const idx = list.findIndex((p) => p.id === id);
  try {
    if (e.target.closest('[data-del]')) {
      if (!confirm(`"${list[idx].name}" silinsin mi?`)) return;
      await api(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
      list.splice(idx, 1);
      render();
    } else if (e.target.closest('[data-move]')) {
      // aynı kategorideki komşusuyla yer değiştir
      const d = Number(e.target.closest('[data-move]').dataset.move);
      const same = list.filter((p) => p.category === list[idx].category);
      const other = same[same.indexOf(list[idx]) + d];
      if (!other) return;
      const j = list.indexOf(other);
      [list[idx], list[j]] = [list[j], list[idx]];
      render();
      await api('/api/reorder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ world, ids: list.map((p) => p.id) }) });
    } else if (e.target.closest('[data-edit]')) {
      startEdit(list[idx]);
    }
  } catch (err) {
    alert(err.message);
  }
});

/* ---------------------------------------------------------- form */
const MAX_PHOTOS = 8;
const form = $('#add-form');
const fileInput = $('#image');
const preview = $('#preview');
const drop = $('#drop');
/** Formdaki fotoğraflar, sırayla; ilki kapak. { url, file? } — file yoksa fotoğraf sunucuda zaten var. */
let photos = [];

function renderPhotos() {
  const cover = photos[0];
  preview.src = cover ? cover.url : '';
  preview.hidden = !cover;
  drop.classList.toggle('has', Boolean(cover));
  $('#cover-tag').hidden = !cover;
  $('#ph-note').hidden = photos.length < 2;
  const list = $('#ph-list');
  list.hidden = !photos.length;
  list.innerHTML =
    photos
      .map(
        (p, i) => `
      <div class="ph${i === 0 ? ' cover' : ''}" data-i="${i}">
        <img src="${esc(p.url)}" alt="">
        <div class="ph-acts">
          ${i === 0 ? '<span class="ph-cover">Kapak</span>' : '<button type="button" data-cover>Kapak yap</button>'}
          <button type="button" data-rm>Kaldır</button>
        </div>
      </div>`,
      )
      .join('') + (photos.length < MAX_PHOTOS ? '<button type="button" class="ph-add" data-add>+ Fotoğraf ekle</button>' : '');
}
function addFiles(files) {
  const imgs = [...files].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
  const room = MAX_PHOTOS - photos.length;
  if (imgs.length > room) $('#form-msg').textContent = `En fazla ${MAX_PHOTOS} fotoğraf eklenebilir`;
  for (const f of imgs.slice(0, room)) photos.push({ url: URL.createObjectURL(f), file: f });
  renderPhotos();
}
fileInput.addEventListener('change', () => {
  addFiles(fileInput.files);
  fileInput.value = '';
});
$('#ph-list').addEventListener('click', (e) => {
  if (e.target.closest('[data-add]')) return fileInput.click();
  const el = e.target.closest('.ph');
  if (!el) return;
  const i = Number(el.dataset.i);
  if (e.target.closest('[data-cover]')) photos.unshift(...photos.splice(i, 1));
  else if (e.target.closest('[data-rm]')) photos.splice(i, 1);
  else return;
  renderPhotos();
});
['dragenter', 'dragover'].forEach((ev) =>
  drop.addEventListener(ev, (e) => {
    e.preventDefault();
    drop.classList.add('over');
  }),
);
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  addFiles(e.dataTransfer.files);
});

function startEdit(p) {
  editing = p;
  form.name.value = p.name;
  form.price.value = p.price;
  form.description.value = p.description;
  form.unit.value = p.unit || '';
  form.minQty.value = p.minQty || '';
  form.shelfLife.value = p.shelfLife || '';
  form.category.value = p.category;
  photos = (p.images?.length ? p.images : [p.image]).filter(Boolean).map((url) => ({ url }));
  renderPhotos();
  $('#form-title').textContent = 'Ürünü düzenle';
  $('#submit-btn').textContent = 'Kaydet';
  $('#cancel-edit').hidden = false;
  form.scrollIntoView({ behavior: 'smooth' });
}
function resetForm() {
  editing = null;
  form.reset();
  photos = [];
  renderPhotos();
  $('#form-title').textContent = 'Yeni ürün ekle';
  $('#submit-btn').textContent = 'Ekle';
  $('#cancel-edit').hidden = true;
}
$('#cancel-edit').addEventListener('click', resetForm);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#form-msg');
  if (!photos.length) {
    msg.textContent = 'Lütfen en az bir fotoğraf seçin';
    return;
  }
  const fd = new FormData(form);
  fd.append('world', world);
  const fresh = photos.filter((p) => p.file);
  for (const p of fresh) fd.append('images', p.file);
  if (editing) {
    // mevcutlardan kalanlar (sırasıyla) + yeniler; kapak yeni bir fotoğrafsa sırası bildirilir
    fd.append('keep', JSON.stringify(photos.filter((p) => !p.file).map((p) => p.url)));
    if (photos[0].file) fd.append('coverNew', String(fresh.indexOf(photos[0])));
  }
  $('#submit-btn').disabled = true;
  msg.textContent = 'Yükleniyor…';
  try {
    if (editing) {
      const updated = await api(`/api/products/${encodeURIComponent(editing.id)}`, { method: 'PUT', body: fd });
      Object.assign(editing, updated);
    } else {
      data[world].push(await api('/api/products', { method: 'POST', body: fd }));
    }
    msg.textContent = 'Kaydedildi';
    resetForm();
    render();
  } catch (err) {
    msg.textContent = err.message;
  } finally {
    $('#submit-btn').disabled = false;
    setTimeout(() => (msg.textContent = ''), 3000);
  }
});

/* ---------------------------------------------------------- kategoriler */
let catWorld = 'classics';
let draft = [];

function loadDraft() {
  draft = structuredClone(data.categories[catWorld]);
  renderCats();
}
function renderCats() {
  const counts = new Map();
  for (const p of data[catWorld]) counts.set(p.category, (counts.get(p.category) || 0) + 1);
  $('#cat-list').innerHTML = draft
    .map(
      (c, i) => `
      <div class="cat-row" data-i="${i}">
        <input class="cname" value="${esc(c.name)}" maxlength="40" placeholder="Kategori adı" aria-label="Kategori adı" />
        <span class="muted count">${counts.get(c.id) || 0} ürün</span>
        <button class="icon" data-up ${i === 0 ? 'disabled' : ''} title="Yukarı">↑</button>
        <button class="icon" data-down ${i === draft.length - 1 ? 'disabled' : ''} title="Aşağı">↓</button>
        <button class="btn danger sm" data-rm ${draft.length < 2 ? "disabled" : ""}>Sil</button>
      </div>`,
    )
    .join('');
}
$('#cat-world').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  catWorld = b.dataset.w;
  [...$('#cat-world').children].forEach((x) => x.classList.toggle('active', x === b));
  loadDraft();
});
$('#cat-list').addEventListener('input', (e) => {
  const row = e.target.closest('.cat-row');
  const c = draft[Number(row.dataset.i)];
  c.name = e.target.value;
});
$('#cat-list').addEventListener('click', (e) => {
  const row = e.target.closest('.cat-row');
  if (!row) return;
  const i = Number(row.dataset.i);
  if (e.target.closest('[data-up]')) [draft[i - 1], draft[i]] = [draft[i], draft[i - 1]];
  else if (e.target.closest('[data-down]')) [draft[i + 1], draft[i]] = [draft[i], draft[i + 1]];
  else if (e.target.closest('[data-rm]')) {
    const n = data[catWorld].filter((p) => p.category === draft[i].id).length;
    if (n && !confirm(`"${draft[i].name}" kategorisinde ${n} ürün var. Silinirse bu ürünler ilk kategoriye taşınır. Devam edilsin mi?`)) return;
    draft.splice(i, 1);
  } else return;
  renderCats();
});
$('#cat-add').addEventListener('click', () => {
  draft.push({ name: "" });
  renderCats();
  $('#cat-list .cat-row:last-child .cname').focus();
});
$('#cat-save').addEventListener('click', async () => {
  const msg = $('#cat-msg');
  try {
    const res = await api('/api/categories', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ world: catWorld, categories: draft }),
    });
    data.categories[catWorld] = res.categories;
    data[catWorld] = res.products;
    loadDraft();
    msg.textContent = 'Kaydedildi';
  } catch (err) {
    msg.textContent = err.message;
  }
  setTimeout(() => (msg.textContent = ''), 3000);
});

/* ---------------------------------------------------------- marka */
function fillBrand() {
  const f = $('#brand-form');
  for (const k of ['name', 'tagline', 'whatsapp', 'instagram', 'phone', 'email']) f[k].value = data.brand[k] || '';
}
$('#brand-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = Object.fromEntries(new FormData(f));
  try {
    data.brand = await api('/api/brand', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    $('#brand-msg').textContent = 'Kaydedildi';
  } catch (err) {
    $('#brand-msg').textContent = err.message;
  }
  setTimeout(() => ($('#brand-msg').textContent = ''), 3000);
});

if (password) api('/api/login', { method: 'POST' }).then(start, () => sessionStorage.removeItem('adminpw'));
