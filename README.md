# FACEIT Premade Radar

> Firefox extension for FACEIT CS2 match rooms: finds which opponents queue together (premades), how often, and how they perform per map, solo vs. together, with veto suggestions. Uses the official FACEIT Data API with your own key. Not affiliated with FACEIT.

Firefox eklentisi. FACEIT CS2 maç odasında karşı takımdaki oyuncuların son N maçını tarar:

- **Premade tespiti:** Hangi oyuncular (ikili, üçlü, dörtlü, beşli) kaç maça birlikte girmiş, W-L durumları ve en son ne zaman birlikte oynadıkları.
- **Veto görünümü (varsayılan):** Her map için rakibin ve senin takımının kazanma oranı yan yana gösterilir. Fark büyükse **SEÇ** ya da **BAN** önerisi çıkar. Bir mape tıklayınca rakip oyuncuların o mapteki solo ve birlikte sonuçları ile K/D'leri açılır.
- **Matris görünümü:** Satırlarda oyuncular, sütunlarda mapler, hücrelerde W-L bulunur. **Tümü / Solo / Birlikte** düğmesiyle filtrelenir. Premade grubun ortak satırı ve iki takımın toplamı da gösterilir.
- **İkililer ve karşılaşmalar:** Oyuncu çiftlerinin birlikte oynadığı maç sayısı ve aynı takımdaki oyuncuların daha önce birbirine karşı oynadığı maçlar.

"Birlikte" demek, oyuncunun şu anki takım arkadaşlarından en az biriyle aynı tarafta oynadığı maç demek. Sadece 5v5 maçlar sayılır; aim ve 1v1 maçları elenir.

## Kurulum (geliştirici modu)

1. Bu repoyu indir (`git clone` ya da **Code → Download ZIP**).
2. Firefox'ta `about:debugging#/runtime/this-firefox` adresine git, **Load Temporary Add-on…** butonuna bas ve `manifest.json` dosyasını seç.
3. Araç çubuğundaki radar ikonuna tıkla. Açılan ayarlar sayfasında:
   - **FACEIT API anahtarını** gir. Anahtar için: [developers.faceit.com](https://developers.faceit.com) → soldaki roket ikonu (App Studio) → **Create App** → **API Keys** → **Server side** anahtar oluştur.
   - **Profil linkini** yapıştır (örneğin `https://www.faceit.com/en/players/<nickname>`). Nickname'de büyük-küçük harf önemli olduğu için link en garantisidir.
   - **Kaydet ve doğrula** butonuna bas. Nickname, Elo ve seviyen görünmeli.
4. FACEIT'te bir maç odası aç (`faceit.com/…/cs2/room/…`). Sağ üstte panel belirir.

Geçici eklenti Firefox kapanınca silinir. Kalıcı kurulum için eklentiyi AMO'da "unlisted" olarak imzalatmak gerekir (`npx web-ext sign`).

## Gizlilik

- API anahtarın ve ayarların sadece tarayıcının `storage.local` alanında durur; hiçbir yere gönderilmez.
- Eklenti sadece `open.faceit.com` (resmi Data API) ile konuşur. Başka sunucu, analitik ya da takip yok.

## Nasıl çalışır

```
maç odası URL'i → GET /matches/{id}                      kadrolar, bu maçın mapi
her oyuncu      → GET /players/{id}/history?game=cs2      son N maç: taraflar, kazanan
                → GET /players/{id}/games/cs2/stats       maç başına map, sonuç, K/D, ADR
eksik mapler    → GET /matches/{id}                       voting.map.pick
match_id'ye göre birleştir → aynı maçta aynı tarafta olanlar = birlikte oynamış
```

Oyuncu geçmişleri 15 dakika, maç mapleri kalıcı olarak önbelleğe alınır. Paneldeki yenile butonu önbelleği atlayıp verileri yeniden çeker. FACEIT'in istek limitine takılmamak için istekler sınırlı sayıda paralel gönderilir; 429 hatası gelirse beklenip tekrar denenir.

## Geliştirme

```sh
node --test test/                               # analiz mantığının testleri
npx web-ext lint --ignore-files "test/**"       # Mozilla denetimi
npx web-ext run                                 # Firefox'u eklentiyle başlatır
```

| Dosya | Görev |
|---|---|
| `lib/api.js` | FACEIT Data API istemcisi (eşzamanlılık sınırı, 429'da tekrar deneme, sayfalama, anahtar temizleme) |
| `lib/analyze.js` | Premade grupları, oyuncu bazında solo/birlikte map istatistikleri, veto satırları (saf fonksiyonlar, testli) |
| `background.js` | Veri toplama, önbellek, mesaj işleme |
| `content.js` | Maç odasını tespit eder, paneli çizer (Shadow DOM) |
| `options/` | Ayarlar sayfası |

## Lisans

[MIT](LICENSE)
