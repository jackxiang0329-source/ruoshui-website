-- Independent global budget for outbound reputation checks (UTC days).
CREATE TABLE short_link_reputation_budget (
 day INTEGER PRIMARY KEY,
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 1000)
);
