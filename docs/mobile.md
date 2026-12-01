# Tomar mobil geliştirme

Android ve iOS uygulaması, web ile aynı React ekranlarını ve mevcut `https://ttomar.online/api` servisini kullanır. Ayrı bir veritabanı veya yeni sunucu gerekmez. Arayüz ve fontlar uygulama paketine dahildir; pasajları getirmek ve gönderi yayımlamak için internet gerekir.

İlk Android test APK'sı derlendi ve Android 15 (API 35) emülatörüne kurularak denendi. iOS proje dosyaları hazır; Xcode derlemesi ile gerçek Android ve iPhone testleri henüz yapılmadı. Bu kontroller tamamlanmadan mağaza yayınına hazır kabul edilmez.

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
- `.env.mobile`: Mobil derlemenin herkese açık API adresi; gizli anahtar içermez.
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
npm run mobile:sync
```

`mobile:sync` önce TypeScript kontrolünü ve mobil arayüz derlemesini yapar, sonra dosyaları ve eklentileri Android/iOS projelerine kopyalar. `npm run build` yalnızca web/sunucu derlemesidir; mobil dosyaları yenilemez.

## Android — Windows veya Mac

Android Studio, Android SDK Platform 36 ve SDK Build Tools kurulmalıdır. Gradle JDK'sı olarak **Java 21** seç: Filesystem eklentisi Java 21 araç zincirini ister; yalnızca Java 24 kurulu olması yeterli değildir. SDK konumu Android Studio tarafından `android/local.properties` içine yazılır; bu dosya Git'e eklenmez.

```sh
npm run mobile:android
```

Android Studio açılınca Gradle eşitlemesinin tamamlanmasını bekle. Telefonda geliştirici seçeneklerini ve USB hata ayıklamayı aç, USB ile bağla ve telefondaki bilgisayara güvenme isteğini onayla. Üstteki cihaz listesinden telefonu seçip Run ile çalıştır.

Java 21 için `JAVA_HOME`, SDK için `ANDROID_HOME` terminalde ayarlıysa Android proje klasöründen APK üretilebilir:

```powershell
# Windows; önce proje kökünde npm run mobile:sync çalıştır.
cd android
.\gradlew.bat assembleDebug
```

```sh
# macOS; önce proje kökünde npm run mobile:sync çalıştır.
cd android
chmod +x gradlew
./gradlew assembleDebug
```

Çıktı `android/app/build/outputs/apk/debug/app-debug.apk` dosyasıdır. Bu bir test APK'sıdır; mağaza için imzalanmış yayın paketi değildir.

## iOS — Mac

macOS ve Capacitor 8'i destekleyen Xcode 26+ gerekir. Projenin alt iOS sürümü 15'tir. Projeyi Mac'e aldıktan sonra proje kökünde:

```sh
npm ci
npm run mobile:ios
```

Xcode açıldığında Swift paketlerinin indirilmesini bekle. `App` hedefinde **Signing & Capabilities** bölümünde kendi Apple hesabına ait geliştirme takımını seç. iPhone'u bağlayıp güvenme isteğini onayla; gerekirse telefonda Geliştirici Modu'nu aç. Çalıştırma hedefinden iPhone'u seçip Run'a bas.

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

Web için `npm run build`, mevcut sunucu testleri için `npm test`, iki platformun dosyalarını hazırlamak için `npm run mobile:sync` kullanılır. Başarılı web derlemesi ve senkronizasyon, native derlemenin veya gerçek cihaz testinin yerine geçmez.
