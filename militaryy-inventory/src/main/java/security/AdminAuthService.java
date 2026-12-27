package security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Service
public class AdminAuthService {

    private final String secret;

    public AdminAuthService(@Value("${app.admin.secret:}") String secret) {
        this.secret = secret == null ? "" : secret.trim();
    }

    public boolean isAuthorized(String suppliedKey) {
        if (secret.isBlank() || suppliedKey == null || suppliedKey.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                secret.getBytes(StandardCharsets.UTF_8),
                suppliedKey.trim().getBytes(StandardCharsets.UTF_8));
    }
}
