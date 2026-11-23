CREATE TABLE IF NOT EXISTS project_images (
  id CHAR(36) CHARACTER SET ascii NOT NULL,
  project_id INT UNSIGNED NOT NULL,
  image_data LONGBLOB NOT NULL,
  image_mime VARCHAR(100) NOT NULL,
  insertion_order BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_project_images_order (insertion_order),
  KEY idx_project_images_project (project_id, insertion_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
