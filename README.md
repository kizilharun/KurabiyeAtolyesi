# Kurabiye Atölyesi — 3B Kurabiye Deneyimi

Tepsisiyle küçük pastacı kızımız, bulutların üstünde yüzen dev bir kurabiye-adada bekliyor. Ziyaretçi iki dünyadan birini seçiyor:

- **Tereyağlı Klasikler**: altın saatte bir buğday tarlası. Yel değirmenleri, gelincikler, saman balyaları ve dev tereyağlı kurabiyeler var. Kafe ve pastanelere satılan ürünler burada.
- **Konsept Kurabiyeler**: pastel bir şeker diyarı. Krema tepecikleri, renkli şekerler, çubuklu kurabiye ağaçları ve kutlama balonları var. Yılbaşı, doğum günü, baby shower ve kurumsal ürünler burada.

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

> Varsayılan yönetim şifresi `123456`. Canlıya almadan önce mutlaka `ADMIN_PASSWORD` ortam değişkenini ayarlayın.

## Yönetim paneli (`/admin.html`)

| Sekme | Ne işe yarar |
|---|---|
| **Talepler** | Gelen numune, sipariş ve etkinlik talepleri. Yeni talep sayısı sekmede görünür. Her talepte şunlar var:<br>• durum: Yeni → İletişime geçildi → Numune bırakıldı → Teklif verildi → Sipariş alındı → Teslim edildi / İptal<br>• size özel not<br>• tek tıkla hazır mesajlı **WhatsApp'tan yaz** düğmesi<br>Numune bırakılalı 5 günden fazla olmuş talepler **"Dönüş zamanı"** diye işaretlenir. |
| **İşletmeler & QR** | Numune bıraktığınız kafe ve pastaneleri ekleyin. Her işletmeye özel bir QR kartı oluşur; **QR kartını yazdır** ile A6 kart basıp numuneyle birlikte bırakın. Kartı okutan işletme kendi adıyla karşılanır ("Hoş geldiniz, Mavi Kapı Kafe") ve tek dokunuşla sipariş verebilir. Talepleri o işletme adına gelir. Ziyaret ve talep sayıları da kartta görünür. Bu sekmede ayrıca Instagram profilinize koyacağınız bağlantı yer alır. |
| **Tereyağlı Klasikler / Konsept Kurabiyeler** | Ürün ekleme ve düzenleme: fotoğraf (en fazla 8), ad, fiyat, birim (adet, kutu…), en az sipariş adedi, raf ömrü, açıklama, kategori. |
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
| `src/core/cookies.js` | 3B kurabiyeler (hamur, şeker hamuru kaplama, çikolata parçası, renkli şeker), yel değirmeni |
| `src/core/WalkWorld.js` | Kaydırmayla yürünen dünyanın temeli: patika, ürün durakları, kamera, sergiler |
| `src/core/Character.js` | 6 karelik sprite karakter (adımlar kaydırma mesafesine bağlı) |
| `src/core/nature.js` · `balloons.js` | GPU çimen/başak, çiçekler, ağaçlar, kelebekler; balonlar |
| `src/worlds/Hub.js` · `ClassicsWorld.js` · `ConceptWorld.js` | Üç sahne |
| `src/ui.js` · `src/style.css` | Arayüz: katalog, ürün penceresi, yol haritası, mobil kart şeridi |
| `src/admin/` | Yönetim paneli (`crm.js`: talepler ve işletmeler/QR) |
| `server/index.js` | Express: ürün, talep, işletme API'leri, görsel yükleme |

Karakter `tools/character.mjs` ile SVG olarak çizilir (pastacı şapkası, önlük, kurabiye tepsisi). Değiştirmek için dosyayı düzenleyip `node tools/character.mjs` çalıştırın. Oluşan `tools/character-sheet.html` dosyasını 2700×774 şeffaf PNG olarak `public/assets/character.png` yoluna kaydedin.
