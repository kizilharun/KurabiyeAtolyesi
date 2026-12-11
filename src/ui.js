import gsap from 'gsap';

const fmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
export const formatPrice = (n) => fmt.format(Number(n) || 0);
/** "kutu (24 adet)" → "kutu" */
export const unitShort = (p) => String(p.unit || 'adet').replace(/\s*\(.*\)\s*/, '') || 'adet';

const $ = (s, root = document) => root.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const WORLD_KEYS = ['classics', 'concept'];
export const WORLD_META = {
  classics: {
    title: 'Klasik Lezzetler',
    hint: 'Kaydır, vitrin boyunca yürü',
    touchHint: 'Kaydır ya da alttaki kartları çevir',
    see: 'Vitrinde gör',
    perks: ['Premium tereyağı, katkı maddesi yok', 'Kafe ve pastanelere toptan fiyat', 'Ücretsiz tadım numunesi bırakıyoruz'],
    theme: 'classic',
    slug: 'klasikler',
  },
  concept: {
    title: 'Konsept Kurabiyeler',
    hint: 'Kaydır, kutlama masalarını gez',
    touchHint: 'Kaydır ya da alttaki kartları çevir',
    see: 'Kutlama masasında gör',
    perks: ['El boyaması şeker hamuru, tereyağlı hamur', 'İsim, tarih, renk ve logo ile kişiselleştirme', 'Tek tek paketli, hediyelik sunum'],
    theme: 'concept',
    slug: 'konsept',
  },
};

/** Ürünleri kategori sırasına dizer (patikadaki sırayla aynı): boş kategoriler atlanır, kategorisizler sona */
export function orderProducts(products = [], categories = []) {
  const known = new Set(categories.map((c) => c.id));
  const groups = [];
  const list = [];
  for (const category of categories) {
    const items = products.filter((p) => p.category === category.id);
    if (!items.length) continue;
    groups.push({ category, items });
    list.push(...items);
  }
  list.push(...products.filter((p) => !known.has(p.category)));
  return { list, groups, names: new Map(categories.map((c) => [c.id, c.name])) };
}

/** Gizli pencere vb. durumlarda localStorage hata verebilir */
export const storage = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

export class UI {
  constructor() {
    this.loader = $('#loader');
    this.curtain = $('#curtain');
    this.hubUI = $('#hub-ui');
    this.worldUI = $('#world-ui');
    this.label = $('#product-label');
    this.route = $('#route');
    this.rtList = $('#rt-list');
    this.catPill = $('#cat-pill');
    this.rtCats = [];
    this.rtItems = [];
    this.gates = [];
    this.catalog = $('#catalog');
    this.dock = $('#dock');
    this.dockScroll = $('#dock-scroll');
    this.toastEl = $('#toast');
    this.clWorld = 'classics';
    this.clCat = 'all';
    this.clQuery = '';
    this.hint = $('#scroll-hint');
    this.endCard = $('#end-card');
    this.modal = $('#modal');
    this.back = $('#back-btn');
    this.portalLabels = {
      concept: $('#portal-concept'),
      classics: $('#portal-classics'),
    };
    this.data = { classics: orderProducts(), concept: orderProducts() };
    this.worldKey = null;
    this.labelIndex = -1;
    this.modalWorld = null;
    this.modalIndex = -1;
    this.products = [];

    this.modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.closeModal();
      if (e.target.closest('[data-prev]')) this.stepModal(-1);
      if (e.target.closest('[data-next]')) this.stepModal(1);
      if (e.target.closest('[data-share]')) this.share();
      const shot = e.target.closest('[data-shot]');
      if (shot) {
        const s = this.modal.querySelector('.m-slides');
        s.scrollTo({ left: s.clientWidth * Number(shot.dataset.shot), behavior: 'smooth' });
      }
    });
    addEventListener('keydown', (e) => {
      if (this.modal.classList.contains('open')) {
        if (e.key === 'Escape') this.closeModal();
        if (e.key === 'ArrowRight') this.stepModal(1);
        if (e.key === 'ArrowLeft') this.stepModal(-1);
      } else if (this.catalogOpen && !this.reqOpen && e.key === 'Escape' && !this.lite) this.closeCatalog();
    });

    // Katalog
    this.catalog.addEventListener('click', (e) => {
      if (e.target.closest('[data-cl-close]') && !this.lite) this.closeCatalog();
      const w = e.target.closest('[data-cl-world]');
      if (w) {
        this.clWorld = w.dataset.clWorld;
        this.clCat = 'all';
        this.clearSearch();
        this.renderCatalog();
        $('#cl-grid').scrollTo({ top: 0 });
      }
      const c = e.target.closest('[data-cl-cat]');
      if (c) {
        this.clCat = c.dataset.clCat;
        this.clearSearch();
        this.renderCatalog();
        $('#cl-grid').scrollTo({ top: 0 });
      }
    });
    $('#cl-search').addEventListener('input', (e) => {
      this.clQuery = e.target.value;
      this.renderCatalog();
    });

    // Yol haritası: kategoriye/ürüne tıklayınca kız oraya yürür
    this.route.addEventListener('click', (e) => {
      if (e.target.closest('[data-rt-close]')) return this.closeRoute();
      const g = e.target.closest('[data-g]');
      const it = e.target.closest('[data-i]');
      if (g) this.onCategory?.(Number(g.dataset.g));
      else if (it) {
        if (this.dockOn) this.driveTo(Number(it.dataset.i));
        else this.onDot?.(Number(it.dataset.i));
      } else return;
      this.closeRoute();
    });
    this.catPill.addEventListener('click', () => (this.routeOpen ? this.closeRoute() : this.openRoute()));
    $('#route-scrim').addEventListener('click', () => this.closeRoute());
    addEventListener('keydown', (e) => e.key === 'Escape' && this.routeOpen && this.closeRoute());

    // Mobil kart şeridi: kartları kaydırmak kızı yürütür
    this.dockMQ = matchMedia('(max-width: 760px)');
    this.dockOn = this.dockMQ.matches;
    this.dockMQ.addEventListener?.('change', (e) => {
      this.dockOn = e.matches;
      this.dockIdx = -2;
    });
    const touchOn = () => {
      this.dockUser = true;
      this.dockTouching = true;
    };
    const touchOff = () => (this.dockTouching = false);
    this.dockScroll.addEventListener('touchstart', touchOn, { passive: true });
    this.dockScroll.addEventListener('pointerdown', touchOn, { passive: true });
    this.dockScroll.addEventListener('touchend', touchOff, { passive: true });
    this.dockScroll.addEventListener('touchcancel', touchOff, { passive: true });
    this.dockScroll.addEventListener('pointerup', touchOff, { passive: true });
    this.dockScroll.addEventListener(
      'scroll',
      () => {
        clearTimeout(this.dockTimer);
        this.dockTimer = setTimeout(() => this.dockSettled(), 140);
      },
      { passive: true },
    );
    this.dockScroll.addEventListener('click', (e) => {
      const c = e.target.closest('.dk-card');
      if (!c) return;
      const i = Number(c.dataset.dk);
      if (i === this.worldActive && this.dockTarget == null) this.openModal(this.worldKey, this.products[i].id);
      else {
        this.driveTo(i);
        this.centerCard(i);
      }
    });
  }

  /** Sunucudan gelen tüm ürünler; katalog ve ürün penceresi dünyadan bağımsız çalışır */
  setData(data) {
    for (const w of WORLD_KEYS) this.data[w] = orderProducts(data[w], data.categories?.[w] || []);
  }
  find(w, id) {
    const list = this.data[w]?.list || [];
    const i = list.findIndex((p) => p.id === id);
    return i < 0 ? null : { p: list[i], i, list };
  }
  productLink(w, id) {
    return `${location.origin}${location.pathname}#/${WORLD_META[w].slug}/${encodeURIComponent(id)}`;
  }

  /** Modal veya katalog açıkken sayfa kaydırması (yürüyüş) durur */
  syncOverlay() {
    const open = this.modal.classList.contains('open') || this.catalogOpen || this.reqOpen;
    document.documentElement.classList.toggle('modal-open', open);
    this.onOverlay?.(open);
  }

  /* ----------------------------------------------------------- bildirim */
  toast(text, { action, onAction, ms = 4500 } = {}) {
    const el = this.toastEl;
    el.innerHTML = `<span>${esc(text)}</span>${action ? `<button class="toast-btn">${esc(action)}</button>` : ''}`;
    el.querySelector('.toast-btn')?.addEventListener('click', () => {
      this.hideToast();
      onAction?.();
    });
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.hideToast(), ms);
  }
  hideToast() {
    this.toastEl.classList.remove('show');
  }

  /* ----------------------------------------------------------- katalog */
  openCatalog({ world, cat = 'all', focus = false } = {}) {
    if (!WORLD_KEYS.some((w) => this.data[w].list.length)) return;
    this.catalogOpen = true;
    this.clWorld = WORLD_KEYS.includes(world) ? world : WORLD_KEYS.includes(this.worldKey) ? this.worldKey : 'classics';
    if (!this.data[this.clWorld].list.length) this.clWorld = WORLD_KEYS.find((w) => this.data[w].list.length);
    this.clCat = cat;
    this.renderCatalog();
    this.catalog.classList.add('open');
    this.catalog.setAttribute('aria-hidden', 'false');
    this.syncOverlay();
    gsap.fromTo('#catalog .cl-panel', { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, ease: 'power3.out' });
    gsap.fromTo('#catalog .cl-backdrop', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
    if (focus && !this.dockOn) setTimeout(() => $('#cl-search').focus({ preventScroll: true }), 300);
  }
  closeCatalog() {
    if (!this.catalogOpen) return;
    this.catalogOpen = false;
    gsap.to('#catalog .cl-backdrop', { autoAlpha: 0, duration: 0.3 });
    gsap.to('#catalog .cl-panel', {
      y: 30,
      autoAlpha: 0,
      duration: 0.3,
      ease: 'power2.in',
      onComplete: () => {
        this.catalog.classList.remove('open');
        this.catalog.setAttribute('aria-hidden', 'true');
        this.syncOverlay();
      },
    });
  }
  clearSearch() {
    this.clQuery = '';
    $('#cl-search').value = '';
  }
  renderCatalog() {
    const q = this.clQuery.trim().toLocaleLowerCase('tr');
    const d = this.data[this.clWorld];

    $('#cl-worlds').innerHTML = WORLD_KEYS.map(
      (w) =>
        `<button class="cl-world${w === this.clWorld && !q ? ' active' : ''}" data-cl-world="${w}">${WORLD_META[w].title}<small>${this.data[w].list.length}</small></button>`,
    ).join('');

    $('#cl-cats').innerHTML = [
      `<button class="cl-cat${this.clCat === 'all' && !q ? ' active' : ''}" data-cl-cat="all"><span>Tümü</span><small>${d.list.length}</small></button>`,
      ...d.groups.map(
        (g) =>
          `<button class="cl-cat${this.clCat === g.category.id && !q ? ' active' : ''}" data-cl-cat="${esc(g.category.id)}"><span>${esc(g.category.name)}</span><small>${g.items.length}</small></button>`,
      ),
    ].join('');

    const card = (w) => (p) => `
      <button class="cl-card" data-open="${w}:${esc(p.id)}">
        <span class="cl-img"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></span>
        <span class="cl-name">${esc(p.name)}</span>
        <span class="cl-price">${formatPrice(p.price)}<small> / ${esc(unitShort(p))}</small></span>
      </button>`;

    let html = '';
    if (q) {
      // arama iki dünyada birden yapılır
      for (const w of WORLD_KEYS) {
        const names = this.data[w].names;
        const list = this.data[w].list.filter((p) => `${p.name} ${p.description} ${names.get(p.category) || ''}`.toLocaleLowerCase('tr').includes(q));
        if (list.length) html += `<h3 class="cl-group">${WORLD_META[w].title}</h3>${list.map(card(w)).join('')}`;
      }
      if (!html) html = `<p class="cl-empty">Aramanıza uygun ürün bulunamadı.</p>`;
    } else if (this.clCat === 'all' && d.groups.length > 1) {
      const grouped = new Set();
      html = d.groups
        .map((g) => {
          g.items.forEach((p) => grouped.add(p));
          return `<h3 class="cl-group">${esc(g.category.name)}</h3>${g.items.map(card(this.clWorld)).join('')}`;
        })
        .join('');
      const rest = d.list.filter((p) => !grouped.has(p));
      if (rest.length) html += `<h3 class="cl-group">Diğer</h3>${rest.map(card(this.clWorld)).join('')}`;
    } else {
      const list = this.clCat === 'all' ? d.list : d.list.filter((p) => p.category === this.clCat);
      html = list.length ? list.map(card(this.clWorld)).join('') : `<p class="cl-empty">Bu kategoride henüz ürün yok.</p>`;
    }
    $('#cl-grid').innerHTML = html;
  }

  setBrand(brand) {
    this.brand = brand;
    document.querySelectorAll('[data-brand-name]').forEach((el) => (el.textContent = brand.name));
    document.querySelectorAll('[data-brand-tagline]').forEach((el) => (el.textContent = brand.tagline));
    const wa = $('#end-whatsapp');
    if (wa) wa.href = this.waLink('Merhaba! Sitenizdeki ürünler hakkında bilgi almak istiyorum.');
    document.querySelectorAll('[data-instagram]').forEach((ig) => (ig.href = `https://instagram.com/${encodeURIComponent(brand.instagram || '')}`));
    document.title = `${brand.name} — ${brand.tagline}`;
  }

  waLink(text) {
    return `https://wa.me/${(this.brand?.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
  }

  /* ----------------------------------------------------------- yükleme */
  setLoad(p, text) {
    $('#loader-bar').style.transform = `scaleX(${p})`;
    if (text) $('#loader-text').textContent = text;
  }
  hideLoader() {
    gsap.to(this.loader, { autoAlpha: 0, duration: 0.9, ease: 'power2.out', onComplete: () => this.loader.remove() });
  }

  /* ----------------------------------------------------------- geçiş */
  async curtainIn(theme) {
    this.curtain.dataset.theme = theme || '';
    await gsap.fromTo(this.curtain, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.55, ease: 'power2.inOut' });
  }
  async curtainOut() {
    await gsap.to(this.curtain, { autoAlpha: 0, duration: 0.9, ease: 'power2.out', delay: 0.1 });
  }

  /* ----------------------------------------------------------- hub */
  showHub({ quick = false } = {}) {
    this.worldKey = 'hub';
    this.products = [];
    document.body.dataset.view = 'hub';
    delete document.body.dataset.theme;
    this.worldUI.hidden = true;
    this.hubUI.hidden = false;
    gsap.set(this.hubUI, { autoAlpha: 1 });
    this.back.hidden = true;
    // tekrar gelen ziyaretçi için tanıtım daha kısa
    const k = quick ? 0.45 : 1;
    gsap.fromTo('#hub-ui .hub-title > *', { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.1 * k, stagger: 0.12 * k, ease: 'power3.out', delay: 0.2 * k });
    // Etiketin konumu her karede transform ile verilir (placePortalLabel); animasyon ona dokunmamalı,
    // yoksa etiketler animasyon boyunca sol üst köşede görünür. Etiket yalnızca saydamlıkla, içi kayarak gelir.
    gsap.fromTo('.portal-label', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9 * k, stagger: 0.15 * k, ease: 'power2.out', delay: 0.7 * k });
    gsap.fromTo('.portal-label > *', { y: 10 }, { y: 0, duration: 0.9 * k, stagger: 0.08 * k, ease: 'power3.out', delay: 0.7 * k });
  }
  placePortalLabel(key, pos, hovered) {
    const el = this.portalLabels[key];
    el.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, 0)`;
    el.classList.toggle('hover', hovered);
  }

  /* ----------------------------------------------------------- dünya */
  showWorld(key, products, onDot, { gates = [], onCategory } = {}) {
    const meta = WORLD_META[key];
    this.worldKey = key;
    this.gates = gates;
    this.catById = new Map(gates.map((g) => [g.category.id, g.category]));
    this.onDot = onDot;
    document.body.dataset.view = 'world';
    document.body.dataset.theme = meta.theme;
    this.products = products;
    this.hubUI.hidden = true;
    this.worldUI.hidden = false;
    this.back.hidden = false;
    const other = key === 'classics' ? 'concept' : 'classics';
    const sw = $('#end-switch');
    sw.dataset.portal = other;
    sw.textContent = `${WORLD_META[other].title}'ne geç →`;
    $('#scroll-hint-text').textContent = this.dockOn ? meta.touchHint : meta.hint;
    this.endCard.classList.remove('show');
    this.label.classList.remove('show');
    this.labelIndex = -1;

    // Yol haritası: kategoriler alt alta; etkin kategori açılır ve ürünlerini gösterir.
    // Kategori çoğaldıkça liste kendi içinde kayar, sahnenin üstüne taşmaz.
    this.onCategory = onCategory;
    const groups = gates.length
      ? gates.map((g, k) => ({ g: k, name: g.category.name, from: g.first, to: k + 1 < gates.length ? gates[k + 1].first : products.length }))
      : [{ g: -1, name: meta.title, from: 0, to: products.length }];
    this.rtList.innerHTML = groups
      .map(
        (gr) => `
        <div class="rt-cat" data-cat="${gr.g}">
          <button class="rt-name" ${gr.g >= 0 ? `data-g="${gr.g}"` : 'disabled'}><span>${esc(gr.name)}</span><small>${gr.to - gr.from}</small></button>
          <div class="rt-items"><div>${products
            .slice(gr.from, gr.to)
            .map((p, k) => `<button class="rt-item" data-i="${gr.from + k}">${esc(p.name)}</button>`)
            .join('')}</div></div>
        </div>`,
      )
      .join('');
    this.rtCats = [...this.rtList.querySelectorAll('.rt-cat')];
    this.rtItems = [...this.rtList.querySelectorAll('.rt-item')];
    if (!gates.length) this.rtCats[0]?.classList.add('open');
    this.route.hidden = !products.length;
    this.catPill.hidden = gates.length < 2;
    this.closeRoute();
    this.clearSearch();
    this.activeChip = -2;
    this.rtActive = -2;

    // Mobil kart şeridi
    this.dock.hidden = !products.length;
    this.dock.classList.remove('away');
    this.dockScroll.innerHTML = products
      .map(
        (p, i) => `
        <button class="dk-card" data-dk="${i}">
          <span class="dk-img"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></span>
          <span class="dk-txt">
            <small>${esc(this.catById.get(p.category)?.name || meta.title)}</small>
            <b>${esc(p.name)}</b>
            <em>${formatPrice(p.price)}</em>
          </span>
        </button>`,
      )
      .join('');
    this.dockCards = [...this.dockScroll.children];
    this.dockIdx = -2;
    this.dockTarget = null;
    this.dockUser = false;
    this.dockScroll.scrollLeft = 0;

    gsap.fromTo('#world-ui .fade-in', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.1, delay: 0.3 });
  }

  /* --- yol haritası */
  keepInView(el) {
    if (!el) return;
    const box = this.rtList;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop + 8 || top + el.offsetHeight > box.scrollTop + box.clientHeight - 8) {
      box.scrollTo({ top: top - box.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' });
    }
  }
  openRoute() {
    this.routeOpen = true;
    this.route.classList.add('open');
    $('#route-scrim').classList.add('show');
    this.keepInView(this.rtCats[Math.max(this.activeChip, 0)]);
  }
  closeRoute() {
    this.routeOpen = false;
    this.route.classList.remove('open');
    $('#route-scrim').classList.remove('show');
  }

  /* --- kart şeridi */
  centeredCard() {
    const s = this.dockScroll;
    const mid = s.scrollLeft + s.clientWidth / 2;
    let best = 0;
    let bd = Infinity;
    this.dockCards.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }
  centerCard(i, smooth = true) {
    const c = this.dockCards?.[i];
    if (!c) return;
    const s = this.dockScroll;
    s.scrollTo({ left: c.offsetLeft - (s.clientWidth - c.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' });
  }
  markCard(i) {
    this.dockIdx = i;
    this.dockCards?.forEach((c, k) => c.classList.toggle('active', k === i));
  }
  driveTo(i) {
    this.dockTarget = i;
    this.dockTargetT = performance.now() + 8000;
    this.markCard(i);
    this.onDot?.(i);
  }
  dockSettled() {
    if (!this.dockUser || this.dockTouching) return;
    this.dockUser = false;
    const i = this.centeredCard();
    if (i === this.dockTarget || (this.dockTarget == null && i === this.worldActive)) return this.markCard(i);
    this.driveTo(i);
  }

  updateWorld({ progress, active, activeCategory = -1, labelPos }) {
    this.worldActive = active;
    this.hint.classList.toggle('gone', progress > 0.015);
    if (activeCategory !== this.activeChip && this.gates.length) {
      this.activeChip = activeCategory;
      const c = Math.max(activeCategory, 0);
      this.rtCats.forEach((el, i) => {
        el.classList.toggle('open', i === c);
        el.classList.toggle('active', i === activeCategory);
      });
      $('#cat-pill-name').textContent = this.gates[c].category.name;
      this.keepInView(this.rtCats[c]);
    }
    if (active !== this.rtActive) {
      this.rtActive = active;
      this.rtItems.forEach((el, i) => el.classList.toggle('active', i === active));
      if (active >= 0) setTimeout(() => this.keepInView(this.rtItems[active]), 450);
    }
    const atEnd = progress > 0.975;
    this.endCard.classList.toggle('show', atEnd);
    this.route.classList.toggle('away', atEnd && !this.routeOpen);

    if (this.dockOn) {
      this.dock.classList.toggle('away', atEnd);
      if (this.dockTarget != null && (active === this.dockTarget || performance.now() > this.dockTargetT)) this.dockTarget = null;
      // kaydırarak yürüyen kızı şerit takip eder
      if (this.dockTarget == null && !this.dockTouching && active >= 0 && active !== this.dockIdx) {
        this.dockUser = false;
        this.markCard(active);
        this.centerCard(active);
      }
      this.label.classList.remove('show');
      return;
    }

    if (active >= 0 && labelPos?.visible) {
      if (this.labelIndex !== active) {
        this.labelIndex = active;
        const p = this.products[active];
        this.label.innerHTML = `
          <span class="pl-name">${esc(p.name)}</span>
          <span class="pl-price">${formatPrice(p.price)}</span>
          <button class="pl-btn" data-open="${this.worldKey}:${esc(p.id)}">İncele <i>→</i></button>`;
      }
      this.label.classList.add('show');
      const minY = 150;
      this.label.style.transform = `translate(${labelPos.x}px, ${Math.max(labelPos.y, minY)}px) translate(-50%, -100%)`;
    } else {
      this.label.classList.remove('show');
      if (active < 0) this.labelIndex = -1;
    }
  }

  /* ----------------------------------------------------------- ürün penceresi */
  openModal(w, id) {
    const found = this.find(w, id);
    if (!found) return false;
    const { p, i, list } = found;
    this.modalWorld = w;
    this.modalIndex = i;
    const d = this.data[w];
    const msg = `Merhaba! "${p.name}" (${formatPrice(p.price)} / ${p.unit || 'adet'}) hakkında bilgi almak istiyorum.\n${this.productLink(w, p.id)}`;
    const imgs = (p.images?.length ? p.images : [p.image]).filter(Boolean);
    const here = w === this.worldKey;
    const walk = this.lite
      ? ''
      : !here
      ? `<button class="btn btn-ghost" data-walk="${w}:${esc(p.id)}">${WORLD_META[w].see}</button>`
      : this.catalogOpen
        ? `<button class="btn btn-ghost" data-walk="${w}:${esc(p.id)}">Yolda göster</button>`
        : '';
    $('#modal-body').innerHTML = `
      <div class="m-media">
        <div class="m-slides">${imgs.map((u, k) => `<img src="${esc(u)}" alt="${esc(p.name)}${imgs.length > 1 ? ` – fotoğraf ${k + 1}` : ""}" ${k ? 'loading="lazy"' : ""} decoding="async">`).join("")}</div>
        ${imgs.length > 1 ? `<div class="m-thumbs">${imgs.map((u, k) => `<button class="m-thumb${k ? "" : " active"}" data-shot="${k}" aria-label="Fotoğraf ${k + 1}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
      </div>
      <div class="m-info">
        <p class="m-kicker">${esc(d.names.get(p.category) || WORLD_META[w].title)} · ${i + 1} / ${list.length}</p>
        <h2>${esc(p.name)}</h2>
        <p class="m-price">${formatPrice(p.price)}<small> / ${esc(p.unit || 'adet')}</small></p>
        <p class="m-desc">${esc(p.description)}</p>
        <div class="m-specs">
          ${p.minQty ? `<span><small>En az sipariş</small><b>${p.minQty} ${esc(unitShort(p))}</b></span>` : ''}
          ${p.shelfLife ? `<span><small>Raf ömrü</small><b>${esc(p.shelfLife)}</b></span>` : ''}
        </div>
        <ul class="m-perks">${(WORLD_META[w].perks || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="m-actions">
          <button class="btn btn-primary" data-add="${w}:${esc(p.id)}">Listeye ekle</button>
          ${
            w === 'classics'
              ? `<button class="btn btn-ghost" data-sample="${w}:${esc(p.id)}">Numune iste</button>`
              : `<button class="btn btn-ghost" data-event="${w}:${esc(p.id)}">Etkinliğe özel teklif</button>`
          }
          ${walk}
        </div>
        <div class="m-links">
          <a class="m-share" target="_blank" rel="noopener" href="${this.waLink(msg)}">WhatsApp'tan sor</a>
          <button class="m-share" data-share>Bağlantıyı paylaş</button>
        </div>
      </div>`;
    const wasOpen = this.modal.classList.contains('open');
    this.modal.classList.add('open');
    this.modal.setAttribute('aria-hidden', 'false');
    this.syncOverlay();
    if (!wasOpen) gsap.fromTo('#modal .m-card', { y: 30, scale: 0.97, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.6, ease: 'power3.out' });
    else gsap.set('#modal .m-card', { y: 0, scale: 1, autoAlpha: 1 });
    gsap.fromTo('#modal .m-info > *', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.05, delay: 0.1, ease: 'power3.out' });
    const slides = this.modal.querySelector('.m-slides');
    const thumbs = [...this.modal.querySelectorAll('.m-thumb')];
    if (thumbs.length)
      slides.addEventListener('scroll', () => {
        const k = Math.round(slides.scrollLeft / slides.clientWidth);
        thumbs.forEach((t, j) => t.classList.toggle('active', j === k));
      }, { passive: true });
    $('#modal [data-close]').focus({ preventScroll: true });
    return true;
  }
  stepModal(dir) {
    const list = this.data[this.modalWorld]?.list || [];
    if (!list.length) return;
    this.openModal(this.modalWorld, list[(this.modalIndex + dir + list.length) % list.length].id);
  }
  closeModal() {
    if (!this.modal.classList.contains('open')) return;
    gsap.to('#modal .m-card', {
      y: 20,
      autoAlpha: 0,
      duration: 0.3,
      ease: 'power2.in',
      onComplete: () => {
        this.modal.classList.remove('open');
        this.modal.setAttribute('aria-hidden', 'true');
        this.syncOverlay();
      },
    });
  }
  async share() {
    const p = this.data[this.modalWorld]?.list[this.modalIndex];
    if (!p) return;
    const url = this.productLink(this.modalWorld, p.id);
    if (navigator.share && this.dockOn) {
      try {
        await navigator.share({ title: p.name, text: `${p.name} · ${formatPrice(p.price)}`, url });
      } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.toast('Bağlantı kopyalandı. Instagram veya WhatsApp’ta paylaşabilirsiniz.');
    } catch {
      this.toast(url, { ms: 9000 });
    }
  }
}
