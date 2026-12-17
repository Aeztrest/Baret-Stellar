# Store gönderimi: Chrome Web Store ve Firefox AMO

> SOW2 Deliverable 1 (TS.2). Sahibin her store panelinde izleyeceği kontrol listesi ve yapıştırılacak metinler.
> Listede kullanılan metinler İngilizcedir (store'da görünen metin). Son güncelleme: 2026-12-16.

Gönderimi sahip kendi geliştirici hesaplarıyla yapar. Chrome geliştirici hesabı zaten açık (Monad sürümü aynı hesapta), yeni kayıt ücreti yok; AMO ücretsizdir. Kanıt: her store'un gönderim onayı (inceleme sürüyorsa) ya da liste linki.

## 1. Paketleri temiz ağaçtan üret

```bash
git status                     # temiz olmalı (commit edilmemiş değişiklik yok)
pnpm install --frozen-lockfile
pnpm build:extension           # apps/extension/dist, dist-firefox ve iki zip
```

Çıktılar: `apps/showcase/public/baret-chrome.zip` (Chrome) ve `apps/showcase/public/baret-firefox.zip` (Firefox). `manifest.json` zip'in kökündedir. Store build'i (`chrome` / `firefox` modu) `localhost` iznini içermez; içeriyorsa yanlış build'dir.

Gönderilen sürüm numarası `apps/extension/package.json` → `version`. Her yeni gönderimde artır.

## 2. Hem iki store'da ortak

- **Ad:** Baret for Stellar. Chrome Web Store'daki "Baret" (`djhblncjpmnnnllhaobkjdpleokpmjjg`) Monad sürümüdür; Stellar eklentisi ona yeni sürüm olarak **yüklenmez**, aynı geliştirici hesabında **New item** olarak açılır. Açılan kaydın ID'si: `efpbaelnjfblaedokgkfknoibbjdlpnl` (2026-12-16).
- **Kısa açıklama** (manifest'teki, ≤132 karakter): `Stellar testnet wallet that reads every transaction before you sign, says what it does, and blocks the dangerous ones.`
- **Gizlilik politikası URL'si:** `https://baret-stellar.vercel.app/privacy` (sayfa: `apps/showcase/src/pages/PrivacyPage.tsx`). Showcase'i bu sürümle deploy etmeden gönderme: inceleyici linki açar.
- **Testnet etiketi (SOW D1 şartı):** açıklamanın ilk satırı ve ekran görüntüleri testnet olduğunu göstermeli (popup üst şeridinde "Testnet" yazar). Arayüz yalnız testnet cüzdanı oluşturur; ağ değiştirme düğmesi yoktur.

**Uzun açıklama:**

```text
TESTNET ONLY. Baret runs on the Stellar testnet. It holds free test XLM, not real funds.

Baret is a Stellar wallet with a transaction firewall. Before you sign anything, it:
- simulates the transaction and shows what changes in your balances,
- checks it against known attack patterns (account takeover through signer or threshold changes, account merge, unlimited token approvals, losses above your limit, known malicious addresses, risky contracts),
- applies your own policy, and answers Safe, Caution or Blocked.

It also caps what a site can charge you over x402 (HTTP 402 machine payments): per-payment, hourly and daily limits, and a per-site key you can revoke.

Your secret key is encrypted with your passphrase and never leaves your device. To produce a verdict, the transaction you are about to sign and your public address are sent to the Baret analysis server; see the privacy policy.

Open source: https://github.com/Aeztrest/Baret-Stellar
```

**Ekran görüntüleri** (Chrome: 1280×800 veya 640×400, en az 1; AMO: isteğe bağlı). 2026-12-16'da bu build'le testnet'te üretilen set (repoya girmez, sahipte): Blocked kararı (ClaimHub oltalama), Caution kararı (ClaimHub güvenli talep), popup ana ekranı, Policies; ayrıca küçük tanıtım karosu 440×280 ve marquee 1400×560. Yeniden çekmek için showcase'i testnet'te açıp şunları çek:

1. Popup ana ekranı, üstte "Testnet" etiketi ve bakiye.
2. ClaimHub güvenli talep: Safe kararı.
3. ClaimHub oltalama talebi: Blocked kararı ve gerekçe (AccountMerge).
4. NovaSwap sınırsız onay: Caution/Blocked kararı.
5. Options → x402 limitleri.

## 3. Chrome Web Store

Panel: Chrome Web Store Developer Dashboard → **New item** → `baret-chrome.zip`.

- **Category:** Tools (ya da Productivity). **Language:** English.
- **Single purpose** (Privacy practices sekmesi):
  `A Stellar testnet wallet that checks each transaction before the user signs it and blocks dangerous ones.`
- **İzin gerekçeleri:**

| İzin | Gerekçe (yapıştır) |
|---|---|
| `storage` | Stores the encrypted wallet, the user's settings, spending policies, connected sites and activity history on the device. |
| `notifications` | Tells the user when a transaction that the wallet did not sign appears on their account, and when a small x402 payment was approved automatically under the user's limits. |
| `windows` | Opens the signing window when a website asks the wallet to connect or sign. Manifest V3 does not allow an extension to open its popup programmatically. |
| Host permissions (Horizon, Soroban RPC, Friendbot) | Reads balances, simulates and submits transactions on the Stellar network, and funds new testnet accounts. |
| Host permission `baret-stellar.onrender.com` | The Baret analysis server, which simulates a transaction and returns the Safe / Caution / Blocked verdict before the user signs. |
| Content script on all sites | Injects the wallet provider so that any Stellar dApp can request a connection or signature, the same way other wallet extensions do. It does not read page content. |

- **Remote code:** No. Tüm kod pakette; sunucudan yalnız JSON karar gelir.
- **Data usage:** "Financial and payment information" işaretle (imzalanacak işlem ve açık adres analiz sunucusuna gider). Diğerleri hayır. Üç beyan kutusunu (satmıyoruz, ilgisiz amaçla kullanmıyoruz, kredi için kullanmıyoruz) işaretle.
- **Visibility:** Public (ya da önce Unlisted). İnceleme süresi Google'a bağlıdır.
- **Beklenen uyarı:** gönderirken "Geniş Ana Makine İzinleri" (broad host permissions) uyarısı çıkar; sebep `<all_urls>` içerik betiği. Engel değildir, yalnız incelemeyi uzatabilir. `activeTab` ya da site listesine geçilmez: dApp'ler cüzdanı kendisi çağıramaz olur.

## 4. Firefox AMO

Panel: addons.mozilla.org → Developer Hub → **Submit a New Add-on** → "On this site" → `baret-firefox.zip`. Gönderildi 2026-12-16; liste adresi (onaydan sonra): `https://addons.mozilla.org/en-US/firefox/addon/baret-for-stellar/`.

- **Kaynak kodu zorunlu:** paket Vite ile derlenip küçültülmüştür (minify), bu yüzden AMO kaynak kodu ister. Kaynak arşivini temiz ağaçtan üret ve yükle:

  ```bash
  git archive --format=zip -o baret-source.zip HEAD
  ```

  İnceleyici notuna yapıştır:

  ```text
  Build: Node 22, pnpm 9.15 (corepack enable). From the repository root:
    pnpm install --frozen-lockfile
    pnpm build:extension
  The Firefox package is apps/extension/dist-firefox (zipped as apps/showcase/public/baret-firefox.zip).
  Testnet only. To try it: create a wallet, use "Fund with Friendbot", then open the demo dApps at https://baret-stellar.vercel.app/showcase.
  ```

- **Veri toplama beyanı:** manifest'te `data_collection_permissions.required = ["financialAndPaymentInfo"]` (işlem ve açık adres analiz sunucusuna gider). Firefox ≥ 140 kurulumda kullanıcıya bunu gösterir.
- `strict_min_version` 128'dir; AMO doğrulayıcısı `data_collection_permissions`'ın 140 altı sürümlerde yok sayıldığı uyarısını verebilir. Uyarıdır, gönderimi engellemez; engellerse `strict_min_version`'ı 140'a çekmek gerekir (karar sahibin).
- **Category:** Privacy & Security. **License:** depodaki lisans.
- **Gizlilik politikası:** URL alanına `/privacy` linkini ya da metnini gir.

## 5. Güncelleme gönderme

İlk gönderimler (2026-12-16) `0.1.0` idi; sonraki düzeltmeler (pilot provası, PR #78–#82) `0.1.1`'dedir. Aynı sürüm numarası ikinci kez yüklenemez.

- **Chrome:** Developer Dashboard → öğe → **Package** → *Upload new package* → `baret-chrome.zip` → **Submit for review**. İnceleme sürerken yeni paket yüklemek için önce bekleyen incelemeyi iptal etmek gerekir; onayı beklemek daha hızlıdır.
- **Firefox:** Developer Hub → eklenti → **Upload New Version** → `baret-firefox.zip`; kaynak arşivini (`git archive`) ve inceleyici notunu yeniden ekle.

## 6. Sonra

- Onay gelince liste linklerini `apps/showcase/src/pages/InstallPage.tsx` → `STORE_LINKS`'e yaz; `/install` sayfası store kurulumunu öne alır.
- Linkleri ya da gönderim onaylarını [`instawards-sow2.md`](./instawards-sow2.md)'ye kanıt olarak işle.
