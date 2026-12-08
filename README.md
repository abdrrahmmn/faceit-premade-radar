# FACEIT Premade Radar

> Firefox & Chrome extension for FACEIT CS2 match rooms: finds which opponents queue together (premades), how often, and how they perform per map, solo vs. together, with veto suggestions. Uses the official FACEIT Data API with your own key. Not affiliated with FACEIT.

Firefox ve Chrome eklentisi. FACEIT CS2 maç odasında karşı takımdaki oyuncuların son N maçını tarar:

- **Premade tespiti:** Hangi oyuncular (ikili, üçlü, dörtlü, beşli) kaç maça birlikte girmiş, W-L durumları ve en son ne zaman birlikte oynadıkları.
- **Veto görünümü (varsayılan):** Her map için rakibin ve senin takımının kazanma oranı yan yana gösterilir. Fark büyükse **SEÇ** ya da **BAN** önerisi çıkar. Bir mape tıklayınca rakip oyuncuların o mapteki solo ve birlikte sonuçları ile K/D'leri açılır.
- **Matris görünümü:** Satırlarda oyuncular, sütunlarda mapler, hücrelerde W-L bulunur. **Tümü / Solo / Birlikte** düğmesiyle filtrelenir. Premade grubun ortak satırı ve iki takımın toplamı da gösterilir.
- **Kadro ve rol etiketleri:** Her oyuncunun seviyesi, Elo'su, bu maçın mapindeki son N maç sonucu ve K/D'si. Rol etiketleri oyuncunun o mapteki tüm zamanlar istatistiğinden çıkar (mapte 10 maçtan azı varsa genel istatistikten): **AWP** (kill'lerin en az %20'si AWP), **Entry** (entry oranı en az %26), **Flaş** (raund başına 0,65'ten fazla flaş), **Utility** (raund başına 5,5'ten fazla utility hasarı), **Clutch** (en az 30 denemede 1v1 kazanma oranı en az %55). Hiçbiri tutmazsa **Rifler**.
- **Arkadaşlık ve yeni hesap uyarısı:** FACEIT'te birbirinin arkadaşı olan oyuncular premade kartında **ARKADAŞ** etiketiyle gösterilir; son N maçta hiç birlikte oynamamış arkadaşlar ayrıca listelenir. Hesabı 90 günden yeni ya da toplam 100 maçtan az olan oyuncuya **Yeni hesap** etiketi, bu oyuncunun K/D'si 1,3 ve üstündeyse **Smurf?** etiketi eklenir.
- **İkililer ve karşılaşmalar:** Oyuncu çiftlerinin birlikte oynadığı maç sayısı ve aynı takımdaki oyuncuların daha önce birbirine karşı oynadığı maçlar.

Premade kartındaki sayılar **tam o kadroyla** oynanan maçlardır. Örneğin "A + B + C + D · 7 maç" kartı, bu dört oyuncunun aynı tarafta olduğu maçları sayar. Beşinci oyuncu o maçlarda bu takımdan biri değildir.

"Birlikte" demek, oyuncunun şu anki takım arkadaşlarından en az biriyle aynı tarafta oynadığı maç demek. Sadece 5v5 maçlar sayılır; aim ve 1v1 maçları elenir.

## İndir ve kur

En son sürümü **[Releases](https://github.com/abdrrahmmn/faceit-premade-radar/releases/latest)** sayfasından indir.

### Chrome (Edge, Brave, Opera gibi Chromium tabanlı tarayıcılar da olur)

1. `premade-radar-chrome-<sürüm>.zip` dosyasını indir ve bir klasöre çıkar.
2. `chrome://extensions` adresine git ve sağ üstten **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle** (Load unpacked) butonuna bas ve çıkardığın klasörü seç.
4. Eklentiyi araç çubuğuna sabitle (yapboz ikonu → raptiye), sonra ayarlar için ikona tıkla.

### Firefox

1. `premade-radar-firefox-<sürüm>.zip` dosyasını indir ve bir klasöre çıkar. Ya da repoyu klonla; repo kökü doğrudan Firefox'a yüklenebilir.
2. `about:debugging#/runtime/this-firefox` adresine git, **Load Temporary Add-on…** butonuna bas ve `manifest.json` dosyasını seç.
3. Ayarlar için araç çubuğundaki radar ikonuna tıkla.

Firefox'ta geçici eklenti, tarayıcı kapanınca silinir. Kalıcı kurulum için eklentinin Mozilla'da (AMO) imzalanması gerekir.

### İlk ayar (iki tarayıcıda da aynı)

1. **FACEIT API anahtarını** gir. Anahtar için: [developers.faceit.com](https://developers.faceit.com) → soldaki roket ikonu (App Studio) → **Create App** → **API Keys** → **Server side** anahtar oluştur.
2. **Profil linkini** yapıştır (örneğin `https://www.faceit.com/en/players/<nickname>`). Nickname'de büyük-küçük harf önemli olduğu için link en garantisidir.
3. **Kaydet ve doğrula** butonuna bas. Nickname, Elo ve seviyen görünmeli.
4. FACEIT'te bir maç odası aç (`faceit.com/…/cs2/room/…`). Sağ üstte panel belirir.

## Gizlilik

- API anahtarın ve ayarların sadece tarayıcının `storage.local` alanında durur; hiçbir yere gönderilmez.
- Eklenti sadece `open.faceit.com` (resmi Data API) ile konuşur. Başka sunucu, analitik ya da takip yok.

## Nasıl çalışır

```
maç odası URL'i → GET /matches/{id}                      kadrolar, bu maçın mapi
her oyuncu      → GET /players/{id}/history?game=cs2      son N maç: taraflar, kazanan
                → GET /players/{id}/games/cs2/stats       maç başına map, sonuç, K/D, ADR
                → GET /players/{id}                       Elo, hesap tarihi, arkadaş listesi
                → GET /players/{id}/stats/cs2             tüm zamanlar, map bazında rol istatistikleri
eksik mapler    → GET /matches/{id}                       voting.map.pick
match_id'ye göre birleştir → aynı maçta aynı tarafta olanlar = birlikte oynamış
```

Oyuncu geçmişleri 15 dakika, profiller ve rol istatistikleri 1 gün, maç mapleri kalıcı olarak önbelleğe alınır. Paneldeki yenile butonu önbelleği atlayıp verileri yeniden çeker. FACEIT'in istek limitine takılmamak için istekler sınırlı sayıda paralel gönderilir; 429 hatası gelirse beklenip tekrar denenir.

## Geliştirme

```sh
node --test test/                               # analiz mantığının testleri
node scripts/build.mjs                          # dist/firefox, dist/chrome ve zip paketleri
npx web-ext lint --source-dir dist/firefox      # Mozilla denetimi
npx web-ext run                                 # Firefox'u eklentiyle başlatır
```

Kaynaktaki `manifest.json` Firefox içindir. Chrome manifest'i derleme sırasında ondan türetilir: arka plan service worker olur, ikonlar PNG olur ve Firefox'a özel alanlar çıkarılır. `lib/compat.js`, Chrome'da `browser.*` API adını `chrome.*`'a bağlar.

| Dosya | Görev |
|---|---|
| `lib/compat.js` | Chrome/Firefox API uyumu |
| `lib/api.js` | FACEIT Data API istemcisi (eşzamanlılık sınırı, 429'da tekrar deneme, sayfalama, anahtar temizleme) |
| `lib/analyze.js` | Premade grupları, oyuncu bazında solo/birlikte map istatistikleri, veto satırları (saf fonksiyonlar, testli) |
| `background.js` | Veri toplama, önbellek, mesaj işleme |
| `content.js` | Maç odasını tespit eder, paneli çizer (Shadow DOM) |
| `options/` | Ayarlar sayfası |
| `scripts/build.mjs` | Firefox ve Chrome paketlerini üretir |

## Lisans

[MIT](LICENSE)
