-- Base Jovem: contas com e-mail e senha, e sessões por aparelho.
-- Os ALTER que já foram aplicados dão erro de "coluna/índice já existe" e são ignorados pelo servidor.

ALTER TABLE devices ADD COLUMN email VARCHAR(190) NULL;
ALTER TABLE devices ADD COLUMN pass_hash VARCHAR(255) NULL;
ALTER TABLE devices ADD UNIQUE KEY uq_devices_email (email);

CREATE TABLE IF NOT EXISTS sessions (
  hash CHAR(64) NOT NULL PRIMARY KEY,
  account CHAR(36) NOT NULL,
  created BIGINT NOT NULL,
  INDEX idx_sessions_account (account)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
