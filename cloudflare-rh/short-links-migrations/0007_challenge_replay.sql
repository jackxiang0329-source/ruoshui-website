-- Store only SHA-256 fingerprints of successfully verified one-use challenges.
CREATE TABLE short_link_challenge_replay (
 digest TEXT PRIMARY KEY NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE INDEX short_link_challenge_replay_expiry ON short_link_challenge_replay(expires_at);
