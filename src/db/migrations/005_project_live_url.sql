ALTER TABLE projects
  ADD COLUMN live_url VARCHAR(2048) NULL AFTER github_url;
