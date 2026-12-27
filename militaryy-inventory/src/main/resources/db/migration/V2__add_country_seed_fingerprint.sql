-- Kaydın hangi başlangıç verisinden geldiğini tutar; yönetici düzenlemesi ile eski başlangıç verisini ayırır
ALTER TABLE countries ADD COLUMN IF NOT EXISTS seed_fingerprint VARCHAR(64);
