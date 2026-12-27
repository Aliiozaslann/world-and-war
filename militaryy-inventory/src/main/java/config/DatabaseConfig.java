package config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.jdbc.DataSourceBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import javax.sql.DataSource;
import java.net.URI;
import java.sql.Connection;
import java.sql.DriverManager;

@Configuration
public class DatabaseConfig {

    @Value("${spring.datasource.url:jdbc:postgresql://localhost:5432/military_db}")
    private String defaultUrl;

    @Value("${spring.datasource.username:postgres}")
    private String defaultUsername;

    @Value("${spring.datasource.password:1234}")
    private String defaultPassword;

    @Bean
    @Primary
    public DataSource dataSource() {
        // 1. Render Environment'ta SPRING_DATASOURCE_URL tanımlıysa doğrudan onu kullan
        String springUrl = System.getenv("SPRING_DATASOURCE_URL");
        if (springUrl != null && !springUrl.isBlank()) {
            String user = System.getenv("SPRING_DATASOURCE_USERNAME");
            String pass = System.getenv("SPRING_DATASOURCE_PASSWORD");
            return DataSourceBuilder.create()
                    .url(springUrl.trim())
                    .username(user != null && !user.isBlank() ? user.trim() : defaultUsername)
                    .password(pass != null && !pass.isBlank() ? pass.trim() : defaultPassword)
                    .build();
        }

        // 2. Render PostgreSQL eklentisinin verdiği DATABASE_URL varsa JDBC'ye çevir
        String databaseUrl = System.getenv("DATABASE_URL");
        if (databaseUrl != null && !databaseUrl.isBlank()) {
            try {
                String normalized = databaseUrl.trim().replaceFirst("^postgres://", "postgresql://");
                URI uri = new URI(normalized);
                String userInfo = uri.getUserInfo();
                String user = defaultUsername;
                String pass = defaultPassword;
                if (userInfo != null && userInfo.contains(":")) {
                    String[] parts = userInfo.split(":", 2);
                    user = parts[0];
                    pass = parts[1];
                }
                int port = uri.getPort() > 0 ? uri.getPort() : 5432;
                String jdbcUrl = "jdbc:postgresql://" + uri.getHost() + ":" + port + uri.getPath();
                if (uri.getQuery() != null && !uri.getQuery().isBlank()) {
                    jdbcUrl += "?" + uri.getQuery();
                }
                return DataSourceBuilder.create()
                        .driverClassName("org.postgresql.Driver")
                        .url(jdbcUrl)
                        .username(user)
                        .password(pass)
                        .build();
            } catch (Exception e) {
                System.err.println("DATABASE_URL ayristirilamadi: " + e.getMessage());
            }
        }

        // Komut satırı/profil ile açıkça H2 seçilmişse PostgreSQL sürücüsüyle H2 URL'sini
        // çalıştırmaya kalkma. Bu özellikle yerel smoke test ve IntelliJ profillerinde önemlidir.
        if (defaultUrl != null && defaultUrl.trim().toLowerCase().startsWith("jdbc:h2:")) {
            return DataSourceBuilder.create()
                    .driverClassName("org.h2.Driver")
                    .url(defaultUrl.trim())
                    .username(defaultUsername)
                    .password(defaultPassword)
                    .build();
        }

        // 3. Yerel PostgreSQL erişilebilir mi test et (2 saniye zaman aşımı)
        if (!"true".equalsIgnoreCase(System.getenv("RENDER"))) {
            try {
                DriverManager.setLoginTimeout(2);
                try (Connection ignored = DriverManager.getConnection(defaultUrl, defaultUsername, defaultPassword)) {
                    System.out.println("Yerel PostgreSQL baglantisi basarili.");
                    return DataSourceBuilder.create()
                            .driverClassName("org.postgresql.Driver")
                            .url(defaultUrl)
                            .username(defaultUsername)
                            .password(defaultPassword)
                            .build();
                }
            } catch (Exception e) {
                System.out.println("Yerel PostgreSQL erisilemedi (" + e.getMessage() + "). Otomatik olarak H2 veritabanina geciliyor...");
            }
        }

        // 4. Render veya yerel PostgreSQL kapalıyken: H2 (PostgreSQL modu) ile sorunsuz başlat
        return DataSourceBuilder.create()
                .driverClassName("org.h2.Driver")
                .url("jdbc:h2:mem:worldandwar;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE")
                .username("sa")
                .password("")
                .build();
    }
}