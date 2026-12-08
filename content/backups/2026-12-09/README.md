# Pasaj yedeği — 9 Aralık 2026

Canlı Tomar veritabanının **9 Aralık 2026, 01.14 Türkiye saatiyle** alınan kopyasıdır. Yedekte **340 pasaj**, 14 akış sürümü, 3.850 sıralama kaydı ve 14 günlük yayın kaydı bulunur.

| Dosya | İçerik |
| --- | --- |
| [passages.json](passages.json) | Pasaj metinleri, canlı kimlikler, eser/yazar/çevirmen/kaynak bilgileri, yayın tarihleri, akış sıralamaları ve seçkinin kaynak/hak notları |
| [passages.sql](passages.sql) | `passages`, `feed_versions`, `feed_positions`, `daily_publications` tablolarının şema ve verileri; kimlik sayaçları, indeksler ve ilişkiler |
| [SHA256SUMS](SHA256SUMS) | SQL ve JSON dosyalarının SHA-256 sağlama toplamları |

`passages.json` içindeki `id`, canlı paylaşım bağlantısında kullanılan kimliktir. `curation.demoId` ise yerel demo seçkisinin kimliğidir; ilk seçkide bu iki değer farklı olabilir. Geri yüklemede canlı kimliklerin korunması için SQL dosyası kullanılmalıdır.

## Geri yükleme

PostgreSQL istemcisiyle, bu klasörde aşağıdaki komutları çalıştır. Komutlar yeni bir kontrol veritabanı oluşturur; mevcut uygulama veritabanını hedeflemez.

```sh
createdb tomar_restore
psql -d tomar_restore --set=ON_ERROR_STOP=1 --single-transaction --file=passages.sql
psql -d tomar_restore -c "SELECT count(*) FROM passages;"
```

Beklenen pasaj sayısı **340**. Uygulamanın diğer tabloları bu pasaj yedeğinin kapsamı dışındadır; tam uygulama kurulumu için ayrıca proje şeması gerekir.

## Doğrulama

SQL dosyası ayrı bir yerel PostgreSQL 18 veritabanına hatasız geri yüklendi. JSON, geri yüklenen bu kopyadan üretildi. Tüm 340 pasajın metni, yazarı, kitap adı ve oluşturulma zamanı canlı API ile karşılaştırıldı; güncel akış sırası, eski pasaj bağlantısı ve kimlik sayaçları doğrulandı. Seçkinin kaynak/hak notları depodaki metinlerle eşleştirilerek JSON'a eklendi. Üretim veritabanı değiştirilmedi.
