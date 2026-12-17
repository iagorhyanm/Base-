-- Base Jovem: arquivos grandes (vídeo de fundo do Base Lyrics até 50 MB, fundo do quiz até 10 MB).
-- Chegam em pedaços de 4 MB (o MySQL da hospedagem não aceita um pacote de 50 MB de uma vez).

ALTER TABLE files ADD COLUMN size BIGINT NULL;
ALTER TABLE files ADD COLUMN chunks INT NULL;

CREATE TABLE IF NOT EXISTS file_chunks (
  file_id CHAR(15) NOT NULL,
  n INT NOT NULL,
  body MEDIUMBLOB NOT NULL,
  PRIMARY KEY (file_id, n)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
