# Baret: yol haritası ve görev planı

> **Canlı takip dosyası.** Oturumlar arası süreklilik için tek kaynak: neyin yapıldığı, neyin kaldığı, alınan kararlar ve her görevin nasıl yapılacağı.
> **Her oturumun başında oku, her iş bitince güncelle.**
> Son güncelleme: 2026-09-20 · Taban: origin/main @ 1d60367 (PR'lar merge sonrası) + yerel, push edilmemiş görev commit'leri. Çalışma dizini: ayrı worktree BaretStellar-main (dal main), bkz. S0.

## 0. Bu dosyayı nasıl kullanırım

- Durum sözlüğü: ✅ bitti (kanıtla) · 🟡 kısmen · ⏳ yapılacak · ❓ karar/bilgi bekliyor · 🚫 bilerek yapılmayacak.
- Bir görevi ✅ yapmadan önce **Kabul** maddelerini karşıla ve **Kanıt** satırına dosya/commit/URL yaz.
- Her güncellemede en alttaki **Değişiklik günlüğü**'ne tarihli satır ekle.
- **Koda güven, bu dosyaya değil.** Bir görevin durumunu değiştirmeden önce kodu ya da canlı sistemi kontrol et; doğrulayamadığını "doğrulanmadı" diye yaz.
- [`AGENTS.md`](./AGENTS.md) kuralları geçerlidir: doküman protokolü (kod değişince ilgili dokümanı güncelle, `pnpm docs:check`), commit/PR **yalnız kullanıcı isterse**, commit mesajında araç imzası yok, başka bir oturum aynı ağaçta çalışıyor olabilir (düzenlemeden önce yeniden oku, başkasının değişikliğini ezme).
- Dil: bu dosya Türkçedir (iç işleyiş belgesi). Kod, yorum ve commit mesajı İngilizce.
- **Bu dosyada henüz var olmayan dosya yollarını backtick içinde `apps/...` biçiminde yazma:** `pnpm docs:check` var olmayan yolu hata sayar. Gelecekteki dosyaları düz metinle anlat.

## 1. Bağlam

- **Etkinlik:** Rise In × Stellar Pro Hackathon, İstanbul, 18-20 Eylül 2026. Baret **Scale Track**'te. Kullanıcı beyanı (2026-09-20): süre kısıtı yok.
- **Jüri kriterleri (6):**
  1. Fikir ve gerçek etki.
  2. Teknik: testnet'te gerçekten çalışan (mock/hardcoded değil), Soroban auth ve storage (instance/persistent/temporary) doğru kullanımı, mimari + **Scale Track için Mermaid diyagramı**. Passkey/smart wallet bonus.
  3. Ecosystem Fit: **Anchor ve yerel ödeme entegrasyonu diğer kalemlerden ağır basar**; Stellar SDK/CLI/**Skills referanslarının belgelenmesi**.
  4. UX (kripto bilmeyen kullanıcı için sezgisel).
  5. Traction ve süreklilik (gerçek kullanıcı, roadmap, SCF/InstaAwards niyeti).
  6. Sunum ve dokümantasyon (README, demo, test talimatı).
- **Jüri ile teyit edildi (kullanıcı, 2026-09-20):** gerçek bir TRY anchor **yok**; onun yerine **tr-mock-anchor** kullanılacak; **SEP-24 kullanılmayacak**.
- **tr-mock-anchor** (doğrulandı: canlı `stellar.toml` ve gerçek SEP-10/SEP-6 çağrıları, 2026-09-19):
  - Home domain `tr-mock-anchor.fly.dev`. SEP-1, SEP-6, SEP-10, SEP-12 (simüle), SEP-38. SEP-24 ve SEP-31 yok. Testnet, gerçek para hareket etmez.
  - `SIGNING_KEY = GDXYO6FJCNXZEWGXD54GT76FGFYLOLSOGSOJLNQ6WGHCGEQPO7NTE73M`. Varlık: USDC, issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.
  - **Bu USDC'nin SAC kimliği (`CBIELTK6…MXQDAMA`), Baret'in x402'de ödediği varlıkla birebir aynıdır** (hesaplayarak doğrulandı). Hikâye: TL → anchor → USDC → x402 ajan ödemesi, hepsi Baret korumalı.
  - Akış: `GET /auth?account=G…` (challenge) → `POST /auth {transaction}` (JWT) → `GET /sep6/deposit?asset_code=USDC&account=G…&amount=…&funding_method=bank_account` (IBAN + referans) → sandbox `POST /sep6/tx/{id}/simulate-bank-transfer {amount}` → `GET /sep6/transaction?id=` (poll, `completed`). Çekme: `GET /sep6/withdraw?asset_code=USDC&type=bank_account&amount=…` → `account_id` (hazine), `memo_type` (`id`), `memo`, kilitli kur, `id`; cüzdan tam tutarı o hesaba o memo ile öder.
  - Ön koşul: `G…` hesabı XLM ile fonlu **ve** USDC trustline'ı olmalı (yoksa yatırma `pending_trust`'ta kalır). Tutar limiti yok, %0.5 spread.
  - SEP-38'in tam yolları rehberde yazmıyor; `stellar.toml` ve `https://tr-mock-anchor.fly.dev/sep` rehberinden öğrenilir. Örnek istemci: `https://github.com/kaankacar/tr-mock-wallet` (tek dosya `index.html`).
  - Bir mock'tur (fly.dev): düşebilir/sıfırlanabilir (bkz. §8 R1).

## 2. Alınan kararlar

| # | Karar | Tarih |
|---|---|---|
| D1 | TRY anchor = tr-mock-anchor; SEP-24 yok; SEP-1/10/6 (+ SEP-38 isteğe bağlı) | 2026-09-20 |
| D2 | x402 **otomatik imza** analiz sunucusu kapalıyken de devam eder (yerel politika + zincir üstü tavan korur). README'de dürüstçe yazılır | 2026-09-19 |
| D3 | Varsayılan x402 tavanı 25 USDC/gün'ün altına iner. Önerilen: işlem başına 0.5, saatte 2, günde 5 USDC (kullanıcı "25 altına düşürebilirsin" dedi, sayıları 2026-09-20'de onayladı; uygulandı: T1.6) | 2026-09-19 |
| D4 | Render erişimi kullanıcıda; Render paneli ve `BARET_SIGNING_SECRET` gibi env işlemlerini kullanıcı yapar | 2026-09-19 |
| D5 | README, kaynaklar bölümü, demo ve sunucuyu ayık tutma **en sonda** (Faz F) | 2026-09-19 |
| D6 | passkey-kit **yükseltilmez** (stranded cüzdan + MerchantSpendPolicy uyumu doğrulanmadı); passkey yalnız `apps/wallet`'ta, zaman kutulu spike sonrası go/no-go | 2026-09-19 |
| D7 | Yeni bulgu kodları için tek katalog + drift testi (sunucunun workspace paketlerinden bağımsız olma kararı korunur) | 2026-09-20 |

## 3. Mimari özet

Ayrıntı: [`ARCHITECTURE.md`](./ARCHITECTURE.md) ve `docs/architecture/*`. Kısaca:

- **Aynı motor 4 yüzeyde:** MV3 tarayıcı cüzdanı (`apps/extension`, asıl ürün), HTTP analiz API'si (`apps/server`, anahtarlı; `POST /v1/keys` ile ücretsiz anahtar), agent SDK+CLI (`packages/agent-guard`), MCP araçları.
- **Sunucu güven sınırı değildir.** Eklenti karar verir; sunucuya ulaşamazsa "korumasız imza" advisory'si gösterir. x402 tavanlarını kendi IndexedDB'sinde uygular.
- **Tavan zincirde de:** `MerchantSpendPolicy` (Soroban, v2, testnet `CCL7DJY2…S7MPNH`), passkey-kit smart wallet'a `Policy` signer olarak bağlanır; merchant başına alt anahtar. Kurulum **best-effort** ve ilk elle onaydan sonra.
- **Ödeme yapan akıllı cüzdan `C…`'dir**, kimlik/gas hesabı `G…` authority'dir (bu, anchor entegrasyonunda köprü gerektirir, bkz. T2.6).
- Sunucu kontrat/eklenti/showcase arasındaki **elle senkron aynalar** `AGENTS.md`'de listelidir (sunucu `domain/*` ↔ swig-guard tipleri, attestation, policy şeması, `PaymentRequirements`).

## 4. Taban durum (2026-09-20, `origin/main` @ `89395f5`)

| Konu | Durum | Kanıt / not |
|---|---|---|
| Sunucu canlı ve güncel | ✅ | `/health`, `/v1/meta`, `/openapi.json` 200; ilk istek 0.5 sn (uyanıktı). Canlı meta: `attestation.enabled=false`, `x402.enabled=false` |
| Herkese açık geliştirici API'si (`/v1/keys`, anahtar başı limit, CORS, OpenAPI, `/developers` portalı, agent prompt) | ✅ | PR #40, #42, #43 |
| Doküman seti yenilendi + `pnpm docs:check` (CI'da ayrı iş) | ✅ | PR #41; `docs:check OK (38 markdown, 31 env)` |
| PR #39 (Freighter x402), #21 (eski dokümanlar) | ✅ merge | |
| CI (`main`) | ✅ yeşil | son 4 koşu başarılı |
| Dockerfile filtresi, eski `openapi.yaml` kalıntısı | ✅ düzeldi | Dockerfile `@stellar-thorn/server` filtresini kullanıyor; eski `openapi.yaml` silinmiş |
| Sahte sayaçlar (Scrybe `ORACLE_STATS` "48,210", `RECENT_QUESTIONS`) | ✅ silindi (T1.1) | `apps/showcase/src/sites/scrybe/Scrybe.tsx` |
| Eklenti analiz timeout'u 25 sn (Render cold start ≈ 30 sn) | ✅ 45 sn + ısıtma + Retry/basılı tutma (T1.2) | `apps/extension/src/background/baret/analyze-client.ts` |
| Attestation eklentide/showcase'te doğrulanmıyor; canlıda kapalı | ⏳ | `docs/implementation-status.md` §1 |
| Stellar SDK sürümleri | ✅ SOW2 (2026-12-11) | Hepsi `^16.4.1` (protocol 30 ledger header'ını okuyan ilk 16.x); bkz. [`docs/release-notes-protocol-30.md`](./docs/release-notes-protocol-30.md) |
| SEP-1/6/10 (anchor) kodu | 🟡 SEP-10 tanıyıcı + giriş, SEP-1 toml, SEP-6 `/info`, Options → Anchors var (T2.1, T2.2); yatırma/çekme, kayıtlar, çekme koruması ⏳ | `apps/extension/src/background/sep/` |
| `spend_log` sınırsız `Vec` (kontrat) | ✅ v2'de sınırlı (T3.1, 2026-10-02); eklenti v2'de (T3.2, 2026-10-11) | `contracts/contracts/merchant-spend-policy/src/lib.rs` |
| Varsayılan tavan 1 / 5 / **25** USDC | ✅ 0.5 / 2 / 5 (T1.6) | `apps/extension/src/background/x402/handlers.ts` |
| Mandate yenileme hatası (zincir tarafı yenilenmiyor) | ✅ düzeltildi, canlı doğrulama T0.7'de (T1.5) | `docs/implementation-status.md` §4, `LIMITATIONS.md` |
| Zincir üstü alt anahtarın canlı uçtan uca doğrulaması | ⏳ yeniden koşulmadı | `contracts/contracts/merchant-spend-policy/DEPLOYMENT.md` |
| `baret_docs` (içerik güncel) deploy tanımı | ⏳ yok | `ARCHITECTURE.md` §7 |
| Mermaid diyagramı, Skills referansları, canlı demo/video linki, roadmap/SCF-InstaAwards niyeti (README) | ⏳ | Faz F |

**Doğrulanmayanlar** (görevlerde ele alınır): Render free diskinde `keys.json` kalıcılığı (dokümana göre kalıcı değil), testnet sıfırlanma sıklığı, Docker derlemesi, SW askıya alma davranışı, WebAuthn'in eklenti origin'inde çalışması, tr-mock-anchor'ın değerlendirme sonuna kadar ayakta kalması.

## 5. Her görev için ortak kurallar (tanım-tamam)

1. **Dal:** görev başına ayrı dal (`feat/…`, `fix/…`, `docs/…`). Commit/PR yalnız kullanıcı isterse; imza satırı yok.
2. **Önce test/fixture:** ayrıştırıcı ve doğrulayıcılar için hermetik birim test (ağ yok). Canlı anchor/sunucuya karşı ayrı "duman testi" yazılırsa CI'da atlanır.
3. **Sınırlarda Zod, fail-closed:** yeni güvenlik kontrolünün varsayılanı reddetmektir; veri yoksa izin verme.
4. **Doküman protokolü:** `docs/README.md` "Kod ↔ doküman" tablosundaki ilgili dokümanları güncelle; ⏳↔✅ satırını `docs/implementation-status.md`'de çevir; `pnpm docs:check` çalıştır.
5. **Doğrulama:** `pnpm typecheck` (önce `pnpm build:guard && pnpm --filter @stellar-thorn/wallet-adapter build`), ilgili paket testleri, eklenti/showcase için **tarayıcıda elle doğrulama** (otomatik UI testi yok).
6. **Kabul:** her görevde yazılı; sonuç mesajında hangi dokümanların güncellendiği söylenir.
7. **Yeni eklenti RPC'si:** önce `packages/ext-protocol/src/index.ts`, sonra `apps/extension/src/background/messaging/handlers.ts`. Gizli anahtar yalnız SW belleğinde; loglama/taşıma yok.
8. **Yeni `/v1` rotası:** `apps/server/src/api/openapi.ts` + `apps/showcase/src/pages/developers/endpoints.ts` + `baret_docs` (AGENTS.md).

## 6. Görevler

### Faz S: Çalışma ortamı ve PR hijyeni

#### S0. Çalışma dizinini senkronla ✅ (ayrı worktree)
- **Bulgu (2026-09-20):** yerel dal docs/render-x402-merchant-secret @ `349d8ab`, `origin/main`'in gerisinde; 96 commit'lenmemiş değişiklik var (64 değişmiş/silinmiş + 32 takipsiz). Karşılaştırdım: **86'sı `origin/main` ile birebir aynı** (iş zaten GitHub'da); farklı olan tek dosya `DEPLOY.md` (yerel daha eski); yalnız yerelde olan `2026.06._Instawards SOW - Ezgin's Project.docx`. Kayıp iş görünmüyor.
- **Karar (kullanıcı: "main'de kalabiliriz"):** eski ağaçta iki başka `claude` oturumu açıktı (cwd o dizin); `AGENTS.md` "Eşzamanlı çalışma" gereği o ağaçta stash/dal değişikliği **yapılmadı**. Bunun yerine `main`'i **ayrı bir git worktree**'de açtım: dizin `BaretStellar-main` (eski dizinin yanında, aynı `.git`), dal `main`, `HEAD == origin/main` (`89395f5`).
- **Sonuç:** tüm çalışma bu worktree'de yapılır; `PLAN.md` de burada. Eski ağaç (dal docs/render-x402-merchant-secret, 96 commit'lenmemiş dosya, 86'sı `origin/main` ile birebir aynı) **olduğu gibi** duruyor; kullanıcı isterse temizler. `main` dalı bu worktree'de çıkış yapılmış olduğu için eski ağaçta `git checkout main` "already checked out" verir (beklenen).
- **Kabul:** ✅ `git worktree list` iki ağacı gösterir; `git status` temiz (PLAN.md hariç); temel çizgi: `pnpm typecheck` yeşil, testler yeşil (ext-protocol 3, baret-adapter 3, swig-guard 16, server 165, agent-guard 16, wallet 16, eklenti 89).

#### S1. Bekleyen PR'lar ✅ (üçü bilerek açık)
- ✅ #39, #21, #40-#43 merge edilmişti.
- ✅ **Merge edildi (2026-09-20, kullanıcı onayıyla, merge commit, sırayla):** #22 (`soroban-sdk` 25→27.0.6), #17, #9, #8 (Actions sürümleri), #15, #14, #13 (`baret_docs`). Hepsi `MERGEABLE/CLEAN` idi, `main` korumasız. Sonrasında `main`'in son CI koşusu **başarılı** (öncekiler eşzamanlılık yüzünden iptal edildi).
- ⏳ **Bilerek açık bırakıldı (kırmızı):** **#12** (next 16.3) ve **#11** (eslint 10): Docs CI başarısız; **#24** (43 paket): Node CI + Vercel başarısız. Kapatma kararı kullanıcıda; gerekirse paket paket denenir.
- **Yan etkiler (giderildi):** (1) Dependabot Action sürümlerini yalnız o anda var olan işlerde yükseltmişti; sonradan eklenen işler `@v4`'te kaldı → hizalandı. (2) #22 sonrası `payment-guard` test anlık görüntüleri yeniden üretildi (protocol_version 25→27) → commit'lendi. (3) `check-secrets.mjs` izlenen dosya olunca kendi PEM etiketini yakaladı → düzeltildi.
- **Kanıt:** rebase sonrası kontrat komutları yeşil, wasm hash'i değişmedi (`9ba6094c…`), typecheck temiz, `docs:check`/`secrets:check` OK.

### Faz 0: Zemin

#### T0.1 Deploy hattı ✅
- Kanıt: 2026-09-20 canlı `/health` 200, `/v1/meta` 200, `/openapi.json` 200. Ek: `/health`'e commit sha eklemek isteğe bağlı (yapılmadı).
- Not: canlı `keyIssuance.persistent: true` yalnız "klasör yazılabilir" demek; Render free diski kalıcı değildir (F2'de ele alınır).

#### T0.3 Bulgu kodları için tek katalog + drift testi ✅ (D7)
- **Yapıldı (2026-09-20, commit'lenmedi):** swig-guard'da `RISK_FINDING_CODES` (sunucunun döndürdüğü kodlar; eksik olan `SET_OPTIONS_RISKY` eklendi) ve `CLIENT_FINDING_CODES` (`ANALYZE_UNREACHABLE`, `X402_ASSET_NOT_ALLOWED`) çalışma zamanı dizileri; `ServerFindingCode`/`ClientFindingCode` tipleri. `apps/server/test/domain/finding-codes.test.ts` sunucu kataloğu ↔ swig-guard listesini karşılaştırır (bir kodu silerek **testin gerçekten kırıldığı doğrulandı**). Dört üretici nokta `satisfies ClientFindingCode` ile tiplendi (eklenti `analyze-client.ts` ve `handlers.ts`, showcase `analyze.ts`, agent-guard `agent.ts`).
- **Kanıt:** `pnpm typecheck` yeşil; swig-guard 16, agent-guard 16, eklenti 89 test yeşil; yeni test 3/3. Güncellenen dokümanlar: `AGENTS.md` (aynalar), `docs/architecture/packages.md`, `docs/architecture/server.md` §15, `packages/swig-guard/README.md`.
- **Plandan sapma (gerekçeli):** `ANALYZE_UNREACHABLE` mesajı **tek yardımcıdan üretilmedi**: üç yüzeyin metni bilerek farklı (eklenti "Sign only if you trust this dApp", showcase, agent-guard "allowOffline"); metin birleştirmek davranış değiştirir ve T1.2'nin konusu. Showcase'in payload tipi kopyaları ve `/developers` portalının kendi `RiskFinding` tipi (genel API şeklini modeller) **bırakıldı**; yalnız üretici nokta tiplendi.
- **Açık kalan (T0.3 kapsamı dışı):** `(string & {})` kaçış kapısı forward-compat için bilerek duruyor.

#### T0.4 Stellar SDK sürüm birleştirme 🚫 (ertelendi, gerekçeli)
- **Karar (2026-09-20):** yapılmıyor. Kanıt (çalıştırılarak doğrulandı):
  - Doğrudan bağımlılıklar: eklenti 16.2.0; sunucu, showcase, cüzdan, agent-guard, swig-guard, adapter 15.1.0.
  - Kilit dosyada tek sürüm **elde edilemez**: `passkey-kit` 0.14.0 kendi içinde SDK 14.6.1, `@x402/stellar` 2.14.0 SDK 14.6.1, eklentideki bir bağımlılık 16.0.0-rc.1 çekiyor (`pnpm why`). Bunları `overrides` ile zorlamak bu kütüphaneleri kırabilir.
  - İki majör de bizim ihtiyacımız olan API'yi **aynı** sunuyor: `WebAuth.{buildChallengeTx, readChallengeTx, verifyChallengeTxSigners, verifyChallengeTxThreshold, gatherTxSigners, verifyTxSignedBy}`, `Keypair.verify`, `hash`. `buildChallengeTx` + `readChallengeTx` turu her iki sürümde çalıştı.
  - Sunucuyu 16'ya çekmek Render'da çalışan kodu değiştirir ve kullanıcıya hiçbir şey kazandırmaz.
- **Sonuç:** T1.3 (attestation) ve T2.1 (SEP-10) yalnız iki majörde de bulunan API'leri kullanır (`Keypair.verify`, `hash`, `WebAuth.readChallengeTx`). Kod eklenti (16.x) ve agent-guard (15.x) arasında paylaşılacaksa bu kısıt geçerlidir.
- **Yeniden değerlendir:** ancak bir görev 16'ya özgü bir API'ye ihtiyaç duyarsa.

#### T0.5 CI ve altyapı ✅ (kısmen ertelendi, gerekçeli)
- ✅ Önceden: docs-check işi, Dockerfile filtresi, eski `openapi.yaml` silindi.
- ✅ **Kontrat CI'ı (2026-09-20, commit'lenmedi):** `cargo fmt --check`, `clippy -D warnings` (yalnız `merchant-spend-policy`), `cargo test`, `wasm32v1-none` release derlemesi. CI'da kullanılan komutların **tamamı kökten yerelde çalıştırıldı** (fmt temiz, clippy temiz, 14 + 26 test yeşil, wasm derleniyor). İş adı ("Contracts (cargo test)") **bilerek değiştirilmedi** (zorunlu durum kontrolü tanımlı olabilir).
  - `cargo fmt --all` üç kontrat kaynağını ve eski `payment-guard`'ı biçimlendirdi. **Wasm hash'i biçimlendirmeden önce ve sonra birebir aynı** (`9ba6094c…c098e55`, `merchant_spend_policy.wasm`), yani davranış değişmedi. Bu yerel derlemenin hash'i README'deki dağıtılmış hash'le (`122e762a…`) aynı olmayabilir; nedeni (araç zinciri) doğrulanmadı ve T3.1 deploy kaydında ele alınır.
  - 4 clippy uyarısı düzeltildi (test'lerde gereksiz `try_into`, vendored `Error` enum'u için gerekçeli `allow`).
  - `payment-guard` clippy kapsamı **dışında** (eski, ürün dışı; kullanımdan kalkmış `Events::publish` API'si 3 hata veriyor). Onu düzeltmek ürün değeri katmaz.
- ✅ **Secret taraması:** `scripts/check-secrets.mjs` + `pnpm secrets:check` + CI'da ayrı `secrets` işi. Checksum doğrulayan Stellar seed taraması, `baret_` anahtarı ve PEM. 7 sentetik senaryo (geçerli seed → 1, bozuk checksum → 0, izin işareti → 0, iki satır yukarıdaki işaret → 1, API anahtarı → 1, PEM → 1, temiz → 0) ve gerçek depo (543 dosya) doğrulandı. Depoda **yalnız iki** bilerek herkese açık demo anahtarı var (`DEMO_ISSUER`, `USDC_DRAINER`, showcase `transactions.ts`); ikisi `secret-scan: allow <neden>` ile işaretlendi.
- 🚫 **Ertelendi:** (a) gerçek ESLint: bir kerede yüzlerce uyarı üretir ve yeni özellik işini geciktirir; özellik fazlarından sonra ele alınır. (b) showcase `test` script'i: 0 test varken anlamsız; T1.1/T1.2 showcase'e test eklerken açılır. (c) `DELTAG_*` adları bilerek korunur (belgeli miras).
- ❓ **Doğrulanmadı:** Docker derlemesi (bu makinede `docker` yok); `frozen-lockfile` + kısmi manifest kopyasıyla derleme.
- **Kanıt:** `pnpm docs:check` OK, `pnpm secrets:check` OK, showcase typecheck yeşil, server 20 dosya / 168 test yeşil. CI YAML `js-yaml` ile geçerli ayrıştırıldı (GitHub'da koşmadı; ilk push'ta bakılacak).
- **Doküman:** `AGENTS.md` (Komutlar), `README.md` (Useful commands), `ARCHITECTURE.md` (scripts satırı), `docs/README.md` (Otomatik denetim), `docs/architecture/packages.md` (CI cümlesi), `contracts/README.md`.

#### T0.6 Testnet dayanıklılığı ✅
- **Yapıldı (2026-09-20, commit'lenmedi):** `pnpm --filter @stellar-thorn/server chain-check` (`apps/server/src/scripts/chain-check.ts`): (1) MerchantSpendPolicy'de salt-okunur `get_allowance` **simüle eder** (`Error(Contract, #3)` = kontrat çalıştı; restore gerekmesi veya kontratın yokluğu = FAIL), (2) eklentinin `smart-wallet-config.ts`'inden okuduğu smart-wallet wasm hash'inin varlığını, (3) x402 USDC token kontratının varlığını denetler. Sorun varsa çıkış 1. Haftalık ve elle koşulan `.github/workflows/testnet-health.yml` (GitHub'da henüz koşmadı).
- **Kanıt (canlı testnet, 2026-09-20):** üç kontrol de OK: politika kontratı yanıt veriyor, smart-wallet wasm ≈ 177.9 gün, USDC ≈ 140.0 gün TTL. Başarısız yol da doğrulandı (`--min-days 1000` → WARN + çıkış 1). 8 birim testi (sınıflandırma mantığı) yeşil; server 21 dosya / 176 test yeşil; `docs:check` ve `secrets:check` OK.
- **Önemli gözlem:** public testnet RPC, MerchantSpendPolicy'nin kendi instance ve wasm kayıtları için `liveUntilLedgerSeq: 0` döndürüyor, oysa kontrat çalışıyor (simülasyon mantığa ulaşıyor, restore yok). Nedeni **doğrulanmadı**; betik 0'ı "TTL bilinmiyor" sayıp canlılığı simülasyonla ölçer. Kontratın TTL'i bu yüzden RPC'den okunamıyor; `stellar contract extend` ile düzenli uzatmak güvenli olur (DEPLOYMENT.md'de komutlar).
- **Yapılmadı (bilerek):** TTL'i otomatik uzatan anahtarlı bir "keeper" (gizli anahtar gerektirir); yeniden deploy prosedürü zaten `DEPLOYMENT.md`'de.
- **Doküman:** `contracts/contracts/merchant-spend-policy/DEPLOYMENT.md` (yeni "Liveness and TTL" bölümü), `docs/architecture/server.md`, `apps/server/README.md`, `AGENTS.md`, `README.md`.

#### T0.7 Zincir üstü uçtan uca canlı doğrulama ✅ (kullanıcı 2026-09-20'de geçtiğini bildirdi; tx hash'leri ve mandate yenileme adımı kayda geçmedi)
- **Neden:** README'nin ana iddiası (tavan zincirde uygulanır) canlı testnet'te yeniden koşulmadı (`DEPLOYMENT.md` "End-to-end verification").
- **Adımlar:** listeyi çalıştır (smart wallet deploy → yeni merchant'a ilk x402 ödemesi → `set_allowance` + `add_signer` işlemleri → limit üstü ödemenin reddi → mandate yenileme testi); sonucu tarih, cüzdan adresi ve işlem hash'leriyle `DEPLOYMENT.md`'ye yaz.
- **Riskler → önlem:** UI gerektirir (kullanıcıyla birlikte); passphrase önbelleği 5 dk TTL → adımları ardışık yap; sonucu T1.5'in mandate-yenileme hatasıyla ilişkilendir.
- **Kabul:** kayıtlı, tekrarlanabilir bir doğrulama; sonuç `docs/implementation-status.md` §4'e yansır.

### Faz 1: Güvenlik ve dürüstlük

#### T1.1 Sahte/uydurma veriler ✅
- **Yapıldı (2026-09-20):**
  - Scrybe'den `ORACLE_STATS` ("48,210 Questions answered", "0.9s", "100%") ve `RECENT_QUESTIONS` (sahte "just now/12s ago" akışı) bileşenleriyle birlikte **silindi**. Gerçek bir sayaç yerine hiçbir şey konmadı: gerçek veri için kalıcı bir sunucu deposu yok, uydurma yerine yokluk daha dürüst. Oturumun gerçek konuşması zaten cevap kartlarında (makbuz ve işlem hash'iyle) görünüyor.
  - "Example answers" kartları "Settled in 0.8s · proof on-chain" diyordu (gerçek yerleşim değil) → "Illustration · not a live receipt"; alt yazı, demo oracle'ın hazır metinlerle cevap verdiğini ("Echo" dahil), ödeme ve makbuzun gerçek olduğunu söylüyor (sunucu kodundan doğrulandı: 5 anahtar kelimeli hazır cevap, yoksa `Echo (n chars)`).
  - `SiteShell`'e sağ altta **"Fictional demo dApp · its numbers are made up"** rozeti (5 kurmaca dApp'in hepsi bu çerçeveyi kullanıyor); `pointer-events-none`, mobilde kısa metin.
  - Hub'daki "Liquid staking · 14% APY" → "Liquid staking": 14% hiçbir yerle örtüşmüyordu (güvenli havuz 7.x%, tuzak havuz 48%); kurmaca rakam kartta gereksizdi.
  - `apps/showcase/index.html` anahtar kelimesi "PaymentGuard" → "MerchantSpendPolicy".
- **Kanıt:** showcase typecheck ve production build yeşil; başsız Chromium ile ekran görüntüleri (Scrybe, OrbitYield masaüstü, NovaSwap 390 px) ve DOM dökümü: sahte metinler yok, rozet görünüyor ve mobilde "Showcase" düğmesiyle çakışmıyor. `docs:check`/`secrets:check` OK.
- **Kanıt sınırı:** Scrybe'deki örnek kartlar `whileInView` animasyonu yüzünden başsız yakalamada `opacity:0` kalıyor (önceden de böyleydi); yeni metin DOM'da doğrulandı, kartın görsel hâli gerçek tarayıcıda **görülmedi**. Koyu tema ve diğer dört kurmaca site için rozet ayrıca ekran görüntüsüyle doğrulanmadı (aynı bileşen).
- **Açık gözlem (kapsam dışı):** NovaSwap'ın grafik kartı 390 px genişlikte sağa taşıyor ("1H" kesiliyor); T1.1 ile ilgisiz, önceden var. İstenirse ayrı küçük bir düzeltme.
- **Doküman:** `docs/architecture/clients.md` §1.3, `docs/implementation-status.md` §5. (`docs/showcase-briefs.md` ve `apps/showcase/README.md` bu rakamlardan söz etmiyor, değişmedi.)

#### T1.2 Offline, cold-start ve kopyalar ✅
- **Bulgu (doğrulandı):** eklenti timeout'u 25 sn, Render cold start ≈ 32 sn (ölçüldü) → uyuyan sunucuda ilk imza "korumasız" advisory'sine düşüyordu; advisory'de Sign tek tıkla açıktı. Popup'taki "Sign stays locked…" metni ise **doğruydu** (yalnız analiz RPC'si istisna fırlatınca geçerli, `analysis` null, buton kilitli); çelişki offline yolundaydı. Showcase'teki "won't sign unchecked" metni yanlıştı (o sayfa hiç imzalamıyor).
- **Yapıldı (2026-09-20):**
  - `analyze-client.ts`: zaman aşımı 25 → **45 sn** (`ANALYZE_TIMEOUT_MS` dışa aktarıldı), `warmUpAnalyzer()` (`GET /health`, 5 dk'da en fazla bir kez, hatalar yutulur); offline bulgu metni "Retry, or sign only if you trust…" diyor.
  - `wallet-standard/handlers.ts`: `ws.connect` başında `void warmUpAnalyzer()` (imzadan önceki doğal adım).
  - `popup/SignRequest.tsx`: analiz 6 sn'yi geçerse "The analyzer is waking up… up to 30 seconds"; offline'da **Retry** düğmesi + imza için **1,5 sn basılı tutma** (`HoldToSignButton` genelleştirildi: `bad`/`warn` tonu); yeniden denemede eski sonuç temizleniyor; `overridden` bayrağı offline imzada da history'ye yazılıyor.
  - Showcase: `baret/analyze.ts` 45 sn zaman aşımı + yanlış metin düzeltildi; Scrybe'de ilk istek 6 sn'yi geçerse "demo server is waking up" ipucu.
  - **D2 korundu:** x402 otomatik imza yolları analyzer'ı hiç çağırmıyor (kod taranarak doğrulandı: `analyzeTransaction` yalnız popup'ın analiz RPC'sinden çağrılıyor), bu görevden etkilenmez; `LIMITATIONS.md`'ye dürüstçe yazıldı.
- **Kanıt:** yeni `analyze-client.test.ts` (6 test: başarı, HTTP hatası, ağ hatası, **35 sn'de hâlâ bekliyor / 45'te vazgeçiyor**, ısıtma tekrar önleme + hata yutma); zaman aşımını 25'e çevirince **2 test gerçekten kırıldı** (mutasyonla doğrulandı, geri alındı, dosya yedekle birebir aynı). Eklenti 16 dosya / 95 test, extension + showcase typecheck, Chrome ve Firefox build'i, `docs:check`, `secrets:check` yeşil. Popup, geçici bir harness'la (sahte RPC) başsız Chromium'da çekildi: offline (uyarı + Retry + turuncu basılı-tutma düğmesi), yavaş başlangıç (6 sn sonra ipucu, Sign kilitli), normal yol ve erken analiz (ipucu yok). Harness silindi, depoya girmedi.
- **Kanıt sınırı:** gerçek eklenti tarayıcıya yüklenip uçtan uca denenmedi (`ws.connect` ısıtması ve basılı tutmanın gerçek imza akışı dahil); basılı tutma mantığı önceki bloklu-imza düğmesiyle aynı kod. Koyu tema harness'ta uygulanmadı (`theme` parametresi çalışmadı), koyu tema doğrulanmadı. "Hold to sign anyway" etiketi dar düğmede iki satıra kırılıyor (bloklu durumdaki mevcut düğmeyle aynı düzen).
- **Yapılmadı (bilerek):** Cortex'e "sunucu uyanıyor" ipucu (bileşeni yalnız faz alıyor, ayrı iş); popup açılırken ısıtma (ek RPC gerektirir, `ws.connect` yeterli görüldü); ısıtmanın kalıcı önbelleği (SW her uyandığında sıfırlanır, 5 dk kuralı yalnızca bellekte).
- **Doküman:** `docs/extension-architecture.md`, `docs/implementation-status.md` §2.2, `LIMITATIONS.md`, `docs/wallet-spec.md` (durum tablosu), `ARCHITECTURE.md` §4.2, `docs/architecture/clients.md` §1.4.

#### T1.3 Attestation uçtan uca ⏳
- **Hedef:** eklentinin sunucu kararını Ed25519 imzasıyla doğrulaması ("sahte `safe:true`" riskini kapatmak).
- **Adımlar:** (1) tarayıcı-güvenli doğrulayıcı yaz (`node:crypto` yerine SDK `hash`; `agent-guard`'daki kodu paylaşılan bir modüle çıkar, `swig-guard` SDK'sız kalır); (2) sunucu ile doğrulayıcı için **ortak test vektörü** (kanonik payload birebir); (3) `signedAt` tazelik penceresi; (4) açık anahtarı eklentiye **pin'le** (sunucudan öğrenmek TOFU); (5) imza kapsamını `reasons` ve `estimatedChanges`'i de içerecek şekilde **v2 (sürümlü)** genişlet; (6) canlıda `BARET_SIGNING_SECRET` ayarla (D4, kullanıcı).
- **Riskler → önlem:** eski/imzasız sunucu → ilk sürümde eksik attestation **uyarı**, blok değil; kanonik payload değişimi `agent-guard` ile kırılır → sürüm alanı + iki tarafta aynı PR; Zod şeması bir finding'e şema dışı alan eklenirse alanı siler ve özet tutmaz (sunucu tuzağı) → test ekle.
- **Bağımlılık:** T0.1 ✅ (T0.4 ertelendi; yalnız iki SDK majöründe de bulunan API'ler kullanılır).
- **Kabul:** yanlış/eksik imzada eklenti uyarır; sunucu imzasıyla vektör testi geçer; canlı meta `attestation.enabled=true`.
- **Doküman:** `docs/x402-defense.md` §10, `docs/architecture/server.md` §13, `packages/agent-guard/README.md`, `docs/implementation-status.md` §1, `LIMITATIONS.md`.

#### T1.4 Sunucu küçük kalanlar ✅
- ✅ Önceden: anahtarlar, anahtar başı limit, CORS, OpenAPI, portal.
- **Her madde önce koda bakılarak değerlendirildi (2026-09-20):**
  - **Düzeltildi:** analiz sonucu kendi cevap şemasını geçemeyince `500` cevabı Zod `issues`'ı istemciye yansıtıyordu (AGENTS.md "iç hata detayını yansıtma" kuralı). Artık genel `"Response validation failed"`; ayrıntı yalnız logda. İstek gövdesi hatasındaki (`400`) `details.issues` bilerek kaldı (çağıranın kendi girdisi).
  - **Düzeltildi:** `/demo/cortex` facilitator'a ulaşılamayınca `502`'de `err.message`'ı `detail` olarak dönüyordu; o mesaj **facilitator URL'ini** içeriyor. Kaldırıldı (logda kalıyor).
  - **Düzeltildi:** `/demo/scrybe`'de `buildRequirements` hatası yakalanmıyordu; global işleyici sızdırmıyordu ama yanlış durum veriyordu (`500`). Artık Cortex ile aynı `502 {error:"Couldn't build payment requirements"}`.
  - **Sorun değil:** batch `Promise.all` en fazla 25 işlemle sınırlı ve limit bütçesinden 25 hak düşülüyor (`chargeBatch`); concurrency sınırı eklenmedi. `X402_MEMO_MISSING` yalnız `policy.requireMemo` açıkken üretilir (varsayılan kapalı).
  - Bilerek bırakıldı: demo satıcılarda verify/settle `detail` alanı (facilitator sebebi), çünkü showcase kullanıcıya "Settle failed: …" olarak gösteriyor.
- **Kanıt:** yeni `test/api/analyze-response-check.test.ts` (2) ve `test/api/demo-routes.test.ts` (3). **Üç düzeltme geri alınınca 3 test gerçekten kırıldı**, dosyalar yedekle birebir aynı geri yüklendi. Test loglarında URL'in yalnız sunucu logunda kaldığı görüldü.
- **Yan bulgu (T1.6'nın kaçağı):** `docs/architecture/server.md`'de "drift: 0,5 USDC" eski kalmıştı (virgüllü yazım aramamı atlatmıştı); ayrı commit'te düzeltildi.
- **Doküman:** `docs/architecture/server.md` §14 (sızıntı kuralları) ve §15 (test listesi).

#### T1.5 Mandate yenileme hatası ✅ (canlı doğrulama T0.7'de)
- **Kök neden (koddan doğrulandı):** süresi dolan mandate'in satırı `status:"active"` kalıyor (yalnız `expiresAt` geçmişte), `isFirstApproval` ise `status === "pending"`'e bakıyor → yenilemede `false`; eski `provisionRealSubKey` yalnız `isFirstApproval` iken çağrılıyordu. Zincirdeki `set_allowance` süresi ve alt anahtarın `Temporary` signer süresi mandate ile birlikte dolduğu için eklenti eski alt anahtarı kullanmaya devam ediyordu. Ek bulgu: `ext-protocol`'teki yorum "süresi dolan mandate `pending` olur" diyordu (yanlış, hatanın kaynağı) ve "sonraki elle onay yeniden dener" iddiası da yanlıştı: ilk kurulum başarısız olursa da yeniden denenmiyordu.
- **Yapıldı (2026-09-20):**
  - Yeni modül `swig/sub-key-lifecycle.ts` (`refreshSubKeyAfterApproval`): elle onaydan sonra, mandate lapsed **ya da** merchant'ın alt anahtarı yoksa yeni alt anahtar kurar; eskisini yerelde `revoked` yapar, `rotation` artar, önbellekten atar. Canlı mandate + geçerli alt anahtar (Strict'te tekrar onay) → dokunmaz.
  - Başarısızlıkta (RPC, parola önbelleği yok): eski alt anahtar emekliye ayrılır (yoksa her otomatik ödeme zincirde reddedilirdi), ödemeler admin anahtarına düşer (ilk kurulum başarısızlığıyla aynı, belgeli durum) ve **Activity'de uyarı** çıkar. Önceden yalnız `console.warn` vardı.
  - `txSignHandler`: mandate'in canlı olup olmadığı **terfiden önce** okunuyor (terfi her mandate'i canlı gösterir); `provisionRealSubKey` kaldırıldı, kullanılmayan import'lar temizlendi. `ext-protocol` yorumu düzeltildi.
  - Ödün (bilerek): eski signer zincirde `remove_signer` ile silinmiyor (mandate ile aynı süre sonunda kendiliğinden düşer; `set_allowance` politikayı yeni anahtara bağladığı için eski anahtar zaten `WrongSigner` alır). Ekstra işlem ve ücret harcanmadı.
- **Kanıt:** 11 yeni test. `sub-key-lifecycle.test.ts` (7): ilk kurulum, lapsed yenileme, canlı mandate'te dokunmama, alt anahtarsız yeniden deneme, başarısız yenileme (eski emekli + uyarı), parola önbelleği yok, ilk kurulum başarısızlığı. `tx-sign-mandate.test.ts` (4): `tx.sign` lapsed/canlı/ilk onay için doğru `mandateWasLive`, stale nonce'ta dokunmama. **İki mutasyon gerçekten test kırdı:** orijinal hata geri getirilince (var olan anahtar her zaman korunur) 3 test, liveness'ı terfiden sonra okumak 2 test; dosyalar yedekle birebir aynı geri yüklendi. Eklenti 18 dosya / 108 test, typecheck 0 hata, Chrome + Firefox build, `docs:check`, `secrets:check` yeşil.
- **Kanıt sınırı:** canlı testnet'te yenileme **koşturulmadı** (T0.7); `provisionMerchantSubKey` testlerde mock. Yani "yeni alt anahtar zincirde kabul ediliyor" iddiası birim testle değil, T0.7'deki canlı adımla doğrulanacak. Alt anahtarı yoksa yeniden deneme yalnız bir sonraki **elle** onayda olur (otomatik yolda parola yok); kullanıcıya bunu söyleyen bir UI ipucu eklenmedi.
- **Doküman:** `docs/x402-defense.md` §11, `LIMITATIONS.md`, `docs/implementation-status.md` §4, `docs/extension-architecture.md`, `ARCHITECTURE.md` §4.3, `contracts/README.md`, `contracts/contracts/merchant-spend-policy/DEPLOYMENT.md` (yenileme kontrol adımı).

#### T1.6 Varsayılan tavanları düşür ✅ (D3)
- **Yapıldı (2026-09-20, kullanıcı onayıyla 0.5 / 2 / 5 USDC):**
  - Tek kaynak: `DEFAULT_X402_CAPS` (`{perTx: 0.5, perHour: 2, perDay: 5}`) swig-guard `policy.ts`'te. `BALANCED_POLICY` (önceden 1 / 5 / 25) ve eklentinin yeni merchant için geri dönüşü (`x402/handlers.ts`, önceden sabit `1.0 / 5.0 / 25.0`) artık ondan okuyor; iki kopyanın sapması imkânsız. STRICT (0.10 / 1 / 5) ve PERMISSIVE (10 / 50 / 250) değişmedi, sıralama korunuyor.
  - **Cortex "drift" senaryosu eski tavanlara göre ayarlıydı** (çağrı başı 0.5 USDC, "~10 çağrıda saatlik 5.0'ı aşar"); yeni per-tx tavanıyla (0.5) tam sınıra otururdu. Çağrı başı **0.25 USDC** yapıldı (sunucu `demo-cortex.ts` + `Cortex.tsx` etiketi): per-tx tavanın yarısı, 9. çağrıda saatlik 2.0'ı aşıyor, deneme başına ~2 test USDC'si (önceden ~5). `blind` (2.5 USDC) değişmedi, artık tavanın 5 katı.
  - Sınırda geçen eski testler (0.5 = yeni per-tx tavan) tavanın açıkça altına çekildi (0.1) ve yorumları düzeltildi.
- **Etki sınırı (dokümanda yazıyor):** yalnız kayıtlı politikası olmayan (ya da bir tavanı boş bırakan) cüzdanlar ve bundan sonra onaylanan merchant'lar etkilenir; kayıtlı politika kendi sayılarını korur, mevcut allowance satırı oluşturulduğu tavanla kalır (zincirde de provizyon anında sabit). Sunucu preset'leri bu alanları içermediği için `openapi.test` etkilenmedi.
- **Kanıt:** yeni testler: swig-guard 3 (Balanced = ortak varsayılan, günlük < 25, şablonlar sıralı) ve eklenti 2 (boş politikada varsayılana düşer, dolu politikada kendi değerini kullanır). **İki mutasyon gerçekten test kırdı** (varsayılanı 1/5/25'e çevirmek; eklenti geri dönüşünü sabit `1.0`'a çevirmek), dosyalar yedekle birebir aynı geri yüklendi. swig-guard 19, eklenti 97, server 176, agent-guard 16, wallet 16 test; typecheck 0 hata; showcase build, `docs:check`, `secrets:check` yeşil.
- **Kanıt sınırı:** Cortex "9. çağrıda tavan aşılır" aritmetik (8 × 0.25 = 2.0; 9. = 2.25 > 2.0), gerçek testnet'te bir patlama koşturularak **doğrulanmadı**; Options → Policies ekranının yeni değerleri gösterdiği tarayıcıda görülmedi (değerler şablondan okunuyor).
- **Doküman:** `docs/policy-dsl.md` (varsayılanlar, tablo, etki notu), `docs/architecture/packages.md`, `packages/swig-guard/README.md`, `docs/architecture/clients.md` (Cortex drift).

#### T1.7 Kendi işlemlerimizi drift sanma ✅
- **Bulgu (T2.3'ün tarayıcı doğrulamasında, önceden var olan hata):** taze bir cüzdanda "Fund with Friendbot" + "Add USDC trustline" sonrası sidebar'da iki **"high" drift alarmı** çıktı ("An unsigned transaction touched your authority"). `wallet.airdrop`, `wallet.transferXlm` ve `wallet.addUsdcTrustline` işlemleri geçmişe yazılmıyordu; monitör her onaylı işlemi geçmişteki imzalarla eşleştirir, eşleşmeyeni drift sayar. Yani cüzdan **kendi** işlemini saldırı diye bildiriyordu (ilk çalıştırma ve anchor kurulum demosunda tam ortada).
- **Yapıldı (2026-09-20):** `recordOwnTransaction` (best-effort: işlem zaten ağda, geçmiş yazımı başarısız olursa gönderim hataya çevrilmez) üç yerden çağrılıyor: gönderim/trustline `send`, Friendbot `receive` (hash yoksa ya da "already funded" ise kayıt yok).
- **Kanıt:** 6 yeni test (`messaging/own-transactions.test.ts`): üç akış, "already funded" kaydı yok, geçmiş yazımı başarısız olsa da başarı, ağın reddettiği işlem kaydedilmiyor. **6 mutasyon test kırdı.** **Gerçek tarayıcıda** (canlı Friendbot/Horizon) aynı akış: `alerts.list → []`, geçmişte "Received test XLM from Friendbot" ve "Added a USDC trustline".
- **Kanıt sınırı / açık kalanlar:** (1) Relay'li akıllı cüzdan dağıtımı ve alt-anahtar işlemleri (`swig/*`, passkey-kit `send()`) aynı şekilde eşleşiyor mu **doğrulanmadı**; T0.7'deki canlı alt-anahtar koşusunda görülecek. (2) Monitör hesaba *dokunan* her işlemi sayıyor: başkasının sana yaptığı **gelen** ödeme de eşleşmez ve drift alarmı verir. LIMITATIONS "yalnız bilinmeyen giden işlem" diyordu, kod bunu yapmıyor; LIMITATIONS kodla uyumlu hale getirildi. Davranışı (gelen işlemi saymamak) değiştirmek monitör semantiği kararı, akıllı cüzdan tarafını bozabileceği için yapılmadı.
- **Doküman:** `docs/extension-architecture.md` §10, `LIMITATIONS.md`.

### Faz 2: Anchor (jüri için en ağır kalem)

**Ortak tasarım (T2.1-T2.7 için):**
- Yeni bir **`sep` modülü** eklenti background'unda yaşar (SEP-1 toml, SEP-10 giriş/doğrulama, SEP-6 istemci, isteğe bağlı SEP-38). Kendi ince `fetch` istemcimiz olur; `@stellar/typescript-wallet-sdk` MV3 service worker uyumu ve bundle etkisi **doğrulanmadığı** için ilk tercih değil (istenirse ayrı spike).
- Anchor'lar bir **domain allowlist** config'inde durur (varsayılan `tr-mock-anchor.fly.dev`). `<all_urls>` host izni **istenmez**; gerekirse `optional_host_permissions` + kullanıcı jesti. SEP-1 toml CORS `*` gerektirir (spesifikasyon), yine de başarısızsa "doğrulanamadı" uyarısı (sessiz geçme yok).
- **JWT yalnız bellekte** (SW belleği), diske yazılmaz; süre dolunca yeniden SEP-10. İşlem kayıtları IndexedDB'de (DB v5 migration, `db/index.ts`'teki `runMigrations` desenine uy; başka yerde `indexedDB.open` çağırma).
- SW askıya alınabildiği için **poll `alarms` ile** yapılır (`alarms` izni manifestte var, kodda kullanılmıyor).
- **İki imza yolu:** (i) Baret'in kendi Options akışı (giriş/çekme başlatan kullanıcı): sonuç Options UI'da gösterilir; (ii) üçüncü taraf dApp'ten gelen challenge: mevcut imza popup'ı + tanıyıcının bulguları. Kural: tanıyıcı `signTransaction` yolunda sunucuya sormadan önce çalışır (`txAnalyzeRequestHandler`).
- Yeni bulgu kodları `SEP10_*` / `SEP6_*` adıyla, T0.3'teki istemci-yerel kümeye eklenir.
- **Test yaklaşımı:** hermetik fixture'lar `WebAuth.buildChallengeTx` ile kendi anahtarımızdan üretilir (canlı challenge'ın zaman sınırı 15 dk); saldırı fixture'ları ayrı; canlı anchor'a karşı duman testi CI'da atlanır.

#### T2.1 SEP-10 challenge tanıyıcı ve doğrulayıcı ✅
- **Yapıldı (2026-09-20), dal `feat/anchor-sep10`:**
  - Yeni `apps/extension/src/background/sep/` modülü: `anchors.ts` (allowlist, varsayılan yalnız `tr-mock-anchor.fly.dev`; hostname doğrulaması: port/IP/localhost/yol yok), `toml.ts` (SEP-1 okuyucu: `https://<host>/.well-known/stellar.toml`, 8 sn zaman aşımı, 100 KB sınırı hem `content-length` hem akışta, `redirect: "error"`, 5 dk önbellek, yalnız üst düzey `KEY="değer"` satırları, tablo başlığında durur), `sep10-challenge.ts` (tanıyıcı).
  - `tx.analyzeRequest`, işlemi sunucuya sormadan önce tanıyıcıdan geçirir; challenge biçimli her şeyi (ilk op `… auth` manage_data ya da sequence 0) **kendisi karara bağlar**, sunucuya gitmez. Sonuçlar: bloklu `SEP10_INVALID_CHALLENGE` (critical; `details.rules` bütün ihlalleri listeler), bloklu `SEP10_ACCOUNT_MISMATCH` (high), uyarı `SEP10_UNVERIFIED_ANCHOR` (medium), izinli "X'e giriş, para hareket etmez".
  - Üç yeni kod `CLIENT_FINDING_CODES`'a eklendi (T0.3 drift testi hâlâ yeşil).
  - **SDK `readChallengeTx` kaynağı okundu** (bu görevin "doğrulanmadı" maddesi): sequence, sunucu kaynağı, zaman sınırları (5 dk tolerans), değer uzunluğu (48 bayt), home domain eşleşmesi, sonraki op'ların manage_data + sunucu kaynaklı olması, `web_auth_domain` **varsa** değeri, sunucu imzası zorunlu. **Eksikleri bizim kontrolümüz tamamlıyor:** toml `SIGNING_KEY`'i otorite yapmak (SDK'ya bunu `serverAccountID` olarak veriyoruz), op türlerinin baştan listelenmesi, hesap sahipliği, toml ağ parolası, `web_auth_domain` beklenen değeri toml `WEB_AUTH_ENDPOINT` host'undan almak. SDK `web_auth_domain` op'unun **varlığını** zorunlu tutmaz; biz de tutmuyoruz (spec sunucuya zorunlu kılıyor, istemciye değil).
  - **Plandan sapma (bilerek):** "kullanıcının bulunduğu origin'le uyuşmayan domain" **işaretlenmedi**. Bir cüzdan/dApp kendi origin'inden başka bir anchor'a giriş yaptırır; bu meşru SEP-10 akışıdır. Origin yalnız metinde gösteriliyor ("X, Y'ye giriş yapmanı istiyor").
  - **Plandan sapma (bilerek):** allowlist dışı domain için toml **çekilmez**. XDR'daki domain saldırgan kontrollüdür; çekmek dApp'in eklentiyi keyfi host'lara istek attırmasına izin verir ve sahte anchor kendi toml'uyla kendini doğrulardı. Bunun yerine yapısal kontroller + "doğrulanamadı" uyarısı.
- **Kanıt:** 36 yeni test (`sep/sep10-challenge.test.ts` 21, `sep/toml.test.ts` 12, `messaging/tx-analyze-sep10.test.ts` 3). Fixture'lar `WebAuth.buildChallengeTx` ve elle `TransactionBuilder` ile üretilir (hermetik). Saldırılar: gerçek sequence + payment, sequence 0 + setOptions, birden çok yabancı op türü, ilk op login değil, başka anahtarla imzalı (look-alike), imzasız, süresi dolmuş, sonsuz zaman sınırı, yanlış `web_auth_domain`, başka ağın toml'u, başkasının hesabı. **12 mutasyon gerçekten test kırdı** (11 birim + handler bağlantısının kaldırılması), dosyalar birebir geri yüklendi. Eklenti 144 test, typecheck 0 hata.
- **Canlı duman testi (tek seferlik, geçici test dosyası, silindi):** gerçek tr-mock-anchor'dan alınan gerçek challenge, gerçek toml ile **allow** verdi; aynı challenge başka bir hesabın cüzdanıyla **block**.
- **Kanıt sınırı:** popup'ta görsel gösterim tarayıcıda görülmedi (T2.1 yalnız `AnalyzeResponse` üretir, mevcut popup bunu zaten çiziyor); gerçek bir dApp'ten `signTransaction` ile challenge gönderilmedi (handler testi kuyruğa doğrudan koyuyor). Toml'un canlı CORS başlığı `*` doğrulandı, ama eklentinin service worker'ından gerçek bir tarayıcıda okunması denenmedi (Node `fetch` ile denendi). Allowlist kullanıcı tarafından düzenlenemez (LIMITATIONS'a yazıldı). Fee-bump ile sarılmış challenge tanınmaz, normal analize gider.
- **Bulgu:** gerçek bir tr-mock-anchor challenge'ı canlı Baret'e `safe:true`, 0 bulgu, "medium" güvenle çıkıyor; Baret bunun "bir anchor'a giriş, para hareketi yok" olduğunu anlamıyor. SDK `WebAuth.readChallengeTx` aynı challenge'ı doğruluyor (denendi).
- **Kurallar (SEP-10 v3.4.1):** sequence = 0; kaynak hesap = sunucu imzalama anahtarı ve toml `SIGNING_KEY` ile eşit; ilk op `manage_data`, anahtarı `<home_domain> auth`, kaynağı **istemci hesabı**; `web_auth_domain` op'u sunucu kaynaklı ve istenen domain'le aynı; diğer `manage_data` op'ları sunucu kaynaklı (ya da `client_domain` hesabı); zaman sınırı; sunucu imzası geçerli.
- **Sahte challenge işaretleri (bulgu):** sıfır olmayan sequence, `manage_data` dışı op (`payment`, `setOptions`, `accountMerge`), toml anahtarıyla eşleşmeyen imza, kullanıcının bulunduğu origin'le uyuşmayan domain, beklenmeyen op kaynağı.
- **Riskler → önlem:** XDR'daki domain saldırgan kontrollüdür → sunucuda toml çekme (SSRF) yerine **eklentide** çek; toml ≤ 100 KB, zaman aşımı, kısa önbellek; SDK `readChallengeTx` hangi kuralları zorladığı **doğrulanmadı** (SDK kaynağını okuyarak eksikleri kendi kontrolümüzle tamamla).
- **Kabul:** meşru challenge "X'e giriş, para hareketi yok" der; her saldırı fixture'ı bloklanır; testler.
- **Doküman:** `docs/extension-architecture.md`, `docs/implementation-status.md` §2, `docs/x402-defense.md` (gerekirse), README (Faz F).

#### T2.2 Ince SEP istemcisi: SEP-10 girişi + SEP-6 `/info` + Options "Anchors" ✅
- **Yapıldı (2026-09-20), dal `feat/anchor-sep-client` (T2.1 PR'ı #46'nın üstünde):**
  - `sep/http.ts`: tüm anchor çağrıları için korumalı HTTP (yalnız https, `redirect: "error"`, 15 sn zaman aşımı, 256 KB sınırı, yalnız JSON); hatalar kullanıcıya yazılmış mesajlı `AnchorError` (`NOT_ALLOWED`, `TOML_UNAVAILABLE`, `CHALLENGE_REJECTED`, `AUTH_REQUIRED`, `REJECTED`, `NETWORK`, `BAD_RESPONSE`); anchor'ın kendi hata metni düzleştirilip 200 karaktere kesilir. `toml.ts` gövde sınırını buradan kullanıyor (tek kopya).
  - `sep/sep10-login.ts`: toml (yalnız allowlist) → `WEB_AUTH_ENDPOINT`'ten challenge → **T2.1 tanıyıcısı "Allow" demezse imzalamaz** → imzalı challenge'ı POST → JWT. JWT yalnız `sub` bu hesapsa (`G…` ya da `G…:memo`) ve süresi dolmamışsa tutulur. İkinci bir kural listesi yok, tanıyıcı yeniden kullanılıyor (sapma riski yok).
  - `sep/session.ts`: JWT yalnız bellekte, (hesap, domain) anahtarlı, süresine 30 sn kala "yok" sayılır; `crypto/session.ts` `lock()` hepsini siler.
  - `sep/sep6-info.ts`: `/info` (spesifikasyonda giriş gerektirmez) → yalnız UI'ın gösterdiği alanlar; bozuk kayıtlar atılır.
  - `sep/anchor-service.ts` + 3 yeni RPC (`anchor.list`, `anchor.login`, `anchor.info`, `ext-protocol` tipleriyle) + `options/pages/AnchorPage.tsx` (Options → Anchors: giriş durumu, "Sign in", "Offers").
  - Eklentide Zod yok; sınırlar elle doğrulanıyor (bağımlılık eklenmedi).
- **Plandan sapmalar (bilerek):**
  1. **`alarms` ile poll yok.** Gerekçe: SEP-6 durum çağrıları JWT ister, JWT yalnız bellekte ve service worker askıya alınınca cüzdan kilitleniyor; alarm SW'yi uyandırsa bile JWT olmadan anchor'a soramaz. Poll, Options sayfası açıkken UI'dan yapılacak (T2.5); JWT kaybolursa "Sign in" bir tık. R6 bu yüzden güncellendi.
  2. **Kapsam bölündü:** deposit/withdraw/transactions istemcisi ve IndexedDB v5 kayıt deposu bu görevde **yok**; çekme korumasının ihtiyaç duyduğu kayıtla (T2.4) ve yatırma arayüzüyle (T2.5) birlikte eklenecek. Şimdi eklemek kullanılmayan kod olurdu (AGENTS.md).
  3. **`anchor.login` bilinçli kullanıcı jesti:** Options'ta tıklama; popup onayı yok. Challenge'ı yalnız doğrulanmışsa imzalıyor.
- **Canlı anchor gözlemleri (throwaway testnet anahtarıyla, hiçbir kalıcı kayıt yok):** `/sep6/info` girişsiz 200; deposit yanıtı `id`, `how`, `instructions.{bank_name, bank_account_number (IBAN), external_transfer_memo}`; withdraw yanıtı `account_id`, `memo_type:"id"`, `memo`, `id`; `/sep6/transactions` kayıtlarında `withdraw_anchor_account`, `withdraw_memo`, `withdraw_memo_type`, `amount_in`; girişsiz `/sep6/deposit` **403** `authentication_required`; JWT ömrü 24 saat, `sub` = hesap. **T2.4 için:** beklenen ödeme withdraw yanıtından (ve kayıtlardan) alınabilir.
- **Kanıt:** 47 yeni test (`http` 13, `session` 4, `sep10-login` 17, `sep6-info` 5, `anchor-service` 8; fixture'lar SDK `buildChallengeTx` tabanlı hermetik sahte anchor `fake-anchor.testutil.ts`). Saldırılar: allowlist dışı domain (istek atılmaz), okunamayan/eksik toml, gövdesinde payment olan sahte challenge, başka anahtarla imzalı, başka hesap için, farklı home domain, farklı ağ, bozuk yanıt, başkasına ait / süresi dolmuş / JWT olmayan token, anchor'ın 401'i. **14 mutasyon gerçekten test kırdı** (doğrulamayı atlamak, `sub`/süre kontrolü, ağ kontrolü, allowlist, süre payı, hesaplar arası paylaşım, `lock()` temizliği, redirect, 401/403, https, bearer, kilitliyken liste, info allowlist'i); dosyalar birebir geri yüklendi. Eklenti 191 test, typecheck 0 hata.
- **Gerçek tarayıcı doğrulaması (Chromium 127, yüklü unpacked eklenti, canlı tr-mock-anchor):** throwaway testnet cüzdanı içe aktarıldı; Options → Anchors `/info`'yu service worker'dan okudu ("USDC · %0.5 · bank account"); **Sign in gerçek SEP-10'u tamamladı** ("Signed in until …"); `wallet.lock` sonrası `anchor.list` `loggedIn:false`; kilitliyken `anchor.login` "Wallet is locked" hatası verdi; konsol/SW hatası yok. Bu, toml'un service worker'dan (CORS `*`, `host_permissions` olmadan) okunabildiğini de doğruladı (T2.1'in kanıt sınırı kapandı). Bir görsel hata bulundu ve düzeltildi (buton ikonu etiketin üstüne kırılıyordu).
- **Kanıt sınırı:** açık (light) tema ve dar pencere görülmedi; bir anchor hatası (ör. anchor kapalı) UI'da tarayıcıda denenmedi (birim testinde `NETWORK` var); imzalı challenge'ın gerçek ağdaki `signTransaction` yolundan (dApp) geçişi ayrı (T2.1).
- **Doküman:** `docs/extension-architecture.md` (§3.1, §4 RPC tablosu, §9), `docs/implementation-status.md` §2.2, `docs/wallet-spec.md`, `apps/extension/README.md`, `packages/ext-protocol/README.md`, `LIMITATIONS.md`.

#### T2.3 Hesap ön koşulları ve trustline ✅
- **Yapıldı (2026-09-20), dal `feat/anchor-sep-client`:**
  - **Trustline istisnası** (`sep/trustline-exception.ts`): sunucudan önce, işlemdeki **her** `changeTrust` (a) kullanıcının kendi hesabında, (b) sıfır olmayan limitli bir **ekleme**, (c) canonical USDC ya da allowlist'teki bir anchor'ın toml `[[CURRENCIES]]`'inde bildirdiği (kod + issuer birlikte) varlık ise, **yalnız** `blockTrustlineChanges` ve `blockUnlimitedTrustlines` o işlem için kapatılır (policy'nin gerisi aynen uygulanır) ve sign ekranına gerekçe satırı eklenir. Kaldırma, başka hesap, havuz payı, kimsenin kefil olmadığı varlık ve aynı kodlu ama farklı issuer'lı sahte USDC normal kurala tabi kalır. Anchor toml'u yalnız canonical olmayan bir varlık varsa çekilir.
  - `toml.ts` artık `[[CURRENCIES]]` (`code`+`issuer`) okuyor (50 kayıtla sınırlı, diğer tabloların anahtarları sızmaz).
  - Options → Anchors'a **"Account setup"** paneli: hesap fonlu mu, USDC trustline'ı var mı; "Fund with Friendbot" ve "Add USDC trustline" mevcut `wallet.airdrop` / `wallet.addUsdcTrustline`'ı kullanır (yeni RPC yok); trustline düğmesi hesap fonlanana kadar kapalı; anchor'ların akıllı cüzdana değil `G…` hesabına ödediği metinde yazıyor.
- **Bulgu (planda yoktu): varsayılan Balanced profil de etkileniyor.** Balanced `blockUnlimitedTrustlines: true` ve limitsiz `changeTrust` (SDK varsayılanı) bunu tetikliyor; yani istisna yalnız Strict'i değil varsayılan ayarı da ilgilendiriyor. (Balanced `blockTrustlineChanges: false`.)
- **Kanıt:** 19 yeni test (`trustline-exception` 14, handler seviyesi 5, `toml` +2). Sahte fixture'lar: sahte-USDC (başka issuer), anchor'ın bildirdiği koda başka issuer, karışık işlem (biri güvenilir biri değil), kaldırma, başkasının hesabı, işlem kaynağı başkası, havuz payı, okunamayan toml, fee-bump sarmalı. **11 mutasyondan 9'u test kırdı, 2'si eşdeğer mutant çıktı** (havuz payı koruması aynı zamanda tip daraltması ve payın hiçbir güvenilir varlıkla eşleşmemesi sonucu değiştirmiyor; `flush` zaten diğer tabloların anahtarlarını atıyor). Dosyalar birebir geri yüklendi.
- **Gerçek tarayıcı doğrulaması (Chromium 127, canlı Friendbot + Horizon, throwaway testnet hesabı):** Anchors sayfasında "Account is funded" ✗ ve trustline düğmesi **kapalı**; "Fund with Friendbot" ile ✓; "Add USDC trustline" ile "USDC trustline (balance 0.0000000)" ✓.
- **Yan bulgu (T2.3'ün değil, önceden var): kendi işlemlerimiz drift sayılıyor.** Aynı akışta sidebar'da iki **"high" drift alarmı** çıktı ("An unsigned transaction touched your authority"): `wallet.airdrop`, `wallet.transferXlm` ve `wallet.addUsdcTrustline` işlemleri geçmişe yazılmıyor, monitör de geçmişte imzası olmayan her işlemi drift sayıyor. Ayrı görev (T1.7) olarak düzeltilecek.
- **Kanıt sınırı:** istisna gerçek bir dApp'ten gelen `changeTrust` ile tarayıcıda denenmedi (handler testi kuyruğa doğrudan koyuyor); anchor'ın kendi issuer'lı USDC'si (canonical'dan farklı) desteklenmiyor (LIMITATIONS'ta); yatırmanın gerçekten `pending_trust` olmadığı T2.5'te canlı denenecek.
- **Doküman:** `docs/policy-dsl.md`, `docs/extension-architecture.md` §9, `docs/implementation-status.md`, `LIMITATIONS.md`.

#### T2.4 Çekme koruması (ana değer) 🟡 (koruma ✅; Baret'in kendi çekme akışı ⏳)
- **Yapıldı (2026-09-20), 1. kısım: koruma:**
  - Bir işlem, anchor'ın toml `ACCOUNTS` listesindeki bir hesaba değer aktarıyorsa (payment, path payment, `account_merge`, `create_account` hedefleri) "çekme ödemesi" sayılır. Anchor'a **imza anında** sorulur (`GET /sep6/transactions`, kullanıcının SEP-10 JWT'si): dApp'in başlattığı çekme de Baret'in başlattığıyla aynı doğrulanır. İşlem tam olarak **tek** `payment` olmalı: kaynak kullanıcı, hedef/memo (tür+değer)/tutar (stroop)/varlık (kod+issuer) anchor'ınkiyle eşit, anchor'ın durumu `pending_user_transfer_start`. Aksi hâlde **blok** `SEP6_WITHDRAW_MISMATCH` (kritik; her fark listelenir), sunucuya gitmez.
  - **Fail-closed:** giriş yok / anchor'a ulaşılamıyor / anchor'da kayıt yok → blok `SEP6_WITHDRAW_UNVERIFIED` ("Options → Anchors'ta giriş yap, tekrar dene"). Eşleşme → normal analiz + "kontrol edildi" satırı; süresi dolmuş talep → uyarı `SEP6_WITHDRAW_EXPIRED`.
  - `toml.ts` `ACCOUNTS` (tek satırlık dizi, 50 ile sınırlı, yalnız üst düzey) okuyor; `sep/sep6-transactions.ts` yalnız çekmeleri, yalnız karşılaştırılan alanlarla ayrıştırır.
- **Tasarım hatası yakalandı ve düzeltildi (aynı görevde):** ilk sürüm her sıradan ödemede anchor toml'unu çekiyordu; mevcut SEP-10 handler testi bunu yakaladı ("hiçbir anchor'a dokunmaz" artık yanlıştı). Bu, her ödemede anchor'a IP ifşası ve anchor kapalıyken imza öncesi 8 sn'ye varan gecikme demekti. Çözüm: `sep/anchor-accounts.ts` `ACCOUNTS` kümesini `storage.local`'da 24 saat tutar (3 sn zaman aşımıyla yeniler, yenileme başarısızsa eskisini kullanır) → sıradan ödeme **hiç istek atmaz**. Ek olarak, kümede olan bir anchor hesabına ödeme varken toml artık okunamıyorsa ödeme **bloklanır** (eskiden geçerdi).
- **Plandan sapma (bilerek):** planda "yanıttan alınan kayıt" (yerel kayıt) esastı. Anchor'ın kendi `/transactions` kaydını imza anında sormak dApp'ten başlayan çekmeleri de kapsıyor (yerel kayıt yalnız Baret'in başlattıklarını kapsardı) ve kayıt deposu gerektirmiyor. Yerel kayıt (2. kısım) ek olarak "memo yeniden kullanımı" savunması ve Baret'in kendi ödeme akışı için gelecek.
- **Kanıt (1. kısım):** 81 yeni test (`withdraw-guard` 30, `sep6-transactions` 7, `withdraw-verify` 18, `anchor-accounts` 9, handler 6, `toml` +1, `tx-analyze-sep10` düzeltildi; fixture'lar: yanlış hedef, yanlış/eksik/başka türde memo, fazla/eksik tutar, başka varlık kodu, aynı kodlu başka issuer, XLM, path payment, `account_merge`, eklenmiş fazladan op, iki payment, başka kaynaktan payment/işlem, tamamlanmış talep, giriş yok, anchor 500/403, kayıt yok, anchor'ın başka hesabına ödeme, süresi dolmuş). **27 mutasyondan 25'i ilk turda test kırdı; 2 gerçek boşluk (memo türü olmadan değerle eşleme; kalıcı önbelleğin handler'da kullanıldığını doğrulayan test yoktu) bulundu, testler eklendi, yeniden öldürüldü.** Dosyalar birebir geri yüklendi.
- **Kanıt sınırı:** gerçek tr-mock-anchor'a karşı bir çekme ödemesi bu aşamada denenmedi (ödeme için hesapta USDC gerekir: T2.5 yatırma + 2. kısım); yalnız hermetik sahte anchor. Toml okunamazsa çekme ödemesi normal analize düşer (LIMITATIONS'ta).
- **2. kısımda kalanlar:** Baret'in kendi çekme akışı (`anchor.withdraw`: anchor yanıtını doğrula — `account_id` toml `ACCOUNTS`'unda mı, `/transaction` ile tutarlı mı; IndexedDB v5 `sep_transactions` kaydı, beklenen ödeme **bir kez** yazılır ve değiştirilmez; `anchor.payWithdrawal`: klasik ödemeyi kayıttan kur, koruma fonksiyonuyla kendini doğrula, imzala, gönder), Options arayüzü, memo yeniden kullanımı için yerel talimatlar.
- **Orijinal plan metni:**
- **T2.2'den devralınan kapsam:** SEP-6 `withdraw` ve `transaction(s)` istemcisi + IndexedDB v5 işlem kayıt deposu (`sep_transactions`, hesap kapsamlı). Beklenen ödeme (`account_id`, `memo_type`, `memo`, tutar) kayda **bir kez** yazılır ve sonraki poll'larla **değiştirilmez** (anchor sonradan başka hedef bildirse bile korumanın referansı ilk yanıt olur).
- **Akış:** `/sep6/withdraw` cevabındaki `account_id`, `memo_type`, `memo` ve tutar **beklenen ödeme** olarak kaydedilir; imza anında tek bir klasik `payment` op'u aranır: hedef = `account_id`, memo türü+değeri = beklenen, tutar tam eşit, varlık = `USDC:GBBD47IF…`. `account_merge`, `path_payment`, ek op, farklı hedef/memo/tutar/varlık **bloklanır** (`X402_DESTINATION_MISMATCH` mantığı).
- **Riskler → önlem:** kilitli kur süresi dolar → uyarı ve yeni teklif; tutar ondalık kesinliği → `stroop` string karşılaştırması; kayıt yoksa (dApp'ten gelen bilinmeyen çekme) → **fail-closed** (blok/uyarı).
- **Kabul:** doğru çekme geçer; her uyuşmazlık fixture'ı bloklanır (hedef, memo, tutar, varlık, ek op).

#### T2.5 Yatırma arayüzü ⏳
- **T2.2'den devralınan kapsam:** SEP-6 `deposit` istemcisi ve işlem listesi/poll'u. Poll Options açıkken UI'dan (JWT bellekte olduğu için `alarms` çalışmaz; bkz. T2.2 sapma 1).
- Options'ta IBAN ve referans gösterilir; **sandbox** `simulate-bank-transfer` düğmesi açıkça "sandbox" etiketli; durum `completed` olana kadar izlenir.
- **Risk:** yatırma USDC'yi `G…`'ye bırakır (`C…` değil) → T2.6.

#### T2.6 `G ↔ C` köprüsü ⏳ (önce spike)
- **Sorun:** anchor USDC'yi klasik `G…` hesabına yatırır; Baret x402'yi akıllı cüzdandan (`C…`) öder. Yatırma sonrası `G → C` (SAC `transfer`) ve çekme için `C → G` gerekir.
- **Spike sorusu:** anchor çekme ödemesini SAC transferi olarak da görüyor mu? Bilinmiyor → **klasik `payment`, memo'lu, `G`'den** varsay ve mock'ta dene.
- **Riskler → önlem:** iki transfer de Baret'in kendi imza akışından geçer; `C` yetkisi authority admin imzası gerektirir; küçük tutarlarla test.
- **Kabul:** TL → USDC (`G`) → `C` → x402 ödemesi tek akışta çalışır.

#### T2.7 SEP-38 fiyat gösterimi (isteğe bağlı) ⏳
- Salt-okunur TRY/USDC fiyatı ve %0.5 spread. Tam yollar rehberde yok → toml/explorer'dan oku.

#### T2.8 "AnchorDesk" showcase senaryosu (isteğe bağlı) ⏳
- Mevcut demo dApp desenine (Danger Mode) uygun: güvenli akış (tr-mock-anchor) ve tehlikeli akış (sahte anchor login'i, yönlendirilmiş çekme hedefi). Baret'in T2.1/T2.4'ü canlı gösterir.
- **Riskler:** showcase yalnız `window.baretStellar`/Freighter'a bağlanır; senaryo gerçek, gönderilebilir testnet işlemi olmalı (AGENTS.md/showcase kuralları); `docs/showcase-briefs.md` tablosu güncellenir.

### Faz 3: Zincir üstü (kontrat v2)

#### T3.1 MerchantSpendPolicy v2 ✅ (kod + testnet; mainnet Instawards D1'de, bkz. `docs/instawards-sow.md`)
- **Yapıldı (2026-10-02, dal `feat/mainnet-spend-policy`):** sınırlı harcama kaydı, kalıcı `Revoked` (`#11`), mandate 1 sn-365 gün (`#12`), `Spent`/`StatusChanged` event'leri, `Error` → `PolicyError` (bindings artık üretiliyor). 20 test; testnet `CCL7DJY2…S7MPNH`, wasm `cda12f8a…6e8611`; canlı prova `DEPLOYMENT.md`'de.
- **Plandan sapma (gerekçeli):** 25 saatlik sabit kova yerine aynı 15 dk dilimindeki harcamaları **sonraki** zaman damgasıyla birleştiren log (≤ 97 kayıt). Kayan pencere neredeyse tam korunur: tavan en fazla 15 dk erken reddedebilir, hiç aşılmaz (25 kova en fazla 1 saat fazladan kilitlerdi). Mevcut `rolling_window_resets_after_24h` testi değişmeden geçiyor.
- **Kapandı:** eklenti v2'ye geçti (T3.2).
- **Bulgu:** `spend_log: Vec<(u64,i128)>` sınırsız. Ölçüm (scratch): 1000 kayıt ≈ 44 KB, 8 M CPU; darboğaz tek ledger entry'nin boyutu ve her ödemede tamamını yazma ücreti. 0.001 USDC ödemelerle günde 1 USDC → ~1000, 25 USDC → ~25.000 kayıt. Entry limiti (~64 KiB) ağ ayarından doğrulanmadı.
- **Tasarım:** sabit uzunluklu **25 saatlik bucket** + `head_hour`; her çağrıda kaydır/sıfırla; toplamı bucket'lardan al. **Tam kayan pencere korunmaz:** 24 bucket cap'in 2 katına izin verir; 25 bucket cap'i hiç aşmaz (ödeme 24-25 saat sayılır, en fazla 1 saat fazladan kilit). Entry ≈ 450 B, CPU O(25).
- **Aynı görevde:** vendored arayüzle çakışan `Error` enum'unu yeniden adlandır (bindings üretimini engelliyor); `pause/resume/revoke` ve harcama için **event** (post-sign monitör için); `Revoked` kalıcı olsun (`resume` geri açmasın); `mandate_seconds` üst sınırı.
- **Testler:** mevcut `rolling_window_resets_after_24h` `+DAY+1` kullanıyor ve kırılır → `+DAY+3600+1`; "24 saat dolmadan yeni cap açılmaz" ve bucket sınırı testleri.
- **Riskler → önlem:** kontrat **upgrade edilemez** → yeni wasm = yeni kontrat ID (deploy'u kullanıcı onayıyla yap, deployer anahtarı/fonu gerekir); eski cüzdanlar eski `Policy(id)`'ye bağlı kalır → T3.2; wasm hash'i README'dekiyle farklı çıkabilir (araç/derleyici) → yeni hash'i bu deploy kaydına yaz.
- **Bağımlılık:** S1 (#22).
- **Doküman:** `contracts/README.md`, `DEPLOYMENT.md`, kök `README.md` (adres/hash/test sayısı), `docs/x402-defense.md` §11, `smart-wallet-config.ts`.

#### T3.2 Eklenti migrasyonu 🟡 (kod + birim testleri; tarayıcıda uçtan uca koşulmadı)
- **Yapıldı (2026-10-11, dal `feat/extension-policy-v2`):** `smart-wallet-config.ts` ağ başına adres tutar (testnet v2 `CCL7DJY2…S7MPNH`, pubnet `null`); `sub_keys` satırı `policyContractId` saklar; imzada yalnız kullanımdaki adrese bağlı anahtar seçilir, eski adrese (ya da alansız eski satıra) bağlı anahtar yok sayılır ve bir sonraki elle onayda yenisi kurulur; `ledger.revoke` merchant'ın tüm aktif anahtarlarını zincirden kaldırır; mandate 365 günle sınırlanır (v2 üstünü `#12` ile reddeder); `chain-check` testnet girdisini okur. 294 eklenti testi.
- **Plandan sapma:** DB sürümü yükseltilmedi. Alan isteğe bağlı ve indekssiz olduğu için şema değişmiyor; alansız satır "v1'e bağlı" sayılıyor (fail-closed).
- **Kalan:** `DEPLOYMENT.md` "End-to-end verification" listesinin tarayıcıda v2 ile koşulması ve hash'lerin kaydı.
- **Orijinal plan metni:**
- DB v5: allowance/`sub_keys` satırlarına `policyContractId`; eski ID'ye bağlı alt anahtarları tespit edip yeniden kur (yoksa otomatik imza zincirde sessizce başarısız olur); `smart-wallet-config.ts`, README, `DEPLOYMENT.md`, `sub-keys.test.ts` mock ID'leri.
- **Test:** `fake-indexeddb` ile eski şemadan yükseltme (`db/index.test.ts` desenine uy).
- **Bağımlılık:** T3.1.

#### T3.3 Tipli kontrat istemcisi ⏳
- `stellar contract bindings typescript` **deprecated** (stellar-cli PR #2724, 2026-09-15); yerine `npx @stellar/stellar-sdk generate --contract-id <C…> --network testnet --output-dir …`. Elle yazılan `MerchantSpendPolicyClient` arayüzü bununla değişir.
- **Bağımlılık:** T3.1 (Error çakışması). Bu komutu henüz çalıştırmadık.

### Faz 4: Ücret sponsorluğu ve UX

#### T4.1 OpenZeppelin Channels ile ücret sponsorluğu ⏳
- Ücretsiz hosted testnet var (`channels.openzeppelin.com/testnet`, API anahtarı oradan); istemci `@openzeppelin/relayer-plugin-channels`; `{func, auth[]}` (simüle+fee-bump) veya imzalı `xdr`; yalnız `invokeHostFunction`; anahtar başı 24 saatlik ücret bütçesi (`FEE_LIMIT_EXCEEDED`).
- **Tasarım:** anahtar eklentiye **gömülmez**; sunucuda bir `/v1/relay` vekili (izinli çağrılar: `add_signer`, `add_policy`, `set_allowance` benzeri; rate limit). Yedek: bugünkü gibi authority öder.
- **Riskler → önlem:** passkey-kit'in assembled işlemi `{func, auth}` moduyla uyumlu mu **bilinmiyor** → önce küçük spike; vekil kötüye kullanım → izin listesi + kota; yeni `/v1` rotası → AGENTS.md rota kuralları.

#### T4.2 Passkey spike, sonra `apps/wallet` ⏳ (D6)
- **Zaman kutulu 1 gün, sonunda go/no-go.** Mevcut pin (`passkey-kit` 0.14, wasm `fdefad64…`) ile kal; yükseltme yok (güncel 0.19.1 farklı wasm `97ce0478…` kullanıyor ve 0.17.0 öncesi cüzdanlara bağlanmıyor; MerchantSpendPolicy uyumu test edilmedi).
- Eklentide riskli (SW'de WebAuthn yok, `chrome-extension://`/`moz-extension://` origin davranışı doğrulanmadı); yalnız **web cüzdanında** (HTTPS + sabit domain; credential domain'e bağlı).
- `apps/wallet` için Vercel yapılandırması ve API anahtarı/rewrite eksik; smart wallet hâlâ yer tutucu.
- **Kabul:** spike raporu + karar bu dosyaya yazılır.

### Faz 5: Doküman ve yayın

#### T5.1 `baret_docs` deploy ⏳
- İçerik sunucuyla eşleşecek biçimde yenilendi (PR #41); deploy tanımı yok. Ayrı bir Vercel projesi + README/`docs/README.md` bağlantısı. Kullanıcı Vercel erişimi gerekir.

#### T5.2 Sürekli: doküman protokolü
- Her görevde `AGENTS.md` protokolü; her `docs/`-altı yeni dosya `docs/README.md` dizinine eklenir; `pnpm docs:check` CI'da.
- **`PLAN.md`'yi indekse ekle:** `docs/README.md` "Tüm dokümanlar" tablosuna satır ve `AGENTS.md`'ye tek satır bağlantı (S0'dan sonra, temiz ağaçta).

### Faz F: En sona (kullanıcı talebi, D5)

- **F1 README (EN):** iki Mermaid diyagramı (bileşen akışı + x402/anchor sequence), "Stellar kaynakları ve Skills referansları" bölümü, canlı demo linki, video, roadmap, SCF/InstaAwards niyeti, jüri hızlı başlangıcı (kurulumsuz yol dahil), anchor akışının adım adım anlatımı.
- **F2 Sunucuyu ayık tut:** Render free uyur (≈ 30 sn cold start) → ücretsiz bir ping/uptime servisi; ayrıca `keys.json` kalıcı değil (kalıcı disk ya da anahtarları `DELTAG_API_KEYS`'e ekle).
- **F3 Traction:** 10-20 gerçek test kullanıcısı (Stellar Türkiye topluluğu), geri bildirimler ve gerçek sayılar README'de. (Sunucu audit'i bellekte; gerçek sayı için ya kalıcı depo ya da "son yeniden başlatmadan beri" dürüst etiketi.)
- **F4 Demo videosu:** `docs/demo-script.md`'yi anchor akışıyla güncelle.
- **F5 (opsiyonel) InstaAwards SOW:** kökteki `.docx` boş şablon; doldurma ayrı bir iş.

## 7. Sıra ve bağımlılıklar

Önerilen sıra (bağımlılık sırasına göre):

1. **S0 → S1** (ortam ve PR hijyeni; #22 kontrat işi öncesi).
2. **T0.3 ✅ → T0.5** (zemin: tipler, CI; T0.4 ertelendi), **T0.6**.
3. **T1.1 → T1.2 → T1.6 → T1.5** (dürüstlük, davranış, tavanlar, hata), sonra **T0.7** (canlı E2E temel çizgi) ve **T1.3 → T1.4**.
4. **T2.1 → T2.2 → T2.3 → T2.4 → T2.5 → T2.6** (T2.7/T2.8 isteğe bağlı). Çekirdek: T2.1 + T2.4.
5. **T3.1 → T3.2 → T3.3**; ardından T0.7'yi v2 üzerinde yeniden koş.
6. **T4.1, T4.2** (bağımsız; T4.2 karar kapılı), **T5.1**.
7. **Faz F.**

| Görev | Bağımlı olduğu |
|---|---|
| T1.3 | T0.1 ✅ |
| T2.1 | T0.3 |
| T2.2 | T2.1, T1.2 |
| T2.3-T2.5 | T2.2 |
| T2.4 | T2.1, T2.2 |
| T2.6 | T2.4 (ve T2.5 bakiye üretir) |
| T3.1 | S1 (#22) |
| T3.2, T3.3 | T3.1 |
| T1.5 | T0.7 ile birlikte doğrulanır |

## 8. Proje geneli riskler

| # | Risk | Önlem |
|---|---|---|
| R1 | tr-mock-anchor (fly.dev) düşer/değişir | Bağımlılığı config'e al; testleri hermetik yaz; canlı duman testi CI dışı; organizatörlerden ayakta kalma teyidi (bir kez sorulmuştu, yanıt sürekliliği hakkında değildi) |
| R2 | Testnet sıfırlanır → kontrat/wasm kaybolur | T0.6 betiği + tekrar üretilebilir redeploy |
| R3 | Render free uyur, diski geçici | F2; anahtarlar için kalıcı disk ya da statik anahtar |
| R4 | passkey-kit pini eski, yeni wasm uyumsuz | D6: yükseltme yok |
| R5 | Aynı çalışma ağacında eşzamanlı oturum | `AGENTS.md` "Eşzamanlı çalışma"; düzenlemeden önce yeniden oku |
| R6 | MV3 service worker askıya alınır (bekleyen imzalar/kilit/JWT kaybolur) | Durumu IndexedDB'de tut; anchor poll'u **`alarms` ile yapılamaz** (JWT bellekte, cüzdan kilitlenir) → Options açıkken UI'dan poll (T2.2 notu); tarayıcıda dene |
| R7 | Doküman ↔ kod sapması (`docs:check` anlam doğrulamaz) | `AGENTS.md` protokolü; her görevde ilgili tablo satırı |
| R8 | Herkese açık demo anahtarı (`dev-key-change-me`) kötüye kullanılır | Belgeli, bilinçli; anahtar başı/IP limit var; değiştirirsen üç yeri birlikte değiştir |

## 9. Değişiklik günlüğü

| Tarih | Değişiklik |
|---|---|
| 2026-10-11 | Instawards D3 ✅: npm'den kurulan paketle mainnet ödemesi (`7fe15801…`), zincirden doğrulandı. Kalan: ekran görüntüsü ve teslim (sahip). |
| 2026-10-11 | Instawards D2 ✅: `@stellar-thorn/agent-guard@0.1.0` npm'de; kayıt defterinden kurulup doğrulandı. Kalan: npm'den kurulan paketle ikinci mainnet ödemesi (D3). |
| 2026-10-11 | T3.2 🟡: eklenti testnet'te MerchantSpendPolicy v2'ye geçti (ağ başına adres, alt anahtar başına `policyContractId`, mandate ≤ 365 gün); tarayıcıda uçtan uca koşulmadı. Instawards D3 kanıt notu yazıldı (`docs/instawards-payment-proof.md`). |
| 2026-10-07 | Instawards D1 ✅ mainnet: MerchantSpendPolicy v2 `CCFFBHBK…VMDKDNOS`, agent cüzdanı `CC5RDVZP…ZQZ2SGN` (0.5 / 2 USDC), durdur/devam denendi; D3 ödemesi yapıldı (`4d3d6490…`). `spend-policy` aracında iki mainnet hatası düzeltildi (çift ücret teklifi, düşük öncelik teklifi + kısa süre), `BARET_DRY_RUN` eklendi. Ayrıntı `docs/instawards-sow.md`. |
| 2026-10-02 | Instawards SOW (güncel PDF) esas alındı: D1 = MerchantSpendPolicy v2 + agent cüzdanı mainnet'te (PaymentGuard yerine; gerekçe `docs/instawards-sow.md`). T3.1 kodu ve testnet provası ✅; `agent-guard`'a `spend-policy` alt yolu (SDK 16 + passkey-kit). |
| 2026-09-20 (ilerleme 13) | T2.4 1. kısım: SEP-6 çekme koruması (anchor'a imza anında sorup tek `payment`'ı birebir doğrular, fail-closed; `ACCOUNTS` 24 saat önbellekli, sıradan ödeme istek atmaz); 81 yeni test, 27 mutasyon (2 boşluk bulunup kapatıldı). Baret'in kendi çekme akışı 2. kısımda. |
| 2026-09-20 (ilerleme 12) | T1.7 ✅: cüzdanın kendi gönderdiği işlemler (gönderim, trustline, Friendbot) geçmişe yazılıyor, monitör onları drift saymıyor; 6 yeni test, 6 mutasyon, gerçek tarayıcıda doğrulandı. Gelen işlemlerin drift sayılması ve relay'li işlemlerin eşleşmesi açık (T0.7). |
| 2026-09-20 (ilerleme 11) | T2.3 ✅: anchor'ın bildirdiği varlık için trustline istisnası (Balanced'ı da kapsıyor), toml `[[CURRENCIES]]` okuyucusu, Options → Anchors "Account setup" paneli; 19 yeni test, gerçek tarayıcıda fonlama + trustline doğrulaması. Yan bulgu: kendi işlemlerimiz drift alarmı üretiyor (T1.7). |
| 2026-09-20 (ilerleme 10) | PR #45 merge edildi; T2.1 için PR #46 açıldı. T2.2 ✅ (dal `feat/anchor-sep-client`): korumalı anchor HTTP'si, doğrulamadan imzalamayan SEP-10 girişi, bellek-içi JWT (kilitte silinir), SEP-6 `/info`, Options → Anchors; 47 yeni test, 14 mutasyon, gerçek Chromium'da canlı anchor ile uçtan uca doğrulama. Plandan sapma: `alarms` poll'u yok (JWT bellekte), deposit/withdraw istemcisi ve kayıt deposu T2.4/T2.5'e kaydırıldı. |
| 2026-09-20 (ilerleme 9) | T1.4 için PR #45 açıldı. Faz 2 başladı, dal `feat/anchor-sep10`. T2.1 ✅: eklentide `sep/` modülü (allowlist, toml okuyucu, SEP-10 tanıyıcı), `tx.analyzeRequest` sunucudan önce challenge'ı kendisi karara bağlıyor; sahte challenge bloklanır, bilinmeyen anchor uyarıdır; 36 yeni test, 12 mutasyon doğrulaması, canlı anchor duman testi. |
| 2026-09-20 (ilerleme 8) | PR #44 merge edildi (yerel `main` `2960536`'ya eşit). T1.4 ✅: iç şema ayrıntısı ve facilitator URL'i yanıttan çıkarıldı, `/demo/scrybe` 502; 5 yeni test, 3 mutasyon doğrulaması; T1.6'dan kalan eski drift fiyatı düzeltildi. |
| 2026-09-20 (ilerleme 7) | T1.5 ✅: mandate yenilemede yeni alt anahtar (`refreshSubKeyAfterApproval`), başarısızlıkta eski anahtar emekli + Activity uyarısı, ilk kurulum başarısızsa yeniden deneme; 11 yeni test, 2 mutasyon doğrulaması. Canlı testnet doğrulaması T0.7'ye kaldı. |
| 2026-09-20 (ilerleme 6) | T1.6 ✅: varsayılan x402 tavanları 0.5 / 2 / 5 USDC, tek kaynak `DEFAULT_X402_CAPS`; Cortex drift çağrı başı 0.25 USDC'ye uyarlandı; 5 yeni test, 2 mutasyon doğrulaması. |
| 2026-09-20 (ilerleme 5) | T1.2 ✅: analyze timeout 45 sn, `ws.connect`'te ısıtma, sunucu-uyanıyor ipucu, offline'da Retry + 1,5 sn basılı tutma; showcase zaman aşımı/kopya düzeltmeleri; 6 yeni test (mutasyonla doğrulandı); popup harness'la görsel doğrulama. |
| 2026-09-20 (ilerleme 4) | T1.1 ✅: Scrybe sahte sayaç/akış silindi, örnek kartlar illüstrasyon olarak etiketlendi, kurmaca dApp rozeti, Hub ve index.html düzeltmeleri. Görsel doğrulama kısmen (bkz. T1.1 kanıt sınırı). |
| 2026-09-20 (ilerleme 3) | S1 ✅: 7 yeşil PR merge edildi, 3 kırmızı bilerek açık. Görevler artık **görev başına commit** ediliyor (yerel `main`, henüz push edilmedi). Rebase sonrası düzeltmeler: workflow sürümleri hizalandı, `check-secrets.mjs` kendi PEM etiketini yakalıyordu (düzeltildi), `payment-guard` anlık görüntüleri yenilendi. |
| 2026-09-20 (ilerleme 2) | T0.6 ✅: `chain-check` betiği + haftalık `testnet-health.yml`; canlı testnet'te kontrat/wasm/USDC canlı (kontrat simülasyonla doğrulandı). T0.7'nin "kontrat canlı mı" kısmı böylece kanıtlandı; uçtan uca ödeme akışı hâlâ ⏳. |
| 2026-09-20 (ilerleme) | S0 ✅ (ayrı worktree `BaretStellar-main`, `main` @ `89395f5`; eski ağaç eşzamanlı oturumlar yüzünden bırakıldı). S1 değerlendirildi (7 PR yeşil, 3 kırmızı), merge kullanıcı onayında. T0.3 ✅ (`RISK_FINDING_CODES`/`CLIENT_FINDING_CODES` + drift testi, mutasyonla doğrulandı). T0.4 🚫 (transitif SDK kopyaları yüzünden tek sürüm imkânsız; iki majör aynı API'yi sunuyor). T0.5 ✅ kısmen (kontrat fmt/clippy/wasm CI, secret tarama betiği; ESLint ve showcase testi ertelendi). Hiçbir şey commit'lenmedi. |
| 2026-09-20 | İlk sürüm. `origin/main` @ `89395f5` üzerinden yeniden inceleme: PR #39-#43 merge, doküman seti yenilendi, canlı sunucu güncel. T0.1, T0.2 ✅; T0.5 kısmen ✅. Jüri kararı: tr-mock-anchor + SEP-1/10/6, SEP-24 yok. Yeni görevler: S0, T0.7, T1.5, T1.6, T2.8. T0.3 kapsamı "tek kaynak"tan "katalog + drift testi"ne daraltıldı (sunucu bağımsızlığı korunur; `critical` sapma değil). |
