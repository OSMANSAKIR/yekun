# Mimari ve Teknik Kararlar

Bu doküman sistemin nasıl kurulduğunu, **neden** böyle kurulduğunu ve hangi alternatiflerin bilerek reddedildiğini anlatır.
Kod tarafındaki karşılıkları dosya adlarıyla verilmiştir.

## 1. Genel bakış

```mermaid
flowchart LR
  Client -->|HTTP + JWT| G[Guards<br/>Throttler → JWT]
  G --> P[ValidationPipe<br/>DTO whitelist]
  P --> C[Controller<br/>HTTP ↔ DTO]
  C --> S[Service<br/>iş kuralları]
  S --> R[Repository<br/>tek Prisma erişim noktası]
  R --> DB[(PostgreSQL 16<br/>CHECK + trigger)]
  C -. hata .-> F[AllExceptionsFilter<br/>tek tip hata gövdesi]
```

| Katman | Sorumluluk | Yapmadığı |
|---|---|---|
| Controller | Route, parametre/DTO bağlama, entity → response DTO dönüşümü, Swagger sözleşmesi | İş kuralı içermez |
| Service | İş kuralları, akış (ör. idempotency → PENDING → settle → FAILED) | HTTP cevabı kurmaz, SQL yazmaz |
| Repository | Tüm veritabanı erişimi, transaction sınırı, kilitleme, retry | İş kuralına karar vermez |

**Modüller:** `auth`, `customers`, `accounts`, `transactions`, `reports`, ortak altyapı için `common`, `prisma`, `health`.
Bağımlılık tek yönlüdür: `transactions` ve `reports` → `accounts` → `customers`. Döngü yoktur.

**Repository'ler için ayrı interface tanımlanmadı.** Her repository'nin tek bir implementasyonu var ve Nest DI testlerde
sınıfın yerine mock vermeyi zaten sağlıyor. İkinci bir implementasyon (ör. read replica) gerektiğinde abstract class'a
çevirmek tek bir dosyalık değişikliktir. Bugün eklemek, kullanılmayan bir soyutlama olurdu.

**Okuma/yazma ayrımı (hafif CQRS):** `TransactionsService` yalnızca para hareketlerini, `TransactionHistoryService` yalnızca
sorguları yönetir. Okumalar ileride read replica'ya yönlendirilmek istenirse tek bir repository değişir.

## 2. Veri modeli

```mermaid
erDiagram
  customers ||--o{ accounts : "sahibi"
  accounts ||--o{ transactions : "source / target"
  transactions ||--o{ ledger_entries : "1 (deposit/withdrawal) veya 2 (transfer)"
  accounts ||--o{ ledger_entries : ""
  accounts ||--o{ account_status_history : ""
  users ||--o{ transactions : "performed_by"
  users ||--o{ account_status_history : "changed_by"
  customers { uuid id PK; varchar email UK; char11 national_id UK }
  accounts { uuid id PK; varchar account_number UK; char3 currency; numeric19_4 balance "CHECK >= 0"; enum status }
  transactions { uuid id PK; varchar reference_no UK; enum type; enum status; numeric19_4 amount "CHECK > 0"; varchar idempotency_key UK; varchar failure_reason }
  ledger_entries { uuid id PK; enum direction; numeric19_4 amount; numeric19_4 balance_after }
  users { uuid id PK; varchar username UK; varchar password_hash }
  account_status_history { uuid id PK; enum old_status; enum new_status; timestamptz changed_at }
```

- **`transactions`**: her deneme (başarılı, başarısız, bekleyen) bir satırdır. `reference_no` (`TRX-20261202-00000042`) bir
  PostgreSQL sequence'inden üretilir. Yapı gereği benzersizdir, uygulamada "üret, çakışırsa tekrar dene" döngüsü yoktur.
- **`ledger_entries`** (çift taraflı kayıt): her başarılı hareket için hesap başına bir satır. Transferde kaynağa DEBIT,
  hedefe CREDIT yazılır ve satır, hareketten hemen sonraki bakiyeyi (`balance_after`) taşır. Böylece
  `bakiye = Σ CREDIT − Σ DEBIT` her an denetlenebilir. Eşzamanlılık testleri tam olarak bunu doğrular.
- **Denetim izi:** `transactions.performed_by` işlemi isteyen operatörü (JWT `sub`) tutar ve yalnızca INSERT anında
  yazılır. Başarısız deneme aynı satır güncellenerek kaydedildiği için kimin denediği de korunur. Idempotent tekrar orijinal
  satırı döndürür, `performed_by` değişmez. Hesap durum değişiklikleri `account_status_history` tablosuna eski → yeni durum,
  kim ve ne zaman olarak yazılır. Durum güncellemesi ve tarihçe satırı aynı DB transaction'ında, hesap satırı
  `FOR NO KEY UPDATE` ile kilitlenerek yazılır. Bu, settle'ın aldığı kilitle aynıdır: aynı hesaptaki bir transfer ile durum
  değişikliği sıraya girer, transfer ya pasifleştirmeden önce tamamlanır ya da hesabı PASSIVE görür. Durum zaten istenen
  değerdeyse hiçbir şey yazılmaz. Seed verisinde `performed_by` NULL'dır.
- **Neden `version` kolonu yok?** Kilitleme pesimistik (`FOR NO KEY UPDATE`). Optimistik kilitleme için kullanılacak bir
  `version` kolonu hiç okunmayacağı için ölü kod olurdu.

### Veritabanı seviyesinde korumalar (son savunma hattı)

Kodda bir hata olsa bile veritabanı tutarsız durumu kabul etmez:

| Koruma | Nerede |
|---|---|
| `balance >= 0`, `amount > 0`, `balance_after >= 0` | `…_init_schema/migration.sql` |
| İşlem tipine göre şekil: DEPOSIT yalnız hedef, WITHDRAWAL yalnız kaynak, TRANSFER ikisi de ve **farklı** | `transactions_accounts_match_type` |
| `failure_reason` yalnızca FAILED işlemde, `completed_at` yalnızca sonuçlanmış işlemde dolu olabilir | CHECK |
| Para birimi `^[A-Z]{3}$`, TC kimlik no `^[0-9]{11}$` | CHECK |
| **Geçmiş silinemez:** `transactions` için DELETE ve `ledger_entries` için UPDATE/DELETE reddedilir | `…_append_only_history` (trigger) |
| Bir işlem yalnızca **bir kez** PENDING → SUCCESS/FAILED olabilir; o sırada da yalnızca `status`, `failure_reason`, `completed_at` değişebilir (`performed_by` dahil diğer her şey sabit) | `guard_transaction_update()` |
| **Durum tarihçesi silinemez ve değiştirilemez**; bir tarihçe satırı gerçek bir değişiklik olmalıdır (`old_status <> new_status`) | `…_audit_trail` (trigger + CHECK) |

Trigger'lar satır düzeyinde olduğu için `TRUNCATE`'i durdurmaz. Testler temizliği bu sayede yapabilir. Production'da
uygulamanın DB kullanıcısına `TRUNCATE`/`DELETE` yetkisi verilmemelidir (rol ayrımı, §10).

## 3. Para

- Veritabanında **`NUMERIC(19,4)`**, kodda `Prisma.Decimal` (decimal.js). JS `number` (IEEE-754 float) hiçbir para
  hesabında kullanılmaz: `0.1 + 0.2 !== 0.3`.
- API'de tutarlar **string** olarak alınır ve döner (`"250.75"` → `"250.7500"`). JSON number da float'tır ve istemci
  tarafında hassasiyet kaybettirir.
- Girdi `^\d{1,15}(\.\d{1,4})?$` ve sıfırdan büyük olmalıdır (`IsMoneyAmount`). 4'ten fazla ondalık **reddedilir**,
  yuvarlanmaz. Kur çevrimi olmadığı için sistemde yuvarlama gerektiren hiçbir işlem yoktur.
- Bakiye güncellemesi SQL'de yapılır (`balance = balance + $delta`). Uygulama bakiyeyi okuyup yazmaz; bu sayede
  "kayıp güncelleme" (lost update) imkânsızdır.

## 4. Eşzamanlılık ve tutarlılık

### 4.1 Bir transferin yaşam döngüsü

```mermaid
sequenceDiagram
  participant API as TransactionsService
  participant DB as PostgreSQL
  API->>DB: Idempotency-Key daha önce görüldü mü?
  alt görüldü
    DB-->>API: orijinal işlem → aynı sonucu döndür (200 + Idempotent-Replayed)
  end
  API->>DB: hesapları oku (404 kontrolü, para birimi)
  API->>DB: INSERT transaction (PENDING, idempotency_key)  — anahtarı atomik olarak sahiplenir
  rect rgb(235, 245, 255)
  note over API,DB: Tek DB transaction (READ COMMITTED)
  API->>DB: SELECT … WHERE id = ANY(..) ORDER BY id FOR NO KEY UPDATE
  API->>API: kuralları KİLİTLİ satırlar üzerinde kontrol et (aktif mi, para birimi, bakiye)
  API->>DB: her taraf için: UPDATE balance + INSERT ledger_entry (tek ifade)
  API->>DB: UPDATE transaction SET status = SUCCESS
  end
  alt iş kuralı ihlali
    API->>DB: ROLLBACK, ardından ayrı ifadede status = FAILED, failure_reason = <errorCode>
  end
```

Kod: `transactions.service.ts` (akış), `settlement-rules.ts` (saf kurallar), `transactions.repository.ts` (`settle`).

### 4.2 Kilitleme stratejisi: pesimistik, sıralı satır kilidi

- **Kilitler deterministik sırada alınır** (`ORDER BY id`). Ayşe→Mehmet ve Mehmet→Ayşe transferleri aynı anda gelirse
  ikisi de önce küçük id'li hesabı kilitlemeye çalışır. Biri bekler, diğeri biter; döngüsel bekleme (deadlock) oluşamaz.
  PostgreSQL'de `LockRows` düğümü `Sort`'un üstündedir, yani satırlar sıralandıktan sonra o sırayla kilitlenir.
- **`FOR UPDATE` yerine `FOR NO KEY UPDATE`:** Yeni bir `transactions` satırı eklenirken foreign key kontrolü hesap
  satırına `FOR KEY SHARE` kilidi koyar. `FOR UPDATE` bu kilitle çakışır. İki hesaplı bir insert'in FK kilitleri ile
  sıralı settle kilitleri ters sırada çakışıp **gerçek bir deadlock** üretebilirdi. `FOR NO KEY UPDATE`, anahtar olmayan
  kolonları güncelleyen bir UPDATE'in zaten aldığı kilittir. Bakiye değişikliklerini birbirine karşı sıraya sokar ama FK
  kontrollerini bloklamaz.
- **Kurallar kilitten sonra kontrol edilir.** "Önce bakiyeyi oku, sonra düş" yaklaşımındaki kontrol ile yazma arasındaki
  boşluk (TOCTOU) böylece kapanır.
- **Çekim ve yatırma da aynı yolu kullanır** (tek taraflı transfer gibi). Koşullu `UPDATE … WHERE balance >= $1`
  alternatifi de vardı. Tek ve tutarlı bir kod yolu ile her işlem için ledger satırı ve `balance_after` yazılabilmesi
  için kilitli yol seçildi.

### 4.3 Neden READ COMMITTED, neden SERIALIZABLE değil?

Karar verilen her satır açıkça kilitlendiği için READ COMMITTED yeterlidir. Kilitlenen satırın en güncel hâli okunur
(PostgreSQL kilidi bekledikten sonra satırı yeniden değerlendirir). SERIALIZABLE aynı garantiyi çok daha fazla
`40001` iptaliyle sağlardı: her çakışmada tüm transaction'ın tekrar çalışması gerekir ve yük altında retry fırtınasına yol açar.

### 4.4 Pesimistik mi, optimistik mi?

Para transferinde aynı hesaba (özellikle kurumsal veya "sıcak" hesaplara) eşzamanlı yazma beklenen bir durumdur.
Optimistik kilitleme (version + retry) çakışma nadir olduğunda verimlidir, sık olduğunda ise sürekli retry demektir.
Pesimistik kilit, kısa transaction'larla birlikte (tek round-trip'te kilit, 2 ifade, commit) bekleyeni sıraya sokar ve
işi bir kez yapar. Okuma ağırlıklı ve çakışması nadir bir varlık (ör. müşteri profili) için optimistik kilit tercih edilirdi.

### 4.5 Retry

`withTransactionRetry` (`prisma/transaction-retry.ts`): `40P01` (deadlock) ve `40001` (serialization) hatalarında tüm
transaction en fazla 3 kez, küçük rastgele (jitter) beklemelerle yeniden çalıştırılır. Sıralı kilit nedeniyle normalde hiç
devreye girmemelidir; bir güvenlik ağıdır. İş kuralı hataları hiçbir zaman tekrar denenmez.

### 4.6 Idempotency

- İstemci `Idempotency-Key` header'ı gönderebilir (önerilen: UUID).
- İlk istek PENDING satırını **anahtarla birlikte** ekler. Unique index nihai hakemdir: aynı anda gelen kopyalardan yalnızca
  biri ekleyebilir, diğerleri `P2002` alır ve kazananın sonucuna yönlendirilir.
- Tekrar edilen istek:
  - SUCCESS → orijinal işlem döner (`200`, `Idempotent-Replayed: true`).
  - FAILED → aynı hata kodu döner.
  - Hâlâ PENDING → `409 DUPLICATE_REQUEST_IN_PROGRESS`.
  - Aynı anahtar, farklı istek → `422 IDEMPOTENCY_KEY_REUSED`. Tip, tutar ve hesaplar, saklanan satırla karşılaştırılır;
    ayrı bir "request hash" kolonu gerekmez.
- **İstemci timeout alıp tekrar denerse:** ilk istek commit olmuşsa ikinci istek orijinal sonucu alır; olmamışsa ya hâlâ
  PENDING'dir (409, biraz sonra tekrar dene) ya da işlem hiç yazılmamıştır ve normal şekilde yürür. Para iki kez hareket etmez.

### 4.7 Başarısız denemelerin kaydı

İş kuralı ihlalinde settle transaction'ı geri alınır. Ardından PENDING satırı **ayrı bir ifadeyle** FAILED yapılır
(`failure_reason = errorCode`). Bu ifade `WHERE status = 'PENDING'` koşulludur: commit sırasında bağlantı kopup işlem aslında
başarılı olmuşsa, satırın yanlışlıkla FAILED'a çekilmesi mümkün değildir (trigger da buna izin vermez).
Teknik hatalar `PROCESSING_ERROR` sebebiyle kaydedilir.

## 5. Geçmiş ve raporlar

- **Geçmiş** (`GET /accounts/{id}/transactions`): `source = X OR target = X`. Filtreler: tarih `[from, to)`, tip, tutar
  aralığı (ondalık olarak karşılaştırılır). Sıralama yalnızca whitelist'teki alanlarla (`createdAt`, `amount`) yapılabilir.
  Aynı değere sahip satırlarda `id` ikinci sıralama ölçütüdür (sayfalar kaymaz). `size` en fazla 100.
- **İşlem sonrası bakiye:** hesap geçmişinin her satırı, o işlemin **bu hesaba ait** ledger satırındaki `balance_after`
  değerini taşır (banka ekstresindeki "bakiye" sütunu). Prisma `include: { ledgerEntries: { where: { accountId } } }` ile
  sayfanın tamamı için tek bir toplu sorgu (`transaction_id IN (…) AND account_id = …`, `ledger_entries(transaction_id)`
  index'i) çalışır, satır başına sorgu yoktur. Başarısız denemenin ledger satırı olmadığı için değer `null` döner.
- **Hesap numarasıyla arama** (`GET /accounts?accountNumber=`): tam eşleşme, unique index. Girdi boşluklar atılıp büyük harfe
  çevrildikten sonra `TR` + 24 hane olarak doğrulanır. Cevap **bakiye içermez**; yalnızca hesap, para birimi, durum ve sahibinin
  adı döner. Bu uç, alıcıyı göndermeden önce tanımak içindir ve bir hesap numarasını bilmek bakiyeyi görmeye yetmemelidir.
- **Müşteri araması** (`GET /customers?q=`): ad içinde geçen (`ILIKE`), e-posta ve TC kimlik no başından eşleşme. Prisma
  `contains`/`startsWith` değerlerini LIKE kalıbına olduğu gibi koyduğu için `%` ve `_` repository'de kaçırılır; aksi halde
  `q=%` bütün müşterileri döndürüyordu (e2e testi bunu yakaladı).
- **Sistem genelindeki liste** (`GET /transactions`): hesap geçmişinin filtrelerine durum, para birimi ve referans no (tam
  eşleşme, unique index) eklenir. Sorgu DTO'su hesap geçmişi DTO'sundan türer, validasyon tekrar yazılmaz. İki uç da aynı
  `findPage` sorgusunu kullanır; her satır iki tarafın hesap numarası ile sahibinin **yalnızca adını** (TC ve e-posta değil)
  ve işlemi yapan kullanıcıyı taşır. Bu ilişkiler Prisma `include` ile ilişki başına tek, toplu bir sorguyla gelir (N+1 yok).
- **Raporlar tamamen SQL'de** hesaplanır (`reports.repository.ts`). Tek sorguda birden çok metrik `SUM(...) FILTER (WHERE ...)`
  ile, dönemler `date_trunc` ile çıkarılır. Uygulamaya tek bir işlem satırı yüklenmez.
- **Dönemsel rapor, saat dilimi ve boş dönemler SQL'de:** `timezone` parametresi (whitelist: `UTC`, `Europe/Istanbul`;
  varsayılan `UTC`, eski istemciler aynı sonucu alır) ile gruplama `date_trunc(unit, created_at AT TIME ZONE tz)` olarak yapılır.
  Böylece İstanbul'da gece 02:30'da yapılan işlem UTC'deki önceki güne değil, kendi gününe düşer. Boş dönemler
  `generate_series` ile üretilip sıfırla döner; para birimi × dönem kombinasyonu eksiksizdir. Aralığın başı verilmezse ilk başarılı
  işlem, sonu verilmezse `now()` kullanılır. İstemcinin boşluk doldurması gerekmez; her istemcinin (panel, dışa aktarım, başka
  servis) aynı işi farklı yapma riski de ortadan kalkar. Saat dilimi değeri `AT TIME ZONE`'a parametre olarak gider ve
  whitelist dışındaki her değer 400 döner. Tek rapordaki dönem sayısı en fazla 366'dır: servis önce dönemleri sayar, fazlaysa
  seriyi hiç üretmeden `REPORT_RANGE_TOO_LARGE` (400) döner. Böylece "son 20 yıl, günlük" gibi bir istek 7 bin satırlık cevap üretmez.
- **Giren para = yatırma, çıkan para = çekim.** Transfer sistem içi hareket olduğundan `transferVolume` olarak ayrı raporlanır.
  Her metrik **para birimi bazında** döner.
- **Hesap raporunun açılış bakiyesi**, `from`'dan önceki ledger hareketlerinin toplamıdır. "Son satırın `balance_after`
  değeri" yaklaşımı, aynı milisaniyedeki iki kayıtta sıralamaya bağlı kalırdı. Ledger zamanı `clock_timestamp()` ile, yani
  kilit alındıktan sonra paranın gerçekten hareket ettiği anda yazılır (`now()` transaction başlangıcını verirdi).
- **Başarı oranının paydasında** yalnızca sonuçlanmış (SUCCESS + FAILED) işlemler vardır. Hiç tamamlanmış işlem yoksa oran `null` döner.
- **Mutabakat** (`GET /reports/reconciliation`): para birimi bazında `SUM(accounts.balance)` ile ledger'dan yeniden kurulan
  bakiye (`SUM(CREDIT) - SUM(DEBIT)`) karşılaştırılır. Fark ve uyuşmayan hesap sayısı döner. Sorgu **tek SQL ifadesi** olduğu
  için tek bir snapshot okur: o sırada commit olan bir transferin ya iki bacağı birden görülür ya hiçbiri. Bu yüzden sağlıklı
  bir sistemde fark yük altında da 0'dır. Toplamın yanında **hesap bazında** da karşılaştırma yapılır, çünkü bir hesapta +10,
  diğerinde −10 olan iki hata toplamda birbirini götürür. Fark çıkarsa servis bunu `error` seviyesinde loglar: bakiye settle
  yolu dışından değişmiş demektir. Uç nokta tarih aralığı almaz; o anın fotoğrafıdır.

## 6. Index'ler ve ölçülen sorgu planları

Ölçüm ortamı: PostgreSQL 16 (Docker Desktop, macOS), **500.000 işlem**, 725.000 ledger satırı, 5.000 hesap, 12 aya yayılmış
veri (`transactions` tablosu 251 MB). Sorgular uygulamanın çalıştırdığı SQL ile birebir aynıdır. Komut:
`EXPLAIN (ANALYZE, BUFFERS)`.

| Index | Kullanan sorgu | Ölçülen plan | Süre |
|---|---|---|---|
| `transactions(source_account_id, created_at DESC)` + `transactions(target_account_id, created_at DESC)` | Hesap geçmişi (`OR`) | BitmapOr (iki Bitmap Index Scan) → top-N heapsort | **0,19 ms** (285 işlemli en yoğun hesap); tarih + tip + tutar filtreli: 0,06 ms |
| ↳ aynı sorgu bu iki index **olmadan** | | `created_at` index'i geriye taranıyor, **52.474 satır** filtreyle atılıyor | 11,3 ms (az işlemli hesapta tüm tablo) |
| `transactions(created_at)` | summary / periodic / status-stats (tarih aralığı) | Index Scan (aralık) → HashAggregate | 1 ay: **19 ms** (39 bin satır) |
| `ledger_entries(account_id, created_at DESC)` | Hesap hareket raporu | Index Scan | **0,21 ms** |
| `ledger_entries(transaction_id)` | İşlem detayı (ledger satırları) | FK + detay sorgusu | — |
| `accounts(customer_id)` | Müşterinin hesapları; FK (PostgreSQL FK'ye otomatik index koymaz) | Index Scan | 0,07 ms |
| `accounts` PK | Settle kilidi (`id = ANY(..) ORDER BY id FOR NO KEY UPDATE`) | Bitmap Index Scan → Sort → LockRows | 0,26 ms |
| Unique: `reference_no`, `idempotency_key`, `email`, `national_id`, `account_number`, `username` | Arama + bütünlük | | |

**Bilerek eklenmeyen index'ler:**

- `transactions(type)` ve `transactions(status)`: Bu kolonlarda sadece 3 farklı değer var, üstelik işlemlerin büyük
  çoğunluğu SUCCESS. Index seçici olmaz; planner kullanmaz ama her insert'in maliyetini artırır.
- `(status, created_at)`: SUCCESS filtresi satırların %95'ini geçirdiği için `created_at` index'i aynı işi görüyor.
  Sistem genelindeki işlem listesi (`GET /transactions`) eklendiğinde bu karar, onun en sık sorgusu olan
  "başarısız işlemler, en yeni önce" için **ölçülerek yeniden verildi** (aşağıda).

**`GET /transactions?status=FAILED` için `(status, created_at)` gerekli mi?** Aynı yöntemle (500 bin işlem, %5'i FAILED) ölçüldü:

| Sorgu | Index yok (bugün) | `(status, created_at DESC, id DESC)` | Kısmi: aynı kolonlar `WHERE status <> 'SUCCESS'` |
|---|---|---|---|
| İlk sayfa (`LIMIT 20`, en yeni önce) | `created_at` geriye, 380 satır elenir: **0,21 ms** | Index Only Scan: 0,05 ms | Index Only Scan: 0,36 ms |
| Aynı filtrenin `count(*)`'u (sayfalama için) | Parallel Seq Scan: **15 ms** | 2,3 ms | 2,3 ms |
| Son 30 gün + `count(*)` (paneldeki link) | `created_at` aralığı: **5 ms** | 0,3 ms | — |
| Index boyutu | — | 24 MB | 1,2 MB |
| **Settle yazma yolu** (pgbench: PENDING ekle + SUCCESS'e güncelle, 8 istemci) | **13.149 tps, %99,9 HOT** | 11.975 tps (−%9), **%0 HOT** | 12.379 tps (−%6), **%0 HOT** |

Karar: **eklenmedi.** Okuma tarafı zaten mevcut `created_at` index'iyle milisaniye altında (ilk sayfa) ve birkaç ms
(sayım) çalışıyor; bu sorgu operatör ekranından, seyrek gelir. Buna karşılık `status`'u içeren her index (kısmi index'in
koşulu da dahil) settle'daki `PENDING → SUCCESS` güncellemesinin HOT (heap-only tuple) olmasını engeller: her işlemde
tablonun tüm index'lerine yeni girdi yazılır. Sistemin en sıcak yolunu, seyrek bir okuma için %6–9 yavaşlatmak doğru takas
değil. Ne zaman eklenir: başarısız oranı çok düşerse (ilk sayfada elenen satır sayısı artar) veya tablo büyüyüp sayım
pahalılaşırsa; o zaman 20 kat küçük olan kısmi index tercih edilir. Referans numarası araması unique index'i kullanır (0,02 ms).

**Müşteri araması için `pg_trgm` gerekli mi?** 200 bin müşteriyle ölçüldü (`ILIKE '%q%' OR email LIKE 'q%' OR national_id LIKE 'q%'`):

| | Nadir terim | Sık terim ("demir", 16 bin eşleşme) | Ek boyut |
|---|---|---|---|
| Index yok (bugün) | Parallel Seq Scan: 31 ms | 28 ms | — |
| Yalnızca trigram GIN (ad + e-posta) | **Yine Seq Scan**: 32 ms | 28 ms | 15 MB |
| Trigram GIN (ad) + `varchar_pattern_ops` (e-posta) + `bpchar_pattern_ops` (TC) | BitmapOr: **1 ms** | 11,5 ms | 23,5 MB (tablo 23 MB) |

İkinci satır öğreticidir: `OR`'un **bir** dalı bile index kullanamazsa (TC'de önek araması; varsayılan collation'da düz btree
`LIKE 'x%'`'i karşılamaz) bütün sorgu tam taramaya düşer. Yani trigram tek başına yetmez, her dala uygun index gerekir.
Karar: **şimdilik eklenmedi.** Bu bir operatör araması; panelde 300 ms debounce ile çalışıyor ve 200 bin müşteride bile 30 ms.
`pg_trgm` bir PostgreSQL eklentisidir (managed veritabanlarında ayrıca izin ister); müşteri sayısı milyonlara çıkarsa veya arama
müşteriye açılırsa üç index birlikte, yeni bir migration'la eklenir.

**Ölçümde ortaya çıkan iki bulgu (bilerek düzeltilmedi, ölçek planında):**

1. 3 aylık **günlük periodic rapor** 120 bin satırı sıralarken `work_mem` (4 MB) aşılıyor ve diske taşıyor
   (`external merge, 4 MB`): **100 ms**.
2. **Aralıksız status-stats** tüm tabloyu tarıyor (Parallel Seq Scan): **100 ms**. Aralık verildiğinde index kullanılıyor.

Her ikisinin kalıcı çözümü, günlük ön-hesaplanmış özet tablosudur (§10).

## 7. Güvenlik

- **Varsayılan olarak kapalı:** `JwtAuthGuard` global olarak kayıtlıdır. Yalnızca `@Public()` ile işaretli uçlar
  (login, health) açıktır. Yeni bir endpoint yanlışlıkla açık kalamaz.
- **Şifreler** Node'un yerleşik `scrypt`'i ile (memory-hard, tuzlu) saklanır; karşılaştırma `timingSafeEqual` ile sabit sürede
  yapılır. Kullanıcı yoksa da sahte bir hash'e karşı scrypt çalıştırılır. Böylece cevap süresi ve hata kodu
  (`INVALID_CREDENTIALS`) kullanıcı adının var olup olmadığını sızdırmaz.
- **Kim yaptı bilgisi token'dan gelir:** guard doğruladığı JWT payload'ını isteğe koyar, `@CurrentUser()` decorator'ı onu
  controller'a verir ve controller kullanıcı id'sini servise düz bir parametre olarak geçirir. Servisler HTTP isteğini görmez.
  Kimlik istemcinin gönderdiği bir alandan değil, imzalı token'dan alınır; bu yüzden bir operatör başkası adına işlem kaydedemez.
- **Passport kullanılmadı:** tek bir Bearer stratejisi için 3 ek paket yerine 20 satırlık okunabilir bir guard yeterli.
- **Rate limit:** önce throttler, sonra auth çalışır. Global limit IP başına 100 istek/dakika, login için 5 deneme/dakika (brute force).
- **Girdi doğrulama:** global `ValidationPipe` ile `whitelist` + `forbidNonWhitelisted` (mass assignment'a karşı), sıralama
  alanı whitelist'i, tüm SQL parametreli (`$queryRaw` tagged template). String birleştirerek SQL kurulmaz.
- **helmet** (CSP dahil) ve yalnızca izinli origin'lere CORS.
- **Loglama:** pino JSON logları her istekte yalnızca id, method, url ve status yazar. Header, token ve gövde loglanmaz. Her para
  hareketi `referenceNo` ve correlation id ile loglanır. Dışarıdan gelen `x-correlation-id` yalnızca güvenli karakterlerden
  oluşuyorsa kabul edilir (log injection'a karşı).
- **Hatalar:** beklenmeyen hatalarda istemciye SQL veya stack trace gitmez (`INTERNAL_ERROR`); ayrıntı yalnızca loga yazılır.
- **Yapılandırma** açılışta doğrulanır (`env.validation.ts`). `JWT_SECRET` en az 32 karakter olmalıdır; secret'lar repoda
  değil, `.env`'dedir.

## 8. Test stratejisi

| Seviye | Ne test ediliyor | Araç |
|---|---|---|
| Unit (85) | Saf iş kuralları (`settlement-rules`), servis akışları (idempotency replay, FAILED kaydı, aynı hesap, işlemi yapan), hesap durum değişikliğinde tarihçe kuralı, mutabakat kararı, dönem sınırı, retry sınıflandırması, DTO doğrulama (tutar regex'i, tarih/tutar aralığı, sort ve saat dilimi whitelist'i), hata filtresi, şifre hash'i, rapor oranları | Jest, mock repository |
| e2e (111) | Gerçek HTTP + gerçek PostgreSQL 16 + gerçek migration'lar (trigger ve CHECK dahil): para hareketleri, geçmiş ve sistem geneli arama, işlem sonrası bakiye, raporlar (saat dilimi, boş dönemler), mutabakat, denetim izi, auth, rate limit, helmet, CORS, OpenAPI dokümanının üretilmesi | Testcontainers, Supertest |
| Eşzamanlılık | 100 paralel transfer, 50 paralel çekim, 10 paralel aynı-anahtar isteği (bkz. README) | e2e |

- e2e testleri auth'u kapatmaz, imzalı token ile çağırır. Rate limit ayrı bir uygulama örneğinde test edilir.
- Testler deterministiktir: rastgele veri yerine sabit desenler, her suite başında `TRUNCATE`.
- **Mutasyon kontrolü:** `FOR NO KEY UPDATE` koddan kaldırıldığında eşzamanlılık testlerinden ikisinin kırıldığı
  doğrulandı. Yani testler gerçekten race condition'ı yakalıyor.
- Kapsam: e2e %98,6 satır / %84,5 branch. Unit %48, çünkü controller ve repository'ler bilerek gerçek DB'ye karşı test ediliyor.

## 9. Performans ve yük testi

`scripts/load-test.mjs` (bağımlılıksız). Eşzamanlı transferler gönderir, sonunda toplam bakiyenin korunduğunu doğrular.
Ortam: MacBook, Docker Desktop, app + PostgreSQL aynı makinede, 2000 transfer.

| Eşzamanlılık | Hesap | Throughput | p50 | p95 | p99 | Hata | Para korundu |
|---|---|---|---|---|---|---|---|
| 10 | 200 | ~95 req/s | 102 ms | 147 ms | 176 ms | 0 | ✓ |
| 50 | 200 | ~95 req/s | 493 ms | 765 ms | 1011 ms | 0 | ✓ |
| 50 | 10 (sıcak hesaplar) | ~90 req/s | 117 ms | 3,3 s | 7,6 s | 0 | ✓ |

**Doğruluk** her senaryoda tamdır: hiç 5xx yok, hiç deadlock sızmadı, toplam para korundu.

**Throughput tavanı** (~95 req/s) eşzamanlılıktan bağımsız sabit kalıyor ve test sırasında CPU neredeyse boşta. Elenen
hipotezler (her biri ölçülerek): bağlantı havuzu boyutu (10 → 50 fark yok), Docker port yönlendirmesi (test Docker ağı içinden
de aynı), WAL fsync (`synchronous_commit=off` ile aynı). Sırayla gönderilen tek bir transfer 30–40 ms sürüyor
(~9 DB round-trip × ~3–4 ms). Kalan en güçlü aday, Prisma interactive transaction'larının bağlantı başına round-trip maliyeti.
İlk adım `pg_stat_statements` ve Prisma metrics ile profillemek olur. Sıcak hesap senaryosundaki p99, satır kilidinin
beklenen bedelidir: aynı hesaba yazmalar sıraya girer (doğruluk için bilinçli tercih).

## 10. Bilinen sınırlar ve ödünleşimler

| Konu | Bugün | Neden / ne zaman değişir |
|---|---|---|
| Takılı PENDING | Uygulama settle ortasında çökerse işlem PENDING kalır | Bir reconciliation job, N dakikadan eski PENDING'leri FAILED'a çekmeli (trigger buna izin verir) |
| Sayfalama | OFFSET | Derin sayfalarda yavaşlar → `(created_at, id)` keyset/cursor pagination |
| Açılış bakiyesi | Hesabın tüm geçmişi toplanır | Çok uzun geçmişli hesaplarda günlük bakiye snapshot tablosu |
| Raporlar | Canlı tablodan aggregate | Büyük hacimde günlük özet tablosu ve read replica |
| Rate limit sayaçları | Bellekte (instance başına) | Birden fazla instance → Redis storage |
| Yetkilendirme | Tek rol | Rol (RBAC) ve müşteri-hesap sahiplik kontrolü |
| DB rolleri | Tek kullanıcı | Uygulama rolü: `transactions`/`ledger_entries` üzerinde yalnızca INSERT ve SELECT; DELETE/TRUNCATE yetkisi yok |
| Raporlarda saat dilimi | `timezone` parametresi; whitelist'te `UTC` ve `Europe/Istanbul` var, panel İstanbul'u gönderir | Başka ülkelerde çalışılırsa whitelist'e eklenir. Bir müşteri tabanının kendi saat dilimi olacaksa değer hesap veya kullanıcı ayarından alınır |
| Mutabakat maliyeti | Her çağrıda tüm ledger taranır | Büyük hacimde günlük bakiye snapshot'ı + yalnızca o günün satırlarını kontrol eden artımlı mutabakat |

## 11. 10 kat (ve ötesi) ölçek için plan

Günde milyonlarca işlem hedefinde, önem sırasına göre:

1. **Ölç, sonra değiştir:** `pg_stat_statements`, Prisma metrics, p99 alarmları. §9'daki round-trip maliyetini azaltmak için
   settle akışını tek bir SQL fonksiyonuna (veya CTE zincirine) indirmek: kilit + kural + yazma tek round-trip.
2. **Okuma yükünü ayırmak:** geçmiş ve raporları read replica'ya yönlendirmek (CQRS ayrımı zaten hazır).
3. **Raporlar için ön-hesaplama:** `daily_account_summary` ve `daily_currency_summary` tabloları (ledger'dan artımlı
   doldurulur). Raporlar milyonlarca satır yerine birkaç yüz satır okur. `work_mem` taşması ve tam tablo taraması biter.
4. **Partitioning:** `transactions` ve `ledger_entries` tablolarını `created_at`'e göre aylık partition'lamak. Eski ayların
   index'leri küçülür, arşivleme `DETACH PARTITION` ile yapılır (silme olmadan, append-only ile uyumlu). Zaman sıralı ve
   sadece eklenen veride `created_at` için BRIN index de çok küçük ve etkili olur.
5. **Sıcak hesaplar:** çok yoğun tek hesaplarda (ör. bir şirketin tahsilat hesabı) satır kilidi darboğaz olur. Hesabı alt
   hesaplara bölmek (sharded balance) veya bu hesaplara gelen kredileri toplu (batch) işlemek gerekir.
6. **Olay yayını:** başarılı işlemleri aynı DB transaction'ında bir **outbox** tablosuna yazıp (bildirim, fraud, muhasebe)
   asenkron sistemlere güvenle aktarmak. İleri aşamada ledger zaten olay kaydı olduğu için event sourcing'e doğal bir geçiş yolu var.
7. **Yatay ölçek:** uygulama stateless olduğundan (JWT, DB'de idempotency) instance sayısı artırılabilir. Rate limit için
   Redis, bağlantı sayısı için PgBouncer (transaction pooling) gerekir.

## 12. Daha fazla zamanım olsaydı

Bu bölümdeki işlerin hepsi (denetim izi, sistem genelindeki işlem listesi ve referans araması, hesap numarasıyla alıcı seçimi ve
müşteri araması, işlem sonrası bakiye, saat dilimli ve boşluksuz dönemsel rapor) tamamlanıp ilgili bölümlere taşındı. Açık kalan
kararlar §6'da (`(status, created_at)` index'i ve `pg_trgm`) ve §10'da (ölçek ve işletim) ölçümleriyle birlikte duruyor.
