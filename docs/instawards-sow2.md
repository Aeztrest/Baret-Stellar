# Instawards SOW2: kapsam ve ilerleme

> Stellar Türkiye Instawards ikinci SOW'unun (gönderim 2026-11-05, önerilen başlangıç 2026-11-10, chapter lead İrem Koçi) kodla karşılaştırılmış takibi.
> Kaynak: SOW ve Customer Development Plan PDF'leri sahiptedir, repoda değildir. Birinci SOW: [`instawards-sow.md`](./instawards-sow.md).
> Son güncelleme: 2026-12-14. Kod: PR #67 (`feat/sow2`).

## Kapsam kararı

- SOW2 bu repoda (`Baret-Stellar`) teslim edilir. SOW bu kodu adlandırıyor ve çok zincirli işi kapsam dışı sayıyor. SOW2'den sonra repo dondurulur.
- **Yalnız SOW'daki işler.** Kapsam dışı (SOW §4.1) ve yapılmayanlar: kontrat denetimi, eklentideki on-chain limitlerin mainnet'e taşınması, yeni dedektör/itibar verisi, passkey ve ücret sponsorluğu, `apps/wallet` smart wallet, mevcut korumanın ötesinde SEP-6, diğer zincirler.
- Eski isimler kalır (`@stellar-thorn/*`, `DELTAG_*`, `swig-guard`): yeniden adlandırmak yayımlanmış kullanıcıları bozar.

## Durum

| ID | İş | Kod | Kalan (kim) |
|---|---|---|---|
| TS.1 | Protocol 30: SDK yükseltmesi, bozuk akışlar | ✅ PR #67; CI ve canlı testnet `chain-check` geçti | Testnet ClaimHub demo kaydı alındı 2026-12-16 (sahipte, repoda değil); YouTube'a yükleme (sahip) |
| TS.2 | Store gönderimleri | ✅ manifest, gizlilik sayfası (canlı: `https://baret-stellar.vercel.app/privacy`), liste metni, kontrol listesi | Chrome ve AMO: 0.1.0 yayında (2026-12-19). Eklenti 0.1.1 (pilot provası düzeltmeleri) repoda hazır, güncelleme olarak yüklenecek ([`store-submission.md`](./store-submission.md) §5). Kalan: 0.1.1 yüklemesi (sahip) |
| TS.3 | Docs sitesi, kurulum rehberi, analytics | ✅ docs `https://baret-docs.vercel.app`, `/install`, Vercel Web Analytics (hepsi canlı, 2026-12-14) | Birkaç gün sonra analytics ekran görüntüsü (sahip) |
| TS.4 | Barındırılan mainnet analizi | ✅ canlı (2026-12-15): https://baret-api-mainnet.onrender.com/health → `pubnet`, `/health/ready` → `ready`; anahtarsız `/v1/analyze` → 401 | — |
| TS.5 | Kalıcı anahtarlar, anahtar başına sayılar | ✅ yeniden başlatma testi, `keys-report` | Pilot başına anahtar üretimi, ekran görüntüsü (sahip) |
| TS.6 | `agent-guard` 0.2.0 | ✅ npm'de (2026-12-15): https://www.npmjs.com/package/@stellar-thorn/agent-guard. 0.2.1 (pilot provası düzeltmeleri) `latest` (2026-12-18) | — |
| TS.7–9 | Pilot (10 oturum, 2 entegrasyon, read-out) | ✅ 10 oturum YouTube'da (liste dışı), 2/2 geliştirici entegrasyonu, notlar ve read-out: [`pilot/readout.md`](./pilot/readout.md) (2026-12-23). Şablonlar: [`pilot-templates.md`](./pilot-templates.md) | Bir haftalık takip (sahip) |

## TS.1: protocol 30

Ayrıntı ve kanıt: [`release-notes-protocol-30.md`](./release-notes-protocol-30.md). Özet:

- Kök neden doğrulandı: SDK < 16.4.0 / < 17.3.0, `getLatestLedger()` ve `getLedgers()`'ta `XDR Read Error: unknown StellarValueType member for value 3` veriyor. Simülasyon ve gönderim etkilenmiyor.
- Bozulan akışlar: NovaSwap ve LaunchPad onay senaryoları, Scrybe/Cortex x402 ödemesi, eklentinin x402 ödemesi, agent-guard spend-policy ödemesi, haftalık `chain-check`. ClaimHub etkilenmedi (5 Kasım oturumu bu yüzden onunla yapıldı).
- Seçim: her yerde `@stellar/stellar-sdk` ^16.4.1, `@x402/*` ~2.31.0, Node ≥ 22. 17.x'in XDR yeniden yazımı karar veren kodda sessiz davranış değişikliği riski taşıdığı için alınmadı.
- Yükseltmenin ortaya çıkardığı hata: SDK 16'da boş alan `null` geliyor; hesap ele geçirme dedektörü her `setOptions`'ı "master key kaldırıldı" sayıyordu. Düzeltildi (`apps/server/src/risk/detectors/account.ts`).
- Kontratlar ve mainnet kontratı değişmedi (`soroban-sdk` 30 dependabot dalı açık duruyor; gerek görülmedi).
- Yerel ortamda bulunan bir sorun daha düzeltildi: macOS'ta `AgentPrompt.tsx` ile `agentPrompt.ts` büyük/küçük harf yüzünden çakışıyor, showcase typecheck'i kırıyordu; ikincisi `agent-prompt-text.ts` oldu.

## TS.2: store

- Manifest: kullanılmayan `alarms` izni ve `x402.org` host izinleri çıkarıldı; analiz sunucusu (`baret-stellar.onrender.com`) store build'inde izinli, `localhost` yalnız dev build'de. Açıklama "Stellar testnet wallet…" ile başlıyor. Firefox: `data_collection_permissions.required = ["financialAndPaymentInfo"]` (önceki `[]` AMO'nun yeni kurallarına uymuyordu).
- Gizlilik politikası: showcase `/privacy` (`apps/showcase/src/pages/PrivacyPage.tsx`), footer'da link.
- **Chrome gönderimi (2026-12-16):** sahip New item olarak gönderdi; 2026-12-19'da yayında. Store "geniş host izni" uyarısı verdi; `activeTab` ya da site listesi önerisi uygulanmadı, çünkü dApp'lerin cüzdanı kendisi çağırabilmesi için sağlayıcının her sayfada hazır olması gerekir (diğer cüzdan eklentileri de böyle).
- Gönderim adımları, izin gerekçeleri, liste metni: [`store-submission.md`](./store-submission.md). AMO, küçültülmüş kod yüzünden kaynak arşivi ister; komutu orada.
- **Ağ (2026-12-14):** sahip önce mainnet'in açık kalmasını istedi, sonra "her şey SOW'a uygun olsun" dedi. SOW D1 eklentinin "açıkça testnet" etiketlenmesini, §4.1 de eklentinin denetime kadar testnet'te kalmasını söylüyor. Kontrolde arayüzde zaten ağ değiştirme olmadığı görüldü (kurulum hep testnet cüzdanı oluşturur). Sonuç: liste, manifest, `/install` ve `/privacy` testnet diyor; store build'i mainnet sunucu iznini istemiyor. Pubnet isteklerini mainnet sunucusuna yönlendiren ve anahtarı kendisi alan kod (`apps/extension/src/background/baret/analyze-key.ts`) birim testli altyapı olarak duruyor, kullanıcıya açık değil.

## TS.3: docs, kurulum, analytics

- Kurulum rehberi: `/install` tek sayfa. Store linkleri `InstallPage.tsx` → `STORE_LINKS`; dolunca store kurulumu öne geçer, geliştirici modu yedek kalır. Sayfa testnet uyarısını ve gizlilik linkini gösterir.
- Analytics: Vercel Web Analytics (`apps/showcase/src/main.tsx`; çerezsiz, sorgu dizesi ve `#` kısmı gönderilmeden atılır). `/privacy` sağlayıcıyı adıyla yazıyor. Vercel'de açıldı (2026-12-14); kod `main`'e girince sayım başlar. DataPocket da önerildi; genç bir servis olduğu ve işletenin/sunucu yerinin belirtilmediği için şimdilik eklenmedi.
- Showcase adresi: `https://baret-stellar.vercel.app` (Vercel projesi `baret-stellar`, `main` dalından otomatik yayın). `usebaret.com` başka projeye ait; SOW alan adı şart koşmuyor. Store'ların istediği gizlilik linki (`/privacy`), kurulum sayfası (`/install`), ziyaret sayısı ve pilot demoları buna bağlı. Web Analytics 2026-12-14'te açıldı; `/privacy` ve sayaç kodu ancak `feat/sow2` `main`'e girince yayına çıkar.
- Docs sitesi: `https://baret-docs.vercel.app` (Vercel projesi `baret-docs`, `main`'den otomatik yayın; `baret_docs/README.md` → Deploy).

## TS.4–TS.5: mainnet sunucusu ve anahtarlar

- `render.yaml` → `baret-api-mainnet`: `pubnet`, `starter` planı, `/var/data`'da 1 GB disk, `autoDeploy: false`, demo anahtarı yok, RPC URL'si panelden (`sync: false`). Adımlar: `DEPLOY.md` §1b. İlk deploy açılışta çöktü (prod kontrolü statik anahtar istiyordu); PR #69 üretilmiş anahtarları yeterli saydı.
- `/health` → `{"status":"ok","network":"pubnet"}`. RPC'ye ulaşılamazsa `/v1/analyze` hata döner, asla karar dönmez (`apps/server/test/api/network-binding.test.ts`).
- Yeniden başlatma, gerçek süreçle denendi (2026-12-11): iki pilot anahtarı, üç analiz, SIGTERM, aynı `BARET_DATA_DIR` ile yeniden başlatma → sayılar korundu. Yazım atomik (geçici dosya + `rename`).
- Anahtar başına rapor: `keys-report` (`DEPLOY.md` §1b). SOW'un istediği ekran görüntüsü bu tablodur.

## TS.6: agent-guard 0.2.0

- `network: "pubnet"` ve sunucu verilmemişse varsayılan `https://baret-api-mainnet.onrender.com`; `BARET_API_URL` önce gelir. Testnet varsayılanı 0.2.1'de `https://baret-stellar.onrender.com` oldu (önceden `localhost:8080`). Fail-closed değişmedi.
- **Yayından önce:** mainnet servisi canlı ve `/health` `pubnet` diyor (2026-12-15 doğrulandı); adres varsayılanla aynı, kodda değişiklik gerekmedi.
- Yayın: sahip, etkileşimli terminalde `cd packages/agent-guard && npm publish` (2FA). `prepublishOnly` typecheck + test + build'i koşar. 0.2.0 yayımlandı (2026-12-15); boş klasöre kayıt defterinden kuruldu, `baret --help` çalıştı, paket mainnet sunucusunu gösteriyor.
- Mainnet servisi canlı olunca kök `README.md` → "At a glance" (şu an "Testnet only") ve `LIMITATIONS.md` mainnet adresiyle güncellenir.

## Kanıtlar (SOW §6.1)

| Teslimat | Kanıt | Durum |
|---|---|---|
| D1 | Chrome ve AMO linki ya da gönderim onayı | ✅ ikisi de yayında, 0.1.0 (2026-12-19 doğrulandı): Chrome https://chromewebstore.google.com/detail/baret-for-stellar/efpbaelnjfblaedokgkfknoibbjdlpnl · Firefox https://addons.mozilla.org/en-US/firefox/addon/baret-for-stellar/ (AMO API `status: public`). `/install` sayfası store linklerini öne alır. Kalan: 0.1.1 güncellemesini yüklemek (sahip, [`store-submission.md`](./store-submission.md) §5) |
| D1 | Docs sitesi URL'si | ✅ https://baret-docs.vercel.app |
| D1 | Protocol 30 sürüm notu + test koşusu linki | ✅ [`release-notes-protocol-30.md`](./release-notes-protocol-30.md), CI ve canlı testnet koşusu linkli; tarayıcıda demo kaydı sahipte |
| D1 | Analytics ekran görüntüsü | ✅ [`evidence/d1-analytics-showcase.jpg`](./evidence/d1-analytics-showcase.jpg) (Vercel Web Analytics, son 30 gün, 2026-12-23) |
| D2 | Mainnet `/health` URL'si | ✅ https://baret-api-mainnet.onrender.com/health (2026-12-15) |
| D2 | npm'de agent-guard 0.2.0 | ✅ https://www.npmjs.com/package/@stellar-thorn/agent-guard (2026-12-15) |
| D2 | Bir agent'ın mainnet kararı aldığı kısa ekran kaydı | ✅ [`evidence/d2-mainnet-agent-verdict.mp4`](./evidence/d2-mainnet-agent-verdict.mp4) (2026-12-16): npm'deki `baret analyze`, canlı mainnet sunucusuna agent hesabının (`GD6PYZFO…`) iki imzasız işlemini sordu. 0,5 XLM ödeme → ALLOW, saldırgan imzacı ekleyip ana anahtarı sıfırlayan işlem → BLOCK (çıkış kodu 1). Hiçbir işlem imzalanmadı ve gönderilmedi |
| D2 | Anahtar başına sayıların ekran görüntüsü | ✅ [`evidence/d2-per-key-usage-mainnet.png`](./evidence/d2-per-key-usage-mainnet.png); 30 günlük kullanım raporu: [`usage-report-sow2.md`](./usage-report-sow2.md) |
| D3 | YouTube linkleri, oturum notları, geliştirici commit/tx linkleri, read-out | ✅ 10/10 oturum kaydı YouTube'da (tüm katılımcıların onayı var), notlar ve read-out: [`pilot/readout.md`](./pilot/readout.md). Geliştirici entegrasyonu 2/2: A-Identity [PR #111](https://github.com/getA-Identity/A-Identity/pull/111) (mainnet tx'leri) ve ArrivalPAY [a534ec3](https://github.com/nisabegum05-beep/ArrivalPAY/commit/a534ec3421b69e06910391799b28f4b4ad6c29bd) (testnet tx'leri); linkler read-out'ta |
