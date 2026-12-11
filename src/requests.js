import gsap from 'gsap';
import { storage, formatPrice } from './ui.js';

/**
 * Müşteri talep paneli: "Sipariş listem" + üç talep türü.
 *  - siparis  : listedeki ürünler ve adetleri
 *  - numune   : işletmeler için tadım numunesi (adet yok)
 *  - etkinlik : doğum günü, baby shower vb. için kişiye özel konsept teklif
 * Sepet tarayıcıda saklanır; QR ile gelen işletme (ref) ve kaynak (instagram) talebe eklenir.
 */
const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CART_KEY = 'ka-cart';
const CONTACT_KEY = 'ka-contact';
export const REF_KEY = 'ka-ref';
export const SOURCE_KEY = 'ka-source';

const TYPES = {
  siparis: { tab: 'Sipariş ver', title: 'Sipariş listem', lead: 'Ürünleri ve adetleri seçin, size en kısa sürede dönüş yapalım. Ödeme ve teslimat telefonla netleşir.', submit: 'Siparişi gönder' },
  numune: { tab: 'Numune iste', title: 'Tadım numunesi', lead: 'Kafe, pastane veya işletmeniz için ücretsiz tadım numunesi bırakalım. Merak ettiğiniz ürünleri seçin.', submit: 'Numune iste' },
  etkinlik: { tab: 'Etkinlik teklifi', title: 'Etkinliğe özel teklif', lead: 'Doğum günü, baby shower, yılbaşı ya da kurumsal etkinliğiniz için şeker hamuru konsept kurabiyeler tasarlayalım.', submit: 'Teklif iste' },
};
const EVENT_KINDS = ['Doğum günü', 'Baby shower', 'Yılbaşı', 'Söz / nişan / düğün', 'Kurumsal / logolu', 'Diğer'];

const readJSON = (k, fb) => {
  try {
    return JSON.parse(storage.get(k)) ?? fb;
  } catch {
    return fb;
  }
};

export class RequestPanel {
  constructor(ui) {
    this.ui = ui;
    this.el = $('#req');
    this.body = $('#req-body');
    this.type = 'siparis';
    this.cart = readJSON(CART_KEY, []);
    this.photos = [];
    this.updateBadge();

    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-req-close]')) return this.close();
      const t = e.target.closest('[data-req-type]');
      if (t) {
        this.saveContact();
        this.type = t.dataset.reqType;
        this.render();
      }
      const step = e.target.closest('[data-qty]');
      if (step) {
        const [ref, d] = step.dataset.qty.split('|');
        this.changeQty(ref, Number(d));
      }
      const rm = e.target.closest('[data-rm]');
      if (rm) {
        this.cart = this.cart.filter((c) => c.ref !== rm.dataset.rm);
        this.persist();
        this.render();
      }
      if (e.target.closest('[data-req-browse]')) {
        this.close();
        this.ui.openCatalog({});
      }
      const ph = e.target.closest('[data-ph-rm]');
      if (ph) {
        this.photos.splice(Number(ph.dataset.phRm), 1);
        this.renderPhotos();
      }
    });
    this.el.addEventListener('input', (e) => {
      const q = e.target.closest('[data-qty-in]');
      if (q) {
        const it = this.cart.find((c) => c.ref === q.dataset.qtyIn);
        if (it) {
          it.qty = Math.max(1, Math.floor(Number(q.value) || 1));
          this.persist();
        }
      }
    });
    this.el.addEventListener('change', (e) => {
      if (e.target.id === 'rq-photos') {
        const files = [...e.target.files].filter((f) => f.type.startsWith('image/'));
        if (files.length + this.photos.length > 4) this.ui.toast('En fazla 4 referans fotoğrafı ekleyebilirsiniz.');
        this.photos = [...this.photos, ...files].slice(0, 4);
        e.target.value = '';
        this.renderPhotos();
      }
    });
    this.el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit(e.target);
    });
    addEventListener('keydown', (e) => e.key === 'Escape' && this.isOpen && this.close());
  }

  get isOpen() {
    return this.el.classList.contains('open');
  }

  /* ----------------------------------------------------------- sepet */
  product(ref) {
    const k = ref.indexOf(':');
    return this.ui.find(ref.slice(0, k), ref.slice(k + 1))?.p;
  }
  add(w, id, { type, silent = false } = {}) {
    const ref = `${w}:${id}`;
    const p = this.product(ref);
    if (!p) return;
    const ex = this.cart.find((c) => c.ref === ref);
    if (ex) ex.qty += Math.max(1, p.minQty || 1);
    else this.cart.push({ ref, qty: Math.max(1, p.minQty || 1) });
    this.persist();
    if (type) this.type = type;
    if (!silent) {
      this.ui.toast(`“${p.name}” listenize eklendi.`, { action: 'Listeyi aç', onAction: () => this.open() });
      gsap.fromTo('.nav-req', { scale: 1 }, { scale: 1.12, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' });
    }
  }
  changeQty(ref, d) {
    const it = this.cart.find((c) => c.ref === ref);
    if (!it) return;
    const p = this.product(ref);
    const stepBy = p?.minQty >= 50 ? 10 : 1;
    it.qty = Math.max(1, it.qty + d * stepBy);
    this.persist();
    this.render();
  }
  persist() {
    storage.set(CART_KEY, JSON.stringify(this.cart));
    this.updateBadge();
  }
  updateBadge() {
    const n = this.cart.length;
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = n;
      el.hidden = !n;
    });
  }

  /* ----------------------------------------------------------- panel */
  open(type) {
    if (type && TYPES[type]) this.type = type;
    // listede olmayan (silinmiş) ürünleri temizle
    this.cart = this.cart.filter((c) => this.product(c.ref));
    this.persist();
    this.sent = null;
    this.render();
    this.ui.hideToast();
    this.el.classList.add('open');
    this.el.setAttribute('aria-hidden', 'false');
    this.ui.reqOpen = true;
    this.ui.syncOverlay();
    gsap.fromTo('#req .rq-panel', { x: 60, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out' });
    gsap.fromTo('#req .rq-backdrop', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35 });
  }
  close() {
    if (!this.isOpen) return;
    this.saveContact();
    gsap.to('#req .rq-backdrop', { autoAlpha: 0, duration: 0.25 });
    gsap.to('#req .rq-panel', {
      x: 40,
      autoAlpha: 0,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => {
        this.el.classList.remove('open');
        this.el.setAttribute('aria-hidden', 'true');
        this.ui.reqOpen = false;
        this.ui.syncOverlay();
      },
    });
  }

  venue() {
    return readJSON(REF_KEY, null);
  }
  saveContact() {
    const f = this.body.querySelector('form');
    if (!f) return;
    const c = {};
    for (const k of ['name', 'phone', 'email', 'business', 'city']) if (f.elements[k]) c[k] = f.elements[k].value;
    storage.set(CONTACT_KEY, JSON.stringify({ ...readJSON(CONTACT_KEY, {}), ...c }));
  }

  render() {
    const T = TYPES[this.type];
    const contact = readJSON(CONTACT_KEY, {});
    const venue = this.venue();
    $('#req-tabs').innerHTML = Object.entries(TYPES)
      .map(([k, v]) => `<button class="rq-tab${k === this.type ? ' active' : ''}" data-req-type="${k}">${v.tab}</button>`)
      .join('');

    if (this.sent) {
      this.body.innerHTML = this.successHtml();
      return;
    }

    const items = this.cart.map((c) => ({ ...c, p: this.product(c.ref) })).filter((c) => c.p);
    const showQty = this.type === 'siparis';
    const total = items.reduce((s, c) => s + c.p.price * c.qty, 0);
    const list = items.length
      ? `<ul class="rq-items">${items
          .map(
            ({ ref, qty, p }) => `
          <li>
            <img src="${esc(p.image)}" alt="" loading="lazy">
            <div class="rq-it-txt"><b>${esc(p.name)}</b><small>${formatPrice(p.price)} / ${esc(p.unit || 'adet')}${p.minQty && showQty ? ` · en az ${p.minQty}` : ''}</small></div>
            ${
              showQty
                ? `<div class="rq-qty"><button type="button" data-qty="${esc(ref)}|-1" aria-label="Azalt">−</button><input type="number" min="1" inputmode="numeric" value="${qty}" data-qty-in="${esc(ref)}" aria-label="Adet"><button type="button" data-qty="${esc(ref)}|1" aria-label="Artır">+</button></div>`
                : ''
            }
            <button type="button" class="rq-rm" data-rm="${esc(ref)}" aria-label="Çıkar">×</button>
          </li>`,
          )
          .join('')}</ul>
        ${showQty ? `<p class="rq-total">Tahmini tutar <b>${formatPrice(total)}</b><small>Kesin fiyat ve teslim günü size dönüşte netleşir.</small></p>` : ''}`
      : `<div class="rq-empty"><p>${this.type === 'numune' ? 'Tatmak istediğiniz ürünleri ekleyin ya da boş bırakın; en sevilenlerden bir seçki getirelim.' : 'Listeniz boş.'}</p><button type="button" class="btn btn-ghost" data-req-browse>Ürünlere göz at</button></div>`;

    const field = (name, label, attrs = '', val = contact[name] || '') =>
      `<label class="rq-field"><span>${label}</span><input name="${name}" value="${esc(val)}" ${attrs}></label>`;
    const business = venue?.name || contact.business || '';

    this.body.innerHTML = `
      <form class="rq-form" novalidate>
        <div class="rq-intro">
          <h3>${T.title}</h3>
          <p>${T.lead}</p>
          ${venue ? `<p class="rq-venue">${esc(venue.name)} adına gönderilecek</p>` : ''}
        </div>
        ${this.type === 'etkinlik' ? this.eventFields() : list}
        <fieldset class="rq-contact">
          <legend>İletişim</legend>
          ${field('name', 'Ad soyad *', 'autocomplete="name" required maxlength="80"')}
          ${field('phone', 'Telefon *', 'type="tel" autocomplete="tel" inputmode="tel" required maxlength="30" placeholder="05xx xxx xx xx"')}
          ${this.type !== 'etkinlik' ? field('business', this.type === 'numune' ? 'İşletme adı *' : 'İşletme (varsa)', `maxlength="120" ${this.type === 'numune' ? 'required' : ''}`, business) : ''}
          ${field('city', this.type === 'numune' ? 'Adres / semt' : 'Şehir / semt', 'maxlength="120" autocomplete="address-level2"')}
          ${field('email', 'E-posta', 'type="email" autocomplete="email" maxlength="120"')}
          <label class="rq-field rq-wide"><span>Not</span><textarea name="note" rows="3" maxlength="1500" placeholder="${this.type === 'siparis' ? 'Teslim tarihi, paketleme, alerji bilgisi…' : this.type === 'numune' ? 'Uygun ziyaret günü/saati, kaç kişilik ekip…' : 'Kaç kişilik, nasıl bir konsept hayal ediyorsunuz?'}"></textarea></label>
          <input class="rq-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        </fieldset>
        <div class="rq-foot">
          <button class="btn btn-primary rq-send" type="submit">${T.submit}</button>
          <a class="rq-wa" target="_blank" rel="noopener" href="${this.ui.waLink('Merhaba! Sitenizden yazıyorum.')}">ya da WhatsApp'tan yazın</a>
        </div>
      </form>`;
    if (this.type === 'etkinlik') this.renderPhotos();
  }

  eventFields() {
    const concept = this.cart.map((c) => this.product(c.ref)).filter(Boolean);
    const today = new Date().toISOString().slice(0, 10);
    return `
      <fieldset class="rq-contact">
        <legend>Etkinlik</legend>
        <label class="rq-field"><span>Etkinlik türü</span><select name="theme">${EVENT_KINDS.map((k) => `<option>${k}</option>`).join('')}</select></label>
        <label class="rq-field"><span>Tarih</span><input name="eventDate" type="date" min="${today}"></label>
        <label class="rq-field"><span>Kaç adet kurabiye?</span><input name="quantity" inputmode="numeric" maxlength="30" placeholder="ör. 40"></label>
        <label class="rq-field"><span>Bütçe (isteğe bağlı)</span><input name="budget" maxlength="40" placeholder="ör. 2.500 ₺"></label>
        <label class="rq-field rq-wide"><span>Renkler / tema / isim</span><input name="colors" maxlength="120" placeholder="ör. pudra pembe & altın, “Defne 1 yaş”"></label>
        <div class="rq-field rq-wide"><span>Referans fotoğraflar (en fazla 4)</span>
          <div class="rq-photos" id="rq-photo-list"></div>
          <label class="rq-photo-add"><input id="rq-photos" type="file" accept="image/*" multiple hidden>+ Fotoğraf ekle</label>
        </div>
        ${concept.length ? `<p class="rq-note">Beğendiğiniz ürünler de talebe eklenecek: ${concept.map((p) => esc(p.name)).join(', ')}</p>` : ''}
      </fieldset>`;
  }

  renderPhotos() {
    const box = $('#rq-photo-list');
    if (!box) return;
    this.photoUrls?.forEach((u) => URL.revokeObjectURL(u));
    this.photoUrls = this.photos.map((f) => URL.createObjectURL(f));
    box.innerHTML = this.photoUrls.map((u, i) => `<span class="rq-ph"><img src="${u}" alt=""><button type="button" data-ph-rm="${i}" aria-label="Kaldır">×</button></span>`).join('');
  }

  successHtml() {
    const { type, name } = this.sent;
    const what = type === 'numune' ? 'Numune talebiniz' : type === 'etkinlik' ? 'Teklif talebiniz' : 'Siparişiniz';
    return `
      <div class="rq-done">
        <div class="rq-check" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
        <h3>Teşekkürler${name ? `, ${esc(name.split(' ')[0])}` : ''}!</h3>
        <p>${what} bize ulaştı. Çoğunlukla aynı gün içinde telefonla ya da WhatsApp'tan dönüş yapıyoruz.</p>
        <div class="rq-done-actions">
          <a class="btn btn-ghost" target="_blank" rel="noopener" href="${this.ui.waLink(`Merhaba! Sitenizden az önce ${what.toLocaleLowerCase('tr')} gönderdim (${this.sent.id}).`)}">WhatsApp'tan haber ver</a>
          <button class="btn btn-primary" type="button" data-req-close>Keşfetmeye devam et</button>
        </div>
      </div>`;
  }

  async submit(form) {
    const btn = form.querySelector('.rq-send');
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const phone = String(fd.get('phone') || '').trim();
    const bad = (el, msg) => {
      this.ui.toast(msg);
      el?.focus();
      el?.classList.add('rq-bad');
      setTimeout(() => el?.classList.remove('rq-bad'), 1600);
    };
    if (!name) return bad(form.elements.name, 'Lütfen adınızı yazın.');
    if (phone.replace(/\D/g, '').length < 10) return bad(form.elements.phone, 'Lütfen geçerli bir telefon numarası yazın.');
    if (this.type === 'numune' && !String(fd.get('business') || '').trim()) return bad(form.elements.business, 'Numune için işletme adını yazın.');
    if (this.type === 'siparis' && !this.cart.length) return this.ui.toast('Önce listeye ürün ekleyin.', { action: 'Ürünler', onAction: () => (this.close(), this.ui.openCatalog({})) });

    fd.set('type', this.type);
    const items = this.cart
      .map((c) => {
        const k = c.ref.indexOf(':');
        const p = this.product(c.ref);
        return p && { world: c.ref.slice(0, k), id: p.id, name: p.name, qty: this.type === 'siparis' ? c.qty : 0 };
      })
      .filter(Boolean);
    fd.set('items', JSON.stringify(items));
    const venue = this.venue();
    if (venue?.slug) fd.set('ref', venue.slug);
    const src = storage.get(SOURCE_KEY);
    if (src) fd.set('source', src);
    fd.delete('photos');
    if (this.type === 'etkinlik') this.photos.forEach((f) => fd.append('photos', f));

    this.saveContact();
    if (STATIC) return this.sendViaWhatsApp(fd, items);
    btn.disabled = true;
    btn.textContent = 'Gönderiliyor…';
    try {
      const r = await fetch('/api/requests', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Gönderilemedi');
      this.sent = { type: this.type, name, id: j.id };
      if (this.type !== 'etkinlik') this.cart = [];
      this.photos = [];
      this.persist();
      this.body.innerHTML = this.successHtml();
      gsap.fromTo('.rq-done > *', { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.6, ease: 'power3.out' });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = TYPES[this.type].submit;
      this.ui.toast(`${err.message}. İsterseniz WhatsApp'tan da yazabilirsiniz.`, { action: 'WhatsApp', onAction: () => open(this.ui.waLink('Merhaba!'), '_blank') });
    }
  }
}

/** Statik önizleme (sunucusuz): talep WhatsApp mesajı olarak hazırlanır */
const STATIC = !!import.meta.env.VITE_STATIC;
const FIELD_LABELS = { name: 'Ad soyad', phone: 'Telefon', email: 'E-posta', business: 'İşletme', city: 'Şehir', eventDate: 'Tarih', quantity: 'Adet', theme: 'Tema', colors: 'Renk / yazı', budget: 'Bütçe', note: 'Not' };
RequestPanel.prototype.sendViaWhatsApp = function (fd, items) {
  const lines = [`Merhaba! ${TYPES[this.type].tab} talebim:`];
  for (const it of items) lines.push(`• ${it.name}${it.qty ? ` × ${it.qty}` : ''}`);
  for (const [k, label] of Object.entries(FIELD_LABELS)) {
    const v = String(fd.get(k) || '').trim();
    if (v) lines.push(`${label}: ${v}`);
  }
  open(this.ui.waLink(lines.join('\n')), '_blank');
  this.sent = { type: this.type, name: String(fd.get('name') || '').trim() };
  if (this.type !== 'etkinlik') this.cart = [];
  this.photos = [];
  this.persist();
  this.body.innerHTML = this.successHtml();
};

/** QR ile gelen işletme ve kaynak (instagram vb.) takibi */
export async function trackArrival({ venueSlug, source }) {
  let venue = null;
  if (venueSlug && !STATIC) {
    try {
      const r = await fetch(`/api/venue/${encodeURIComponent(venueSlug)}`);
      if (r.ok) {
        venue = await r.json();
        storage.set(REF_KEY, JSON.stringify(venue));
      }
    } catch {}
  }
  if (source) storage.set(SOURCE_KEY, source);
  // aynı oturumda bir kez say
  const key = `ka-counted-${venueSlug || ''}-${source || ''}`;
  if ((venueSlug || source) && !STATIC && !sessionStorage.getItem(key)) {
    try {
      sessionStorage.setItem(key, '1');
    } catch {}
    fetch('/api/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref: venue?.slug, source }) }).catch(() => {});
  }
  return venue;
}
