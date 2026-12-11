# Kurabiye Atölyesi — 3B Kurabiye Deneyimi

Tepsisiyle küçük pastacı kızımız, sıcak bir atölye illüstrasyonunda bekliyor. Ziyaretçi tepsiye (klasikler) ya da süslü tabaklara (konsept) dokunarak iki bölümden birine giriyor:

- **Klasik Lezzetler**: krem duvarlı, adaçayı yeşili dolaplı bir pastane vitrini. Kemerli pencerelerden ışık süzülür, raflarda kavanozlar, masalarda cam fanuslu kurabiye stantları vardır. Kafe ve pastanelere satılan ürünler burada.
- **Konsept Kurabiyeler**: pembe duvarlı, nane yeşili lambirili bir kutlama odası. Kurdeleli hediye kutusu kuleleri ve süslü kurabiye masaları vardır. Yılbaşı, doğum günü, baby shower ve kurumsal ürünler burada.

Sayfa kaydırıldıkça karakter patikada yürür ve her ürünün yanında durur. Ziyaretçi üç şey yapabilir:

1. **Numune iste**: işletmeler için ücretsiz tadım numunesi talebi.
2. **Sipariş ver**: ürünleri "Listeye ekle" ile sepete atar, adetleri seçip gönderir.
3. **Etkinlik teklifi al**: tarih, adet, tema ve renk bilgisi girer; referans fotoğraf da ekleyebilir.

Bütün talepler yönetim panelindeki **Talepler** kutusuna düşer.

## Çalıştırma

```bash
npm install
npm run dev          # http://localhost:5173  (yönetim: /admin.html)
```

Canlıya alma:

```bash
npm run build
ADMIN_PASSWORD="guclu-bir-sifre" PORT=8080 npm start
```

> Yönetim şifresi `ADMIN_PASSWORD` ortam değişkeninden okunur. Bu değişken tanımlı değilse canlı sunucuda yönetim paneli kapalı kalır.

## Yönetim paneli (`/admin.html`)

| Sekme | Ne işe yarar |
|---|---|
| **Talepler** | Gelen numune, sipariş ve etkinlik talepleri. Yeni talep sayısı sekmede görünür. Her talepte şunlar var:<br>• durum: Yeni → İletişime geçildi → Numune bırakıldı → Teklif verildi → Sipariş alındı → Teslim edildi / İptal<br>• size özel not<br>• tek tıkla hazır mesajlı **WhatsApp'tan yaz** düğmesi<br>Numune bırakılalı 5 günden fazla olmuş talepler **"Dönüş zamanı"** diye işaretlenir. |
| **İşletmeler & QR** | Numune bıraktığınız kafe ve pastaneleri ekleyin. Her işletmeye özel bir QR kartı oluşur; **QR kartını yazdır** ile A6 kart basıp numuneyle birlikte bırakın. Kartı okutan işletme kendi adıyla karşılanır ("Hoş geldiniz, Mavi Kapı Kafe") ve tek dokunuşla sipariş verebilir. Talepleri o işletme adına gelir. Ziyaret ve talep sayıları da kartta görünür. Bu sekmede ayrıca Instagram profilinize koyacağınız bağlantı yer alır. |
| **Klasik Lezzetler / Konsept Kurabiyeler** | Ürün ekleme ve düzenleme: fotoğraf (en fazla 8), ad, fiyat, birim (adet, kutu…), en az sipariş adedi, raf ömrü, açıklama, kategori. |
| **Kategoriler** | Her kategori, yolda ayrı bir bölgedir. Ad ve sıra buradan değişir. |
| **Marka** | İşletme adı, slogan, WhatsApp, Instagram, telefon ve e-posta. |

## Paylaşılabilir bağlantılar

| Bağlantı | Ne açar |
|---|---|
| `/#/instagram` | Instagram biyografisine konacak bağlantı. Ziyaretler ve talepler "instagram" kaynağıyla sayılır. |
| `/#/i/<işletme>` | QR kartının bağlantısı (panel kendisi üretir). |
| `/#/talep/numune` · `/#/talep/siparis` · `/#/talep/etkinlik` | Talep formunu doğrudan açar (WhatsApp otomatik yanıtı, hikâye bağlantısı vb.). |
| `/#/katalog` | Tüm ürünler listesi |
| `/#/klasikler/<ürün-id>` · `/#/konsept/<ürün-id>` | Dünyayı açar, kızı ürünün yanına getirir ve ürünü gösterir. |

Adresin sonuna `?utm_source=xyz` eklenirse o kaynak da sayılır.

## Veriler ve yedekleme

| Dosya | İçerik |
|---|---|
| `data/products.json` | Ürünler, kategoriler, marka bilgileri |
| `data/requests.json` | Müşteri talepleri (kişisel veri içerir, git'e eklenmez) |
| `data/venues.json` | İşletmeler ve ziyaret sayıları (git'e eklenmez) |
| `uploads/` | Ürün fotoğrafları; `uploads/requests/` müşterilerin gönderdiği referans fotoğrafları |

Bu dosyaları düzenli yedekleyin. `uploads/seed/` içindeki örnek görseller `node tools/make_seed.mjs` ile üretildi. Gerçek ürünler eklendikçe örnekleri panelden silebilirsiniz.

Talep formunda bot tuzağı (gizli alan) ve aynı IP için 10 dakikada en fazla 10 talep sınırı vardır.

## Yapı

| Dosya | Görevi |
|---|---|
| `src/main.js` | Renderer, yönlendirme, kaydırma (Lenis), geçişler, QR ve Instagram girişleri |
| `src/requests.js` | Sipariş listesi (sepet) ve talep paneli (numune, sipariş, etkinlik) |
| `src/core/cookies.js` | 3B kurabiyeler (hamur, şeker hamuru kaplama, çikolata parçası, renkli şeker) |
| `src/core/WalkWorld.js` | Kaydırmayla yürünen dünyanın temeli: patika, ürün durakları, kamera, sergiler |
| `src/core/Character.js` | 4 karelik sprite karakter (pastacı kız) (adımlar kaydırma mesafesine bağlı) |
| `src/core/ambient.js` | Havada süzülen un tozu / ışık zerreleri |
| `src/worlds/BakeryWorld.js` | Pastane odası: ahşap zemin, kemerli pencereler, raflar, lambalar, sergi masaları |
| `src/worlds/Hub.js` · `ClassicsWorld.js` · `ConceptWorld.js` | Giriş (atölye illüstrasyonu) ve iki vitrin odası |
| `src/ui.js` · `src/style.css` | Arayüz: katalog, ürün penceresi, yol haritası, mobil kart şeridi |
| `src/admin/` | Yönetim paneli (`crm.js`: talepler ve işletmeler/QR) |
| `server/index.js` | Express: ürün, talep, işletme API'leri, görsel yükleme |

Karakter çizimden üretilir: 4 karelik yürüme çizimini `tools/character-source.png` olarak koyup `python tools/build_sprite.py tools/character-source.png public/assets/character.png 640` çalıştırın (arka planı temizler, kareleri ortalar). Giriş sahnesi `tools/atelier-source.png` (4096×2048) illüstrasyonudur; sitede ekrana göre `public/assets/atelier-4k.jpg` ya da `atelier-2k.jpg` yüklenir. Başlık, görseldeki boş duvara (`WALL`) yerleşir; tepsi ve süslü tabakların konumları `src/worlds/Hub.js` içindeki `HOTSPOTS` ile ayarlanır.
