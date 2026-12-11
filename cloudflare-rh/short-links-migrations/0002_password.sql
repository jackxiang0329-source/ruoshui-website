-- 独立短链接 D1；按顺序在 0001 后应用一次。
ALTER TABLE short_links ADD COLUMN password_salt TEXT;
ALTER TABLE short_links ADD COLUMN password_hash TEXT;
