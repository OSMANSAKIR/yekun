# Yekûn — Finansal İşlem ve Para Transferi Sistemi

Müşterilerin hesaplarında bakiye tuttuğu, para yatırıp çektiği ve birbirine transfer yaptığı bir backend servisi.
Yüksek eşzamanlı kullanımda bile **para kaybolmaz, çift harcanmaz, bakiye eksiye düşmez**; her para hareketi
benzersiz bir referans numarasıyla değiştirilemez şekilde kayıt altına alınır.

- **Stack:** Node.js 20 · TypeScript (strict) · NestJS 11 · PostgreSQL 16 · Prisma 6 · arayüz: React 19 + Vite + Tailwind + TanStack Query
- **Dokümantasyon:** Swagger UI → `http://localhost:3000/api/docs` · Mimari → [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · İstek koleksiyonu → [`docs/api.http`](docs/api.http)
- **Testler:** 85 unit + 111 e2e (Testcontainers ile gerçek PostgreSQL); e2e kapsamı %98,6 satır, %84,5 dal

## Öne çıkanlar

- **Eşzamanlılık:** her para hareketi tek DB transaction'ında; hesaplar id sırasıyla kilitlenir (`READ COMMITTED` +
  `FOR NO KEY UPDATE`), ters yönlü transferler deadlock yerine sıraya girer. Deadlock/serialization hatasında sınırlı tekrar.
- **Idempotency:** `Idempotency-Key` ile tekrarlanan istek parayı ikinci kez hareket ettirmez; son hakem unique index.
- **Para:** uçtan uca `NUMERIC(19,4)` / `Prisma.Decimal`; API'de string, yuvarlama yok.
- **Değiştirilemez geçmiş:** çift taraflı ledger (`balance_after` ile), append-only trigger'lar, başarısız denemeler de kayıtlı.
- **Denetim izi:** her işlemi ve hesap durum değişikliğini yapan operatör JWT'den alınıp kaydedilir.
- **Mutabakat:** hesap bakiyeleri ile ledger'dan yeniden kurulan bakiye tek SQL ifadesinde karşılaştırılır.
- **Raporlar SQL'de:** giren/çıkan, dönemsel (saat dilimli, boş dönemler sıfırla), hesap ekstresi, başarı oranı.
- **Arama:** sistem genelinde işlem listesi ve referans no, hesap numarasıyla (IBAN) hesap, ad/e-posta/TC ile müşteri.

## Hızlı başlangıç

Gereksinim: Docker (Desktop veya Engine + Compose v2).

```bash
cp .env.example .env
docker compose up --build
```

Uygulama açılırken migration'ları uygular ve demo veriyi yükler (tekrar çalıştırmak güvenlidir).

| Adres | Açıklama |
|---|---|
| http://localhost:8080 | **Web arayüzü** (React): genel bakış, para hareketi, işlemler, müşteriler, raporlar, hesap detayı |
| http://localhost:3000/api/docs | Swagger UI (önce login, sonra **Authorize**) |
| http://localhost:3000/health | Sağlık kontrolü (DB ping) |
| Kullanıcı / şifre | `demo` / `Demo123!` |

```bash
# Token al
TOKEN=$(curl -s -X POST localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' -d '{"username":"demo","password":"Demo123!"}' | jq -r .accessToken)

# Ayşe'nin TRY hesabından Mehmet'in TRY hesabına 250,75 TL gönder (tekrar denemeye karşı Idempotency-Key ile)
curl -s -X POST localhost:3000/api/v1/transactions/transfers \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 7f9c1c2e-demo-transfer-1' \
  -d '{"sourceAccountId":"aaaaaaaa-0000-4000-8000-000000000001","targetAccountId":"aaaaaaaa-0000-4000-8000-000000000003","amount":"250.75"}'
```

### Demo veri

| Müşteri | Hesap id | Para birimi | Bakiye | Durum |
|---|---|---|---|---|
| Ayşe Yılmaz | `aaaaaaaa-0000-4000-8000-000000000001` | TRY | 7500 | ACTIVE |
| Ayşe Yılmaz | `aaaaaaaa-0000-4000-8000-000000000002` | USD | 1300 | ACTIVE |
| Mehmet Demir | `aaaaaaaa-0000-4000-8000-000000000003` | TRY | 7500 | ACTIVE |
| Elif Kaya | `aaaaaaaa-0000-4000-8000-000000000004` | TRY | 1000 | PASSIVE |

Geçmişte 6 başarılı ve 2 başarısız işlem de vardır. Yukarıdaki hesaplar örneklerde kullanıldığı için bakiyeleri sabittir.

Raporların ve grafiklerin dolu görünmesi için seed ayrıca **9 müşteri daha** ekler (toplam 12). Bu müşterilerin 2–4 hesabı vardır;
bazılarının birden fazla TRY hesabı, bazılarının EUR hesabı bulunur, iki hesap pasiftir. Bu 25 hesapta son ~4 aya yayılmış
yaklaşık 600 yatırma, çekme ve transfer işlemi üretilir. Üretim `prisma/seed.sql` içinde zaman sırasıyla yapılır; böylece her bakiye
ledger toplamına, her `balance_after` da o anki bakiyeye eşit olur. Kurala takılan denemeler (yetersiz bakiye, pasif hesap,
farklı para birimi) API'deki sırayla FAILED olarak kaydedilir. Bu kısım yalnızca bir kez çalışır: geçmiş zaten varsa atlanır.

## Docker olmadan yerel geliştirme

```bash
npm install
docker compose up -d postgres          # sadece veritabanı
npx prisma migrate deploy && npm run db:seed
npm run start:dev                      # http://localhost:3000

cd frontend && npm install && npm run dev   # http://localhost:5173 (/api isteklerini :3000'e proxy'ler)
```

## Testler

| Komut | Ne yapar |
|---|---|
| `npm test` | Unit testler (iş kuralları, idempotency, retry, validasyon) — DB gerekmez |
| `npm run test:cov` | Unit testler + kapsam raporu (`coverage/`) |
| `npm run test:e2e` | Testcontainers ile **boş bir PostgreSQL 16** açar, gerçek migration'ları uygular, HTTP akışlarını uçtan uca test eder (Docker çalışıyor olmalı) |
| `npm run test:e2e:cov` | e2e + kapsam raporu (`coverage-e2e/`) |
| `npm run lint` | ESLint (type-aware) + Prettier |

Öne çıkan e2e senaryoları (`test/concurrency.e2e-spec.ts`):

- **100 paralel transfer** (iki yönlü, 4 hesap): toplam para değişmez, hiçbir bakiye eksiye düşmez, her bakiye ledger toplamına eşittir, istemciye deadlock/500 sızmaz.
- **1000 TL'lik hesaptan 50 paralel 100 TL çekim:** tam 10'u başarılı, 40'ı `INSUFFICIENT_BALANCE` olarak FAILED kaydedilir.
- **Aynı `Idempotency-Key` ile 10 paralel istek:** para yalnızca bir kez hareket eder.

Satır kilidi koddan kaldırıldığında bu testlerin kırıldığı doğrulanmıştır (mutasyon kontrolü). Diğer e2e dosyaları;
veritabanı korumalarını (trigger, CHECK), denetim izini, mutabakatı, saat dilimli ve boşluksuz dönemsel raporu, arama filtrelerini
ve kimlik doğrulama/sertleştirmeyi uçtan uca test eder.

Yük testi (çalışan uygulamaya karşı, bağımlılıksız):

```bash
THROTTLE_LIMIT=1000000 docker compose up -d
node scripts/load-test.mjs              # TOTAL, CONCURRENCY, ACCOUNTS env ile ayarlanır
```

## Web arayüzü (bonus)

`frontend/`: React 19 + Vite + TypeScript + Tailwind + TanStack Query. Docker'da nginx ile servis edilir ve `/api`'yi backend'e
proxy'ler (aynı origin: CORS gerekmez, backend adresi koda gömülmez).

- **Genel bakış:** en üstte para birimi başına mutabakat kartları (bakiye ↔ ledger; fark varsa kırmızı rozet). Tarih aralığı
  (Bugün / 7 gün / 30 gün / Tümü) ve dönem (günlük / haftalık / aylık) seçilir; her para birimi için giren, çıkan, net ve işlem
  hacmi çizgi grafiği, dönemsel para akışı sütun grafiği, başarı oranı ve Türkçe hata nedenleri ("Başarısız işlemleri gör →"
  linkiyle). Bir noktanın ya da sütunun üzerine gelince (veya ok tuşlarıyla) o dönemin dökümü görünür. Dönemler İstanbul
  takvimine göredir; raporlar 15 saniyede bir yenilenir.
- **Para hareketi:** kaynak hesap aranarak seçilir; transfer, yatırma ve çekme aynı formdan. Alıcı müşteri adıyla aranarak ya da
  **hesap numarasıyla (IBAN)** seçilir; IBAN girilince sahibin adı, para birimi ve durumu önizlenir, farklı para birimi veya pasif
  hesap için gönderimden önce uyarı çıkar. Hesabın **son gönderdiği alıcılar** son tutarla listelenir (ödemeyi tekrarlamak için).
  Form kullanılabilir bakiyeyi gösterir; her işlem bir **onay penceresinden** geçer.
- **İşlemler:** tüm sistemin işlemleri; durum, tip, para birimi, tarih ve tutar filtreleri URL'de tutulur (paylaşılabilir).
  Referans numarasıyla arama tam eşleşmede detay penceresini doğrudan açar. Satırda kaynak → hedef hesap sahibi ve işlemi yapan.
- **Müşteriler:** ad, e-posta veya TC ile arama (300 ms debounce), sayfalı liste, yeni müşteri; müşteri detayında hesaplar ve hesap açma.
- **Raporlar:** dört rapor uç noktası seçilen tarih aralığıyla: toplam giren/çıkan, dönemsel rapor, başarı/hata istatistikleri ve
  seçilen hesabın açılış/kapanış bakiyeli hareket raporu.
- **Hesap detayı:** bakiye, aktif/pasif geçişi (pasife alma onay ister), hesap ekstresi (Bu ay / Son 30 gün / Tümü), durum geçmişi,
  filtrelenebilir geçmiş ve her satırda işlem sonrası bakiye; satıra tıklayınca ledger kayıtları ve işlemi yapan.
- **Detaylar:** her para hareketi bir `Idempotency-Key` taşır ve onay adımı boyunca aynı kalır; çift tıklama veya ağ hatası sonrası
  tekrar gönderim parayı iki kez hareket ettirmez. Tutarlar hiçbir yerde JS `number`'a çevrilmeden gösterilir (`Intl.NumberFormat`
  string kabul eder; `number` yalnızca grafik geometrisinde kullanılır). Hata kodları ve başarısızlık nedenleri Türkçe gösterilir
  (ham kod `title`'da). Token varsayılan olarak `sessionStorage`'da tutulur; "Beni hatırla" seçilirse `localStorage`'a yazılır.
  Grafikler kütüphanesiz SVG'dir.
- **Tasarım:** renkler `frontend/src/index.css` içindeki token'larda tanımlıdır. Orman yeşili `#244c3c` ve adaçayı `#526c5b`
  yapıyı, turuncu `#fa6e06` ekrandaki tek ana eylemi, çelik mavisi `#425e6a` ikincil veri serisini, krem `#dcdcbb` zemini taşır.
  Arka plandaki tekrar eden desen ve logo, iki hesabı birleştiren "para akışı" motifidir.

## API özeti

Tüm uçlar `/api/v1` altındadır ve `Authorization: Bearer <token>` ister (login ve health hariç).
Para tutarları **string** olarak alınır ve döner (`"250.75"` → `"250.7500"`).

| Metot | Yol | Açıklama |
|---|---|---|
| POST | `/auth/login` | JWT al (dakikada 5 deneme) |
| POST · GET | `/customers` | Müşteri oluştur · sayfalı listele; `q` ile ada göre (içinde geçen), e-posta veya TC kimlik no başına göre arama |
| GET · PATCH | `/customers/{id}` | Detay · güncelle (TC kimlik no değişmez) |
| POST · GET | `/customers/{customerId}/accounts` | Hesap aç · müşterinin hesapları |
| GET | `/accounts?accountNumber=TR…` | Hesap numarasıyla (boşluklu da yazılabilir) hesap ve sahibinin adı; bakiye dönmez |
| GET | `/accounts/{id}` | Hesap detayı ve güncel bakiye |
| PATCH | `/accounts/{id}/status` | `ACTIVE` ↔ `PASSIVE`; gerçek bir değişiklik, yapan kullanıcıyla durum geçmişine yazılır |
| GET | `/accounts/{id}/status-history` | Hesabın durum geçmişi (sayfalı, en yeni önce): eski → yeni durum, kim, ne zaman |
| POST | `/transactions/deposits` | Para yatırma |
| POST | `/transactions/withdrawals` | Para çekme |
| POST | `/transactions/transfers` | İki hesap arası transfer |
| GET | `/transactions/{id}` | İşlem detayı + ledger satırları |
| GET | `/accounts/{id}/transactions` | Hesap geçmişi: `from`, `to`, `type`, `minAmount`, `maxAmount`, `page`, `size`, `sort=createdAt,desc`; her satırda bu hesabın işlem sonrası bakiyesi (`balanceAfter`) |
| GET | `/transactions` | Tüm sistemin işlemleri: hesap geçmişinin filtreleri + `status`, `currency`, `referenceNo` (tam eşleşme); satırda kaynak/hedef hesap sahibi ve işlemi yapan |
| GET | `/reports/summary` | Para birimi bazında giren/çıkan para |
| GET | `/reports/periodic?period=daily\|weekly\|monthly&timezone=UTC\|Europe/Istanbul` | Dönemsel rapor; dönemler seçilen saat diliminin takvimine göre, boş dönemler sıfırla (en fazla 366 dönem) |
| GET | `/reports/accounts/{id}` | Hesap hareket raporu (açılış/kapanış bakiyesi) |
| GET | `/reports/status-stats` | Başarılı/başarısız istatistikleri |
| GET | `/reports/reconciliation` | Mutabakat: para birimi bazında hesap bakiyeleri toplamı ile ledger toplamı, fark ve uyuşmayan hesap sayısı |

### Hata formatı

Tüm hatalar aynı gövdeyle döner; `errorCode` istemcinin güvenebileceği sabit sözleşmedir:

```json
{ "statusCode": 422, "errorCode": "INSUFFICIENT_BALANCE", "message": "Account … does not have sufficient balance",
  "timestamp": "2026-12-02T10:15:30.000Z", "path": "/api/v1/transactions/withdrawals", "correlationId": "6f1c…" }
```

| HTTP | errorCode | Ne zaman |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Geçersiz gövde, sorgu, path id veya header (`details` alanında tüm ihlaller) |
| 400 | `REPORT_RANGE_TOO_LARGE` | Dönemsel rapor 366'dan fazla dönem içeriyor (aralığı daraltın veya daha uzun dönem seçin) |
| 401 | `UNAUTHORIZED` · `INVALID_CREDENTIALS` | Token yok/geçersiz · hatalı kullanıcı adı veya şifre |
| 404 | `CUSTOMER_NOT_FOUND` · `ACCOUNT_NOT_FOUND` · `TRANSACTION_NOT_FOUND` | Kayıt yok |
| 409 | `CUSTOMER_ALREADY_EXISTS` | Aynı e-posta veya TC kimlik no |
| 409 | `DUPLICATE_REQUEST_IN_PROGRESS` | Aynı Idempotency-Key ile istek hâlâ işleniyor |
| 422 | `INSUFFICIENT_BALANCE` · `ACCOUNT_NOT_ACTIVE` · `CURRENCY_MISMATCH` | İş kuralı ihlali (FAILED olarak kaydedilir) |
| 422 | `SAME_ACCOUNT_TRANSFER` · `IDEMPOTENCY_KEY_REUSED` | Aynı hesaba transfer · anahtar farklı istekte tekrar kullanıldı |
| 429 | `TOO_MANY_REQUESTS` | Rate limit |
| 500 | `INTERNAL_ERROR` | Beklenmeyen hata (detay istemciye verilmez, loglanır) |

Her yanıt `x-correlation-id` header'ı taşır; istemci kendi id'sini gönderirse aynısı kullanılır ve loglarda izlenebilir.

## Proje yapısı

```
src/
  auth/          login, global JWT guard, @CurrentUser(), scrypt şifre hash'i
  customers/     müşteri oluşturma, güncelleme, listeleme ve arama
  accounts/      hesap açma, detay, hesap numarasıyla arama, durum ve durum geçmişi
  transactions/  para hareketleri (yazma) + geçmiş, sistem geneli arama ve detay (okuma)
  reports/       SQL raporları ve mutabakat
  common/        hata filtresi, domain exception'lar, sayfalama, para ve validasyon yardımcıları, loglama
  config/        ortam değişkenlerinin doğrulanması
  prisma/        PrismaService, hata sınıflandırma, deadlock retry
  health/        /health
frontend/src/
  api/           HTTP istemcisi, TanStack Query hook'ları, tipler
  components/    alandan bağımsız arayüz parçaları: ui, Modal, grafikler, Layout, Logo
  features/      accounts/ (alıcı seçici, ekstre, durum geçmişi) · transactions/ (para hareketi formu, geçmiş, detay)
  pages/         ekranlar (rotalar)
  lib/           biçimlendirme, etiketler, dönem ve tarih aralığı yardımcıları
prisma/          schema, migration'lar (CHECK, append-only trigger'lar, denetim izi), seed.sql
test/            e2e testleri ve kurulumları (Testcontainers)
scripts/         docker başlangıç ve yük testi script'leri
docs/            ARCHITECTURE.md, api.http
```

## Yapılandırma

Tüm ayarlar `.env` ile verilir ve açılışta doğrulanır (eksik/hatalı değerde uygulama başlamaz). Bkz. [`.env.example`](.env.example).

| Değişken | Varsayılan | Açıklama |
|---|---|---|
| `DATABASE_URL` | — | `connection_limit` = Prisma bağlantı havuzu boyutu |
| `JWT_SECRET` | — | En az 32 karakter |
| `JWT_EXPIRES_IN_SECONDS` | 3600 | Token ömrü |
| `THROTTLE_LIMIT` / `THROTTLE_TTL_SECONDS` | 100 / 60 | IP başına istek limiti |
| `CORS_ORIGINS` | `http://localhost:5173` | Virgülle ayrılmış izinli origin'ler |
| `LOG_LEVEL` | info | pino log seviyesi |
| `SEED_DEMO_DATA` | true | Compose açılışında demo veri yüklensin mi |

## Varsayımlar (Assumptions)

Gereksinimlerde açık olmayan noktalarda verilen kararlar:

1. **Tutarlar string olarak alınır**, en fazla 15 tam + 4 ondalık hane (`NUMERIC(19,4)`). Fazla ondalık **yuvarlanmaz, reddedilir**; bu yüzden sistemde hiçbir yerde yuvarlama yoktur.
2. **Kur çevrimi yoktur.** Hesabın para birimi açılışta belirlenir ve değişmez; transfer yalnızca aynı para birimindeki hesaplar arasında yapılabilir.
3. **PASSIVE hesap** para gönderemez ve alamaz (yatırma ve çekme dahil). Hesap ve müşteri silme yoktur; kapatmanın karşılığı PASSIVE'dir.
4. **Başarısız denemeler** yalnızca iş kuralı ihlallerinde (yetersiz bakiye, pasif hesap, para birimi uyuşmazlığı) FAILED olarak kaydedilir. Validasyon hataları, olmayan hesap (404) ve aynı hesaba transfer kaydedilmez; bunları referans alan bir satır veritabanı kısıtları gereği oluşturulamaz.
5. **"Giren para" = yatırmalar, "çıkan para" = çekimler.** Transferler sistem içi hareket olduğu için ayrıca hacim olarak raporlanır. Farklı para birimleri asla toplanmaz.
6. **Raporlar varsayılan olarak UTC** takvimine göre gruplanır; `timezone=Europe/Istanbul` ile İstanbul takvimi seçilebilir (panel bunu kullanır). Haftalar ISO (Pazartesi) başlar. Tarih aralıkları yarı açıktır: `from` dahil, `to` hariç.
7. **Yetkilendirme tek rollüdür:** giriş yapan her operatör tüm müşteriler üzerinde işlem yapabilir (operatör/back-office API'si varsayımı). Müşteri bazlı sahiplik kontrolü kapsam dışıdır. Her para hareketi ve hesap durum değişikliği, yapan operatörle birlikte kaydedilir.
8. **Idempotency-Key** global olarak benzersizdir (önerilen: UUID), süresi dolmaz; aynı anahtar farklı bir istekle kullanılırsa `IDEMPOTENCY_KEY_REUSED` döner.
9. **TC kimlik no** 11 hane olarak doğrulanır, kontrol hanesi algoritması uygulanmaz ve sonradan değiştirilemez. Hesap numarası IBAN biçimindedir (`TR` + 24 hane) ancak mod-97 kontrol hanesi içermez.
10. Hesap geçmişi başarılı, başarısız ve bekleyen tüm işlemleri gösterir (banka hareket ekranındaki reddedilen işlemler gibi).
