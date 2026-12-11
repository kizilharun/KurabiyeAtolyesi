import * as THREE from 'three';
import gsap from 'gsap';
import { damp, isMobile } from '../core/utils.js';

/**
 * Giriş: atölye illüstrasyonu canlı bir sahne olarak.
 * - Pencereden süzülen ışık hüzmeleri, havada uçuşan un tozu, hafif nefes alan kadraj
 * - İmleçle derinlik (paralaks)
 * - İki "kapı": tepsi ve soğutma teli → Klasik Lezzetler, süslü kurabiye tabakları → Konsept Kurabiyeler.
 *   Üzerine gelince o bölge ışıldar, tıklanınca kadraj oraya dalar.
 * Dikey ekranda görsel, başlık ile düğmeler arasındaki bantta durur ve kenarları kreme erir.
 */
const IMG_ASPECT = 2; // 4096×2048
// görsel koordinatları (0..1, y aşağı)
const PORTRAIT_SPAN = 0.72;
const HOTSPOTS = {
  classics: { c: [0.42, 0.72], r: [0.21, 0.115] }, // tepsi + soğutma teli
  concept: { c: [0.705, 0.765], r: [0.15, 0.18] }, // süslü kurabiye tabakları
};
// başlık ve düğmelerin oturduğu boş duvar (lambanın altından kutuların soluna)
const WALL = { u0: 0.46, u1: 0.8, v0: 0.12, v1: 0.54 };

export class Hub {
  constructor(ctx) {
    this.ctx = ctx;
    this.mobile = isMobile();
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.pointer = new THREE.Vector2(-9, -9);
    this.parallax = new THREE.Vector2();
    this.par = new THREE.Vector2();
    this.hovered = null;
    this.busy = false;
    this.hover = { classics: 0, concept: 0 };
    this.zoom = { k: 0, key: 'classics' };
    this.rect = { x: 0, y: 0, w: 1, h: 1 };
    this.measureT = 0;
    // kimse dokunmazken iki bölge sırayla ışıldar: "buralar tıklanabilir" der
    this.attract = null;
    this.idleT = 0;
  }
  /** Etiketin vurgulanacağı bölge: üzerine gelinen ya da sırası gelen */
  get highlight() {
    return this.hovered || this.attract;
  }

  async init() {
    // ekranda gerçekten gereken çözünürlüğe göre 4K ya da 2K görsel
    const need = Math.max(innerWidth, innerHeight * IMG_ASPECT) * Math.min(devicePixelRatio, 2);
    const maxTex = this.ctx.renderer.capabilities.maxTextureSize;
    const src = `${import.meta.env.BASE_URL}assets/${need > 2300 && maxTex >= 4096 ? 'atelier-4k' : 'atelier-2k'}.jpg`;
    const tex = await new THREE.TextureLoader().loadAsync(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.ctx.renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex = tex;
    const hs = (k) => new THREE.Vector4(...HOTSPOTS[k].c, ...HOTSPOTS[k].r);
    this.uniforms = {
      uMap: { value: tex },
      uRes: { value: new THREE.Vector2(innerWidth, innerHeight) },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uWin: { value: new THREE.Vector4(0, 0, 1, 1) },
      uTime: { value: 0 },
      uBg: { value: new THREE.Color('#fbf1e4') },
      uHotA: { value: hs('classics') },
      uHotB: { value: hs('concept') },
      uTexel: { value: new THREE.Vector2(1 / tex.image.width, 1 / tex.image.height) },
      uHA: { value: 0 },
      uHB: { value: 0 },
      uFade: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec2 uRes, uTexel;
        uniform vec4 uRect, uWin, uHotA, uHotB;
        uniform float uTime, uHA, uHB, uFade;
        uniform vec3 uBg;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // Catmull-Rom (9 okuma): büyütülen görselde bilineer bulanıklık yerine keskin kenarlar
        vec3 sharpTex(vec2 uv){
          vec2 tp = uv / uTexel;
          vec2 t1 = floor(tp - 0.5) + 0.5;
          vec2 f = tp - t1;
          vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
          vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
          vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
          vec2 w3 = f * f * (-0.5 + 0.5 * f);
          vec2 w12 = w1 + w2;
          vec2 o12 = w2 / w12;
          vec2 p0 = (t1 - 1.0) * uTexel;
          vec2 p3 = (t1 + 2.0) * uTexel;
          vec2 p12 = (t1 + o12) * uTexel;
          vec3 c = vec3(0.0);
          c += texture2D(uMap, vec2(p0.x, p0.y)).rgb * w0.x * w0.y;
          c += texture2D(uMap, vec2(p12.x, p0.y)).rgb * w12.x * w0.y;
          c += texture2D(uMap, vec2(p3.x, p0.y)).rgb * w3.x * w0.y;
          c += texture2D(uMap, vec2(p0.x, p12.y)).rgb * w0.x * w12.y;
          c += texture2D(uMap, vec2(p12.x, p12.y)).rgb * w12.x * w12.y;
          c += texture2D(uMap, vec2(p3.x, p12.y)).rgb * w3.x * w12.y;
          c += texture2D(uMap, vec2(p0.x, p3.y)).rgb * w0.x * w3.y;
          c += texture2D(uMap, vec2(p12.x, p3.y)).rgb * w12.x * w3.y;
          c += texture2D(uMap, vec2(p3.x, p3.y)).rgb * w3.x * w3.y;
          return max(c, 0.0);
        }
        void main(){
          vec2 s = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);
          vec2 l = (s - uRect.xy) / uRect.zw;
          vec2 img = uWin.xy + clamp(l, 0.0, 1.0) * uWin.zw;
          vec2 tuv = vec2(img.x, 1.0 - img.y);
          // ekranda büyütülüyorsa bikübik, küçültülüyorsa mipmap'li normal okuma
          float mag = (uWin.z / uTexel.x) / (uRect.z * uRes.x);
          vec3 col = mag < 1.0 ? sharpTex(tuv) : texture2D(uMap, tuv).rgb;

          // seçilebilir bölgeler: üzerine gelinen bölge ışıldar, geri kalan hafifçe kısılır
          float da = length((img - uHotA.xy) / uHotA.zw);
          float db = length((img - uHotB.xy) / uHotB.zw);
          float ma = smoothstep(1.05, 0.45, da) * uHA;
          float mb = smoothstep(1.05, 0.45, db) * uHB;
          float h = max(uHA, uHB);
          float m = max(ma, mb);
          col *= 1.0 - 0.22 * h * (1.0 - m);
          col += vec3(1.0, 0.86, 0.62) * 0.11 * m;
          float ring = smoothstep(0.07, 0.0, abs(da - 1.0)) * uHA + smoothstep(0.07, 0.0, abs(db - 1.0)) * uHB;
          col += vec3(1.0, 0.93, 0.78) * ring * 0.18 * (0.75 + 0.25 * sin(uTime * 3.0));
          // her iki bölgeden de sürekli yayılan yumuşak ışık halkaları (dokunulabilir olduklarını belli eder)
          float ripple = 0.0;
          for (int k = 0; k < 2; k++) {
            float ph = fract(uTime * 0.42 + float(k) * 0.5);
            float ra = 0.55 + ph * 0.6;
            float fadeR = (1.0 - ph) * smoothstep(0.0, 0.15, ph);
            ripple += smoothstep(0.05, 0.0, abs(da - ra)) * fadeR * (1.0 - uHB);
            ripple += smoothstep(0.05, 0.0, abs(db - ra)) * fadeR * (1.0 - uHA);
          }
          col += vec3(1.0, 0.95, 0.85) * ripple * 0.16;

          // pencereden süzülen ışık hüzmeleri
          vec2 o = vec2(0.03, -0.12);
          vec2 d = img - o;
          float ang = atan(d.y, d.x);
          float cone = smoothstep(0.35, 0.6, ang) * smoothstep(1.35, 1.0, ang);
          float rays = pow(0.5 + 0.5 * sin(ang * 34.0 + sin(uTime * 0.21) * 1.5), 5.0) * 0.6 + 0.4;
          float fall = smoothstep(1.0, 0.15, length(d));
          col += vec3(1.0, 0.92, 0.78) * cone * rays * fall * 0.10 * (0.85 + 0.15 * sin(uTime * 0.5));

          // havada uçuşan un tozu (görsele bağlı: kadrajla birlikte hareket eder)
          float dust = 0.0;
          for (int k = 0; k < 2; k++) {
            float sc = k == 0 ? 70.0 : 38.0;
            vec2 p = img * vec2(sc * 2.0, sc) + vec2(sin(uTime * 0.13 + float(k)) * 0.6, uTime * (k == 0 ? 0.35 : 0.22));
            vec2 cell = floor(p);
            vec2 f = fract(p) - 0.5;
            float rnd = hash(cell + float(k) * 17.0);
            vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
            float dd = length(f - off * 0.7);
            float tw = 0.5 + 0.5 * sin(uTime * (1.0 + rnd * 2.0) + rnd * 40.0);
            dust += step(0.86, rnd) * smoothstep(k == 0 ? 0.09 : 0.13, 0.0, dd) * tw;
          }
          col += vec3(1.0, 0.96, 0.88) * dust * 0.55 * (0.4 + cone * 0.9);

          // dikey ekranda görsel bandı kreme erir
          float inside = step(0.0, l.y) * step(l.y, 1.0) * step(0.0, l.x) * step(l.x, 1.0);
          float fade = mix(1.0, smoothstep(0.0, 0.14, l.y) * smoothstep(1.0, 0.86, l.y), uFade) * inside;
          col = mix(uBg, col, fade);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    // ekran boyutu her çizimden hemen önce gerçek çizim tamponundan alınır:
    // piksel oranı değiştiği karede görsel bir an büyüyüp kaymasın
    quad.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(this.uniforms.uRes.value);
    this.scene.add(quad);
    this.resize();
  }

  /* ---------------------------------------------------------------- yerleşim */
  resize() {
    this.portrait = innerWidth / innerHeight < 0.9;
    this.measure();
  }
  /** Dikey ekranda görsel, başlığın altı ile düğmelerin üstü arasına yerleşir */
  measure() {
    if (!this.portrait) {
      this.rect = { x: 0, y: 0, w: 1, h: 1 };
      return;
    }
    const title = document.querySelector('#hub-ui .hub-head');
    const cta = document.querySelector('#hub-ui .hub-cta');
    const H = innerHeight;
    let top = H * 0.27;
    let bottom = H * 0.72;
    const tb = title?.getBoundingClientRect();
    const cb = cta?.getBoundingClientRect();
    if (tb?.height) top = tb.bottom - 6;
    if (cb?.height) bottom = cb.top - 10;
    if (bottom - top < H * 0.2) bottom = top + H * 0.2;
    // Görselin yatayda PORTRAIT_SPAN kadarı görünür (kız da tabaklar da sığar).
    // Kapı etiketleri her zaman görselin hemen altında; yer azsa görsel küçülür, hiçbir şey çakışmaz.
    // Görsel + etiketler birlikte boşluğun ortasına oturur.
    const LH = Math.max(...['classics', 'concept'].map((k) => document.getElementById(`portal-${k}`)?.offsetHeight || 70));
    const fit = innerWidth / (PORTRAIT_SPAN * IMG_ASPECT);
    const avail = bottom - top;
    const h = Math.max(Math.min(fit, avail - LH - 4), 120);
    const y = top + Math.max(0, avail - h - LH - 4) * 0.5;
    this.labelsBelow = true;
    this.labelBottom = bottom;
    this.rect = { x: 0, y: y / H, w: 1, h: h / H };
  }
  /** Görselin ekranda görünen penceresi (cover + odak + paralaks + dalış) */
  window() {
    const R = this.rect;
    const ra = (R.w * innerWidth) / (R.h * innerHeight);
    const m = 0.955 - Math.sin(this.uniforms.uTime.value * 0.18) * 0.008; // hafif nefes
    let du;
    let dv;
    if (ra < IMG_ASPECT) {
      dv = m;
      du = (dv * ra) / IMG_ASPECT;
    } else {
      du = m;
      dv = (du * IMG_ASPECT) / ra;
    }
    let cx = this.portrait ? 0.52 : 0.5;
    let cy = this.portrait ? 0.6 : 0.53;
    cx += this.par.x * 0.018;
    cy -= this.par.y * 0.012;
    // dalış: seçilen bölgeye yakınlaş
    const z = this.zoom.k;
    if (z > 0) {
      const hc = HOTSPOTS[this.zoom.key].c;
      const e = z * z * (3 - 2 * z);
      du *= 1 - e * 0.62;
      dv *= 1 - e * 0.62;
      cx += (hc[0] - cx) * e;
      cy += (hc[1] - cy) * e;
    }
    const u0 = Math.min(Math.max(cx - du / 2, 0), 1 - du);
    const v0 = Math.min(Math.max(cy - dv / 2, 0), 1 - dv);
    return { u0, v0, du, dv };
  }

  toImage(sx, sy) {
    const R = this.rect;
    const W = this.win;
    const lx = (sx - R.x) / R.w;
    const ly = (sy - R.y) / R.h;
    if (lx < 0 || lx > 1 || ly < 0 || ly > 1) return null;
    return [W.u0 + lx * W.du, W.v0 + ly * W.dv];
  }
  toScreen(u, v) {
    const R = this.rect;
    const W = this.win;
    return { x: (R.x + ((u - W.u0) / W.du) * R.w) * innerWidth, y: (R.y + ((v - W.v0) / W.dv) * R.h) * innerHeight };
  }

  setPointer(nx, ny) {
    this.pointer.set(nx, ny);
    this.parallax.set(nx, ny);
  }

  pick() {
    if (!this.win || this.pointer.x < -2) return null;
    const p = this.toImage((this.pointer.x + 1) / 2, (1 - this.pointer.y) / 2);
    if (!p) return null;
    let best = null;
    let bd = 1;
    for (const [k, h] of Object.entries(HOTSPOTS)) {
      const d = Math.hypot((p[0] - h.c[0]) / h.r[0], (p[1] - h.c[1]) / h.r[1]);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    return best;
  }

  /** Yatay ekranda başlık bloğu görseldeki boş duvarın ortasına oturur */
  placeTitle() {
    const el = (this.titleEl ||= document.querySelector('#hub-ui .hub-title'));
    if (!el) return;
    if (this.portrait) {
      if (this.titleKey) {
        el.style.removeProperty('--wall-x');
        el.style.removeProperty('--wall-y');
        el.style.removeProperty('--wall-w');
        el.style.removeProperty('--wall-h');
        this.titleKey = '';
      }
      return;
    }
    const a = this.toScreen(WALL.u0, WALL.v0);
    const b = this.toScreen(WALL.u1, WALL.v1);
    const top = Math.max(a.y, 76); // üst menünün altında kalsın
    const x = Math.round((a.x + b.x) / 2);
    const w = Math.round(b.x - a.x);
    const y = Math.round(top);
    const h = Math.round(b.y - top);
    const key = `${x},${y},${w},${h}`;
    if (key === this.titleKey) return;
    this.titleKey = key;
    el.style.setProperty('--wall-x', `${x}px`);
    el.style.setProperty('--wall-y', `${y}px`);
    el.style.setProperty('--wall-w', `${w}px`);
    el.style.setProperty('--wall-h', `${h}px`);
  }

  /** Kapı etiketi: bölgenin alt kenarı (dikey ekranda bandın altı) */
  portalScreenPos(key) {
    if (!this.win) return { x: -999, y: -999 };
    const h = HOTSPOTS[key];
    const p = this.toScreen(h.c[0], h.c[1] + h.r[1] * (key === 'classics' ? 0.55 : 0.3));
    if (this.portrait) {
      // dar ekranda iki etiket yan yana: görselin altında ya da alt kenarına yarı binmiş
      const lh = document.getElementById(`portal-${key}`)?.offsetHeight || 70;
      const band = (this.rect.y + this.rect.h) * innerHeight;
      p.y = this.labelsBelow ? band - 4 : Math.min(band - lh * 0.5, this.labelBottom - lh);
      p.x = innerWidth * (key === 'classics' ? 0.27 : 0.73);
    }
    p.x = Math.min(Math.max(p.x, 90), innerWidth - 90);
    p.y = Math.min(p.y, innerHeight - 70);
    return p;
  }

  enter(key) {
    if (this.busy) return Promise.resolve();
    this.busy = true;
    this.zoom.key = key;
    this.hovered = key;
    return new Promise((resolve) => gsap.to(this.zoom, { k: 1, duration: 1.25, ease: 'power2.in', onComplete: resolve }));
  }

  update(dt, time) {
    const U = this.uniforms;
    U.uTime.value = time;
    if (this.portrait && (this.measureT -= dt) < 0) {
      this.measureT = 0.5;
      this.measure();
    }
    this.par.lerp(this.parallax, 1 - Math.exp(-2.5 * dt));
    this.win = this.window();
    U.uRect.value.set(this.rect.x, this.rect.y, this.rect.w, this.rect.h);
    U.uWin.value.set(this.win.u0, this.win.v0, this.win.du, this.win.dv);
    U.uFade.value = this.portrait ? 1 : 0;
    this.placeTitle();
    if (!this.busy) this.hovered = this.pick();
    // boşta: 2 sn sonra başlar; tepsi, tabaklar, kısa ara... diye döner
    if (this.hovered || this.busy) {
      this.idleT = 0;
      this.attract = null;
    } else {
      this.idleT += dt;
      const t = this.idleT - 1.6;
      const slot = t < 0 ? -1 : Math.floor(t / 1.6) % 3;
      this.attract = slot === 0 ? 'classics' : slot === 1 ? 'concept' : null;
    }
    for (const k of ['classics', 'concept']) {
      const target = this.hovered === k ? 1 : this.attract === k ? 0.55 : 0;
      this.hover[k] = damp(this.hover[k], target, this.hovered ? 7 : 3.5, dt);
    }
    U.uHA.value = this.hover.classics;
    U.uHB.value = this.hover.concept;
  }
}
