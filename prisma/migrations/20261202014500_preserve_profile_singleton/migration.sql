ALTER TABLE "profile"
ADD CONSTRAINT "chk_profile_singleton" CHECK ("id" = 1);

INSERT INTO "profile" ("id", "photo_url")
VALUES (1, NULL)
ON CONFLICT ("id") DO NOTHING;
