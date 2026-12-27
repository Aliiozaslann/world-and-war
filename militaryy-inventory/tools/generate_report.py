from pathlib import Path
from fpdf import FPDF

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "sistem-gelistirme-raporu.pdf"
FONT = r"C:\Windows\Fonts\segoeui.ttf"
FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"

class Report(FPDF):
    def footer(self):
        self.set_y(-15)
        self.set_font("Segoe", size=8)
        self.set_text_color(100, 116, 139)
        self.cell(0, 8, f"World and War - Sistem Geliştirme Raporu | Sayfa {self.page_no()}", align="C")


def add_heading(pdf, text, level=1):
    size = 16 if level == 1 else 12
    pdf.set_font("Segoe", "B", size)
    pdf.set_text_color(15, 23, 42)
    pdf.ln(3)
    pdf.multi_cell(0, 8, text, new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Segoe", size=10)
    pdf.set_text_color(30, 41, 59)


def add_paragraph(pdf, text):
    pdf.set_font("Segoe", size=10)
    pdf.set_text_color(30, 41, 59)
    pdf.multi_cell(0, 5.5, text, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)


def add_bullets(pdf, items):
    for item in items:
        pdf.set_x(14)
        pdf.multi_cell(0, 5.3, f"- {item}", new_x="LMARGIN", new_y="NEXT")


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    pdf = Report(format="A4")
    pdf.add_font("Segoe", "", FONT)
    pdf.add_font("Segoe", "B", FONT_BOLD)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    pdf.set_font("Segoe", "B", 22)
    pdf.set_text_color(180, 83, 9)
    pdf.multi_cell(0, 12, "Sistem Geliştirme Raporu", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Segoe", size=12)
    pdf.set_text_color(30, 41, 59)
    pdf.multi_cell(0, 7, "World and War - Askeri Envanter ve Taktik Simülasyon Platformu", new_x="LMARGIN", new_y="NEXT")
    pdf.multi_cell(0, 7, "Rapor tarihi: 5 Aralık 2026", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)
    add_paragraph(pdf, "Bu rapor, uygulamada gerçekleştirilen backend, güvenlik, deployment ve kullanıcı arayüzü geliştirmelerini; doğrulama sonuçlarını ve bilinen sınırlamaları özetler. Mevcut .idea/workspace.xml değişikliğine dokunulmamıştır.")

    add_heading(pdf, "1. Uygulanan geliştirmeler")
    steps = [
        ("Veri bütünlüğü", "countries.json içindeki yinelenen czechia ve slovenia kayıtları tekilleştirildi. Veri seti 88 kayda ve 88 benzersiz ID'ye indirildi. CountryService başlangıç verisini doğruluyor, eksik kayıtları tamamlıyor ve geçersiz envanter miktarlarında başlatmayı durduruyor."),
        ("Güvenlik ve CORS", "Tahmin edilebilir admin anahtarı kaldırıldı. Admin anahtarı yalnızca ADMIN_SECRET_KEY üzerinden okunuyor ve constant-time karşılaştırılıyor. CORS wildcard yerine yapılandırılabilir allowlist kullanılıyor."),
        ("DTO ve doğrulama", "Ülke ve silah istekleri için DTO sınıfları eklendi. Jakarta Bean Validation ile zorunlu alan, uzunluk, ID biçimi, personel/sıralama ve model alanları doğrulanıyor."),
        ("Servis ve hata yönetimi", "Silah işlemleri WeaponSpecService katmanına taşındı. GlobalExceptionHandler; validation, yetki, JSON, dosya boyutu, veri bütünlüğü ve beklenmeyen hataları ortak JSON formatına dönüştürüyor."),
        ("Migration", "Flyway altyapısı ve V1__create_initial_schema.sql eklendi. Üretim için ddl-auto varsayılanı validate yapıldı; H2 fallback'i uygulama konfigürasyonundan kaldırılarak veri kaybına yol açan sessiz belleki veritabanı davranışı önlendi."),
        ("Frontend API katmanı", "Ortak api-client.js eklendi. Timeout, response kontrolü, JSON hata ayrıştırması, admin header yönetimi ve CRUD çağrıları tek noktada toplandı. Ana ve admin sayfaları bu istemciyi kullanmaya başladı."),
        ("Simülasyon ve harita sınırı", "simulation-engine.js ile deterministik seed ve temel güç oranı fonksiyonları DOM'dan ayrıldı. TacticalMapEngine için açık start/cancel yüzeyi eklendi. Mevcut taktik simülasyon ve PDF akışı korunmuştur."),
        ("Test altyapısı", "Spring Boot test bağımlılığı, ülke JSON bütünlük testi, Node yerleşik test runner'ı ve determinism testleri eklendi."),
        ("Audit, log ve health", "Request ID filtresi, yapılandırılmış audit log servisi ve Actuator health/readiness/liveness ayarları eklendi. Admin ülke, silah ve model yükleme mutasyonları audit olayları üretiyor."),
        ("Deployment", "Dockerfile testleri atlamayacak şekilde güncellendi, build/runtime ayrımı korundu, non-root kullanıcı, upload klasörü, .dockerignore ve 8080/PORT uyumu eklendi."),
        ("Admin audit endpoint", "AuditService son 200 yönetici işlemini bellekte sınırlı bir kuyrukta tutuyor. Yeni AdminAuditController, GET /api/admin/audit uç noktasıyla yalnızca geçerli X-Admin-Key ile AuditEventResponse listesi döndürüyor; secret değerleri kaydedilmiyor. Admin panelindeki Denetim kayıtları bölümü bu uç noktayı read-only tablo olarak okuyor; Sistem bölümü actuator health'e yükseltildi."),
        ("Veritabanı başlatma düzeltmesi", "DatabaseConfig, komut satırından açıkça jdbc:h2: URL verildiğinde PostgreSQL sürücüsüyle H2 adresini açmaya çalışıp start-up hatası üretiyordu; artık H2 adresi doğrudan H2 sürücüsüyle kullanılıyor. Bu düzeltme smoke test sırasında tespit edilip doğrulandı."),
    ]
    for title, body in steps:
        add_heading(pdf, title, 2)
        add_paragraph(pdf, body)

    add_heading(pdf, "2. Değiştirilen ve eklenen ana dosyalar")
    add_bullets(pdf, [
        "pom.xml, Dockerfile, .dockerignore, package.json",
        "application.properties ve Flyway V1 migration dosyası",
        "DatabaseConfig, WebConfig, RequestIdFilter, WeaponCatalogSeeder",
        "CountryController, WeaponSpecController, CountryService, WeaponSpecService, AuditService",
        "Country/Weapon DTO ve response sınıfları",
        "AdminAuthService, ApiException, ApiErrorResponse, GlobalExceptionHandler",
        "style.css, tactical-map-engine.js",
        "static/js/api-client.js, simulation-engine.js, ui-components.js, data-utils.js",
        "Yeni static/js/public-app.js ve static/js/admin-app.js modülleri",
        "AdminAuditController, AuditEventResponse ve AuditService son olay kuyruğu",
        "Backend JSON bütünlük testi ve frontend filtre/metrik/favori/determinism testleri",
        "countries.json veri temizliği",
    ])

    add_heading(pdf, "3. Arayüz yenileme")
    ui_refresh_steps = [
        ("Public arayüz yenilemesi", "index.html mevcut davranışı bozmadan ilerleyici geliştirmeyle yeni public-app.js ile güçlendirildi: hero/dashboard kabuğu, canlı küresel metrikler, kart/liste görünümü, sıralama ve filtre, favoriler ve son incelenenler, karşılaştırma sepeti, mobil detay drawer'ı, simülasyon adım rehberi, globe otomatik döndürme yaşam döngüsü, Escape/klavye desteği ve loading/error/retry/empty durumları eklendi. Ülke ve silah istekleri ortak WwApi istemcisine taşındı."),
        ("Admin panel yenilemesi", "admin.html inline script'i tamamen admin-app.js modülüne taşındı. Event delegation, data-action etiketleri, responsive sidebar/dashboard, genel bakış istatistikleri, sayfalı ülke ve katalog listeleri, dirty state ve kayıp değişiklik onayı, alan bazlı fieldErrors, 401 oturum düşürme, asenkron buton kilitleri, erişilebilir modal/focus trap ve JSON yedeğine silah kataloğunun dahil edilmesi eklendi."),
        ("UI altyapısı", "Yeni ui-components.js modülü toast, modal, focus trap, Escape davranışı, loading/withLoading ve güvenli text/HTML yardımcılarını WwUI global'i olarak sundu. data-utils.js modülü ülke filtreleme, sıralama, deterministik kuvvet metrikleri ve localStorage destekli favori/son ziyaret yardımcılarını WwData olarak sundu. style.css ortak tasarım token'ları, skeleton, toast, empty/error state, focus ring ve reduced-motion kurallarıyla genişletildi."),
    ]
    for title, body in ui_refresh_steps:
        add_heading(pdf, title, 2)
        add_paragraph(pdf, body)

    add_heading(pdf, "4. Doğrulama sonuçları")
    add_bullets(pdf, [
        "Node testleri: 6 test başarılı, 0 başarısız (filtre/sıralama, metrik, favori/son ziyaret ve simülasyon determinism).",
        "Tüm yeni JavaScript dosyalarında node --check sözdizimi doğrulaması başarılı.",
        "countries.json parse edildi; 88 ülke ve 88 benzersiz ID doğrulandı.",
        "Maven test ve verify başarılı; arayüz değişikliklerinden sonra Java derlemesi, JUnit testi ve Spring Boot jar üretildi.",
        "Test profiliyle H2 startup smoke başarılı; Actuator health UP, 88 ülke kaydı döndü.",
        "GET /api/admin/audit smoke: yanlış anahtar 401, doğru anahtarla boş liste döndü.",
        "Yeni public-app.js, admin-app.js ve api-client.js uç nokta yolları derlenmiş jar üzerinde doğrulandı.",
        "Docker image doğrulaması yapılamadı: Docker Desktop Linux daemon'ı çalışmıyor.",
        "Flyway migration gerçek PostgreSQL sunucusunda ayrıca staging ortamında doğrulanmalıdır.",
        "Arayüz akışları (drawer, modal, favoriler, karşılaştırma, simülasyon, PDF) tarayıcıda manuel olarak da kontrol edilmelidir.",
    ])

    add_heading(pdf, "4. Bilinen sınırlamalar ve sonraki adımlar")
    add_bullets(pdf, [
        "Production deployment öncesinde ADMIN_SECRET_KEY, veritabanı bağlantısı ve APP_CORS_ALLOWED_ORIGINS değerleri zorunlu olarak tanımlanmalıdır.",
        "Flyway migration mevcut PostgreSQL veritabanında yedek alınarak ve staging ortamında denenmelidir.",
        "Docker daemon başlatıldıktan sonra docker build ve container health kontrolü yeniden çalıştırılmalıdır.",
        "Frontend'in büyük inline JavaScript yapısı tamamen kaldırılmadı; ağ katmanı ve simülasyonun temel deterministik çekirdeği modülerleştirildi.",
        "Mevcut browser tabanlı taktik PDF ile bu proje değişiklik raporu birbirinden ayrıdır.",
        "3D dosya içeriği temel GLB/GLTF imza kontrolünden geçer; production için object storage ve daha kapsamlı model doğrulaması ayrıca planlanmalıdır.",
    ])

    add_heading(pdf, "5. Yayına alma kontrol listesi")
    add_bullets(pdf, [
        "PostgreSQL yedeği alındı.",
        "ADMIN_SECRET_KEY ve DB secret'ları deployment ortamına tanımlandı.",
        "JPA_DDL_AUTO=validate ve Flyway migration kontrol edildi.",
        "mvn clean verify başarılı.",
        "Docker image oluşturuldu ve container içinden /actuator/health 200 döndü.",
        "Admin CRUD, upload, public GET ve simülasyon smoke testleri tamamlandı.",
        "Upload kalıcılığı ve backup/restore prosedürü doğrulandı.",
    ])

    pdf.output(str(OUTPUT))
    print(OUTPUT)


if __name__ == "__main__":
    main()
