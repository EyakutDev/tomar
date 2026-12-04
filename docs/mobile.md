# Tomar mobil geliştirme

Android ve iOS uygulaması, web ile aynı React ekranlarını ve mevcut `https://ttomar.online/api` servisini kullanır. Ayrı bir veritabanı veya yeni sunucu gerekmez. Arayüz ve fontlar uygulama paketine dahildir; pasajları getirmek ve gönderi yayımlamak için internet gerekir.

Android 1.0.1 test APK'sı emülatörde ve kullanıcı tarafından telefonda denendi. 1.1.0 sürümüne RevenueCat Test Store entegrasyonu eklendi. iOS proje dosyaları ve satın alma yeteneği hazır; Xcode derlemesi ile iPhone'daki satın alma testi henüz yapılmadı. Bu kontroller tamamlanmadan mağaza yayınına hazır kabul edilmez.

## Android deneme ekranları

| Ana akış | Pasaj ekle | Kaydedilenler |
| :---: | :---: | :---: |
| ![Android uygulamasında pasaj akışı](mobile-screenshots/01-ana-akis.png) | ![Android uygulamasında pasaj ekleme](mobile-screenshots/02-pasaj-ekle.png) | ![Android uygulamasında kaydedilenler](mobile-screenshots/03-kaydedilenler.png) |

[Android'in kendi paylaşım menüsünü göster](mobile-screenshots/05-android-paylasim-menusu.png).

1 Aralık 2026 doğrulaması: canlı API'den 20 pasaj yükleme ve 40 pasaja sayfalama, cihazda kayıt/tema saklama, ekle ve kaydedilenlerden geri dönüş, kaynak penceresini geri tuşuyla kapatma, paylaşım görseli üretme, Android paylaşım menüsü ve herkese açık pasaj bağlantısını panoya kopyalama çalıştı. WebView önbellek anahtarları temizlenip uygulama yeniden açıldığında kayıt, tema ve son pasaj native depodan geri yüklendi. Bu kontroller sırasında canlı akışa gönderi veya bildirim eklenmedi.

## Kod ve derleme ayrımı

- `src/`: Web ve mobilin ortak arayüzü.
- `src/mobile.ts`: Cihazda kalıcı tercihler, paylaşım görseli, pano ve sistem çubuğu teması. Android geri tuşu ekran durumuna göre `src/App.tsx` içinde ele alınır.
- `android/`: Android Studio projesi. Uygulama kimliği `online.ttomar.app`.
- `ios/App/`: Xcode projesi; Swift Package Manager kullanır. Bundle kimliği `online.ttomar.app`.
- `capacitor.config.json`: Uygulama adı, kimliği, mobil çıktı dizini ve eklenti ayarları. Uzak siteyi açan bir `server.url` kullanılmaz.
- `.env.mobile`: Mağaza derlemesinin API adresi ve abonelik erişim kimliği; gizli anahtar içermez.
- `.env.mobile-test`: Yalnız test derlemesinde kullanılan herkese açık RevenueCat Test Store SDK anahtarı. Bu anahtar bir sunucu sırrı değildir; gerçek ödeme oluşturmaz. Gizli RevenueCat REST API anahtarlarını hiçbir `VITE_` değişkenine koyma.
- `src/subscriptions.ts`: Tek seferlik SDK kurulumu, anonim müşteri, satın alma, geri yükleme ve üyelik yenileme.
- `src/subscription-model.ts`: Erişim, paket, deneme uygunluğu ve mağaza yönlendirme kuralları.
- `src/Membership.tsx`: Mobil paket ekranı ve sağ üstteki Üyeliğim düğmesi. Kitap/yazar altlığının konumu değiştirilmez.
- `dist/`: Web derlemesi.
- `dist-mobile/`: Uygulamaya paketlenecek mobil arayüz. Git'e eklenmez.

Mobil çalışma `feat/mobil-uygulama` dalında tutulur. Ana web klasöründen bağımsız bir Git çalışma klasöründe geliştirilir. Bu dalı derlemek, `main` dalını veya canlı siteyi güncellemez.

Mevcut web geliştirme ve yayın komutları aynıdır. Mobilde ağ istekleri Capacitor'ın yerel HTTP API'sini kullanır; sunucuya geniş bir CORS izni açılmaz. Tarayıcı aynı kökendeki `/api` adresine istek yapmaya devam eder.

Kaydedilen pasaj kimlikleri, tema ve son okunan pasaj mobilde Preferences ile cihazda saklanır. Webdeki mevcut tarayıcı kayıtları aynı anahtarlarla korunur. Web ve uygulama arasında hesap üzerinden eşitleme yoktur. Uygulamayı kaldırmak cihazdaki kayıtları silebilir.

## Ortak hazırlık

Node.js 22.12+ ve npm gerekir. Capacitor 8, mevcut Node 22 ortamıyla uyumlu olması için kullanılır. Arkadaşının Mac'ine veya başka bir bilgisayara ilk kez indirirken doğrudan mobil dalı al:

```sh
git clone --branch feat/mobil-uygulama --single-branch https://github.com/EyakutDev/tomar.git tomar-mobile
cd tomar-mobile
```

Bu aşamada mobil dosyalar `main` dalında bulunmaz. Mobil dalın proje kökünde bağımlılıkları ve uygulama dosyalarını hazırla:

```sh
npm ci
npm run mobile:sync:test
```

`mobile:sync:test` önce TypeScript kontrolünü ve test arayüzü derlemesini yapar, sonra dosyaları ve eklentileri Android/iOS projelerine kopyalar. Test Store yalnız native Debug derlemesinde çalışır; TestFlight veya Play test kanallarına yüklenmez. `npm run build` yalnızca web/sunucu derlemesidir; mobil dosyaları yenilemez.

## RevenueCat test kurulumu

RevenueCat projesinde erişim hakkı (Entitlement) kimliği **`ttomar_pro`** olmalı. Aylık ve yıllık Test Store ürünlerini bu hakka bağla. İki ürünü bir Offering içine, sırasıyla Monthly (`$rc_monthly`) ve Annual (`$rc_annual`) paketleri olarak ekle; Offering'i **Current/default** yap. Paketlerde bir aylık (`P1M`) ve bir yıllık (`P1Y`) otomatik yenileme dönemi gerekir.

Fiyatlar ve para birimi panelden gelir. Uygulamada TL tutarı veya üç günlük deneme sabitlenmez. iOS'ta ücretsiz deneme yalnız SDK uygunluğu doğrularsa; Android'de uygun varsayılan pakette ücretsiz aşama varsa gösterilir. Test ürünlerinde deneme tanımlı değilse düğme “Devam et” yazar. Taksitli, ön ödemeli veya ücretli giriş indirimi olan paketler bu ilk akışta sunulmaz.

```sh
npm run test:subscriptions
npm run mobile:sync:test
```

Test satın alma penceresinde başarılı, başarısız veya iptal sonucunu seçebilirsin. Başarıdan sonra `ttomar_pro` aktifse okuma açılır. Yanlış veya bağlı olmayan hak, başka bir satın alma ya da bekleyen ödeme erişimi açmaz. Yenileme kapalı veya ödeme sorunu var ama RevenueCat hakkı hâlâ aktifse kalan okuma erişimi korunur. Uygulama mağazadan dönünce, ön plana gelince ve dönem bitişinde üyelik yeniden sorgulanır. Üyelik bilgisi yerel bir “satın alındı” bayrağıyla taklit edilmez.

5 Aralık 2026 Android emülatörü doğrulaması: gerçek RevenueCat Test Store bağlantısında aylık `$9.99`, yıllık `$79.99` paketleri alındı. `lifetime` ürünü aylık/yıllık akışına dahil edilmedi. Satın almadan vazgeçme ve başarısız ödeme erişimi açmadı; başarılı `monthly` test alımı `ttomar_pro` hakkını etkinleştirip canlı pasajları açtı. Geri yükleme ve uygulamayı yeniden başlatma erişimi korudu. Yönet düğmesi ayrı Google Play uygulamasını açtı; dönüşte okuma sürdü. Bu test paketlerinde ücretsiz aşama yoktu; üç günlük deneme varmış gibi gösterilmedi. Abonelik kuralları için 11, mevcut sunucu için 9 test geçti; ayrılmış PostgreSQL entegrasyon testi veritabanı verilmediği için çalıştırılmadı.

| Test paket ekranı | Aktif üyelik |
| :---: | :---: |
| ![Aylık ve yıllık test paketleri](mobile-screenshots/06-abonelik.png) | ![Aktif üyelik ve mağaza yönlendirmesi](mobile-screenshots/07-uyeligim.png) |

Sağ üst **Üyeliğim → Aboneliği yönet**, App Store veya Google Play'in resmi abonelik sayfasını açar. Uygulamanın içinde iptal süreci yoktur. Test Store gerçek mağaza aboneliği oluşturmadığı için test alımları bu sayfalarda görünmez. Test müşterisini RevenueCat panelinde izleyebilir; tekrar satın alma için o test müşterisini silebilirsin. Anonim test müşterisini silme, gerçek mağaza aboneliğini iptal etmez.

Üyelik süresi dolduğunda veya üyelik sorgusu hata verdiğinde de paket ekranından mağaza yönetimine ulaşılabilir. Bu yönlendirme SDK'nın başarıyla başlatılmasına bağlı değildir.

Test ekranlarındaki Koşullar/Gizlilik metinleri test kullanımını açıklar; mağaza yayını için tamamlanmış hukuki belgeler yerine geçmez. Canlı webin API'si herkese açık kalır: bu sürüm mobil istemci tarafında erişim kontrolünü doğrular, sunucu tarafında ücretli içeriği yetkilendiren bir hesap/webhook sistemi eklemez.

### Gerçek mağaza derlemesi

Gerçek ürünleri App Store Connect ve Google Play Console'da oluşturup RevenueCat'te aynı erişim hakkı ve Offering'e bağla. Ardından Git'e eklenmeyen `.env.mobile.local` içinde şu **herkese açık SDK** anahtarlarını ve kendi yayımlanmış belge adreslerini tanımla:

```dotenv
VITE_REVENUECAT_IOS_API_KEY=appl_YOUR_PUBLIC_SDK_KEY
VITE_REVENUECAT_ANDROID_API_KEY=goog_YOUR_PUBLIC_SDK_KEY
VITE_TERMS_URL=https://YOUR_DOMAIN/terms
VITE_PRIVACY_URL=https://YOUR_DOMAIN/privacy
```

`npm run mobile:sync` bu mağaza ayarlarını kullanır; anahtar veya belge adresi yoksa derleme durur. Test anahtarıyla mağaza derlemesine izin verilmez. Gerçek mağaza testleri için platformun sandbox hesabı gerekir. Debug APK başarısı iOS, TestFlight veya Play Billing doğrulaması anlamına gelmez.

## Android — Windows veya Mac

Android Studio, Android SDK Platform 36 ve SDK Build Tools kurulmalıdır. Gradle JDK'sı olarak **Java 21** seç: Filesystem eklentisi Java 21 araç zincirini ister; yalnızca Java 24 kurulu olması yeterli değildir. SDK konumu Android Studio tarafından `android/local.properties` içine yazılır; bu dosya Git'e eklenmez.

```sh
npm run mobile:sync:test
npx cap open android
```

Android Studio açılınca Gradle eşitlemesinin tamamlanmasını bekle. Telefonda geliştirici seçeneklerini ve USB hata ayıklamayı aç, USB ile bağla ve telefondaki bilgisayara güvenme isteğini onayla. Üstteki cihaz listesinden telefonu seçip Run ile çalıştır.

Java 21 için `JAVA_HOME`, SDK için `ANDROID_HOME` terminalde ayarlıysa Android proje klasöründen APK üretilebilir:

```powershell
# Windows; önce proje kökünde npm run mobile:sync:test çalıştır.
cd android
.\gradlew.bat assembleDebug
```

```sh
# macOS; önce proje kökünde npm run mobile:sync:test çalıştır.
cd android
chmod +x gradlew
./gradlew assembleDebug
```

Çıktı `android/app/build/outputs/apk/debug/app-debug.apk` dosyasıdır. Bu bir test APK'sıdır; mağaza için imzalanmış yayın paketi değildir.

## iOS — Mac

macOS ve Capacitor 8'i destekleyen Xcode 26+ gerekir. Projenin alt iOS sürümü 15'tir. Projeyi Mac'e aldıktan sonra proje kökünde:

```sh
npm ci
npm run mobile:sync:test
npx cap open ios
```

Xcode açıldığında Swift paketlerinin indirilmesini bekle. `App` hedefinde **Signing & Capabilities** bölümünde kendi Apple hesabına ait geliştirme takımını seç; In-App Purchase yeteneği projeye eklenmiştir. iPhone'u bağlayıp güvenme isteğini onayla; gerekirse telefonda Geliştirici Modu'nu aç. Test Store için **Debug** yapılandırmasını kullan. Çalıştırma hedefinden iPhone'u seçip Run'a bas.

Arkadaşının Mac'inde cihaz testi için kendi geliştirme hesabını kullan. Kimlik bilgileri ve imzalama dosyaları repoya eklenmez. App Store veya TestFlight dağıtımı bu ilk kurulumun kapsamı dışındadır.

Preferences ve Filesystem eklentileri için gereken `PrivacyInfo.xcprivacy` dosyası Xcode hedefinin kaynaklarına eklenmiştir. Mağaza gizlilik beyanları yayın öncesi ayrıca kontrol edilmelidir.

## İkon ve açılış görselleri

`assets/logo.png`, mevcut Tomar ikonunun kopyasıdır. Android ve iOS ikonları ve açık/koyu açılış görselleri buradan üretilir:

```sh
npm run mobile:assets
```

Bu komut yalnızca Android ve iOS görsellerini üretir; web manifestini değiştirmez.

## Cihazda doğrulama

1. Akış açılır, pasajlar sayfalanır ve tüm içerik bitince karışık tekrar akışı devam eder.
2. Uzun pasajın içindeki kaydırma ile sonraki pasaja geçiş birlikte düzgün çalışır. Çentik, yatay kullanım ve alt hareket alanında yazı/buton kesilmez.
3. Bir pasaj kaydedilir; uygulama kapatılıp açılınca kayıt ve tema tercihi korunur.
4. Ekle ekranında klavye açıldığında yazılan alan görünür kalır. Android geri tuşu önce açık önizleme/pencereyi kapatır, sonra akışa döner; akışta uygulamayı arka plana alır.
5. Paylaşım görseli telefonun paylaşım menüsüne gider. Kopyalanan bağlantı `https://ttomar.online/?p=...` olur; cihazın yerel adresini içermez.
6. İnternet kesilince yükleme hatası ve tekrar deneme çalışır. Pasajların çevrimdışı okunması henüz eklenmemiştir.

Mobil derleme canlı API'ye bağlanır: gönderi ekleme ve bildirim gönderme işlemleri gerçek veriye yazar. Gerçek içerik yayımlamak istemiyorsan bu işlemleri ayrı test sunucusunda doğrula; geçici deneme metinlerini canlı akışa gönderme.

Web için `npm run build`, mevcut sunucu testleri için `npm test`, abonelik kuralları için `npm run test:subscriptions`, iki platformun test dosyalarını hazırlamak için `npm run mobile:sync:test` kullanılır. Başarılı web derlemesi ve senkronizasyon, native derlemenin veya gerçek cihaz testinin yerine geçmez.
