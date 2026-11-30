-- Base Jovem: estrutura inicial do banco (MySQL / MariaDB da Hostinger).
-- O servidor roda este arquivo ao iniciar. Pode rodar de novo sem problema.

CREATE TABLE IF NOT EXISTS devices (
  id CHAR(36) NOT NULL PRIMARY KEY,
  key_hash CHAR(64) NOT NULL,
  nickname VARCHAR(40) NOT NULL,
  pg VARCHAR(40) NOT NULL DEFAULT '',
  profile LONGTEXT NOT NULL,
  created BIGINT NOT NULL,
  last_seen BIGINT NOT NULL,
  INDEX idx_devices_seen (last_seen),
  INDEX idx_devices_pg (pg)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Todos os conteúdos do app (posts, améns, momentos ao vivo, envelopes, quizzes, jogos...).
CREATE TABLE IF NOT EXISTS docs (
  id CHAR(15) NOT NULL PRIMARY KEY,
  col VARCHAR(32) NOT NULL,
  device VARCHAR(36) NOT NULL,
  ref VARCHAR(80) NOT NULL DEFAULT '',
  uniq VARCHAR(190) NULL,
  data LONGTEXT NOT NULL,
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL,
  UNIQUE KEY uq_docs_uniq (uniq),
  INDEX idx_docs_col_ref (col, ref),
  INDEX idx_docs_col_created (col, created),
  INDEX idx_docs_col_device (col, device)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Avisos de mudança para o tempo real (cada aparelho pergunta "o que mudou depois de N?").
CREATE TABLE IF NOT EXISTS changes (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  topic VARCHAR(32) NOT NULL,
  created BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fotos enviadas (posts, avatar, capa, imagens do quiz).
CREATE TABLE IF NOT EXISTS files (
  id CHAR(15) NOT NULL PRIMARY KEY,
  device VARCHAR(36) NOT NULL,
  mime VARCHAR(60) NOT NULL,
  body MEDIUMBLOB NOT NULL,
  created BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
