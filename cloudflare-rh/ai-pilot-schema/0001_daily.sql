-- Apply only to the dedicated AI_PILOT_BUDGET database, never the existing RHMath DB.
CREATE TABLE IF NOT EXISTS ai_pilot_daily (
 day TEXT PRIMARY KEY CHECK(length(day)=10),
 calls INTEGER NOT NULL CHECK(calls>=0 AND calls<=40),
 output_tokens INTEGER NOT NULL CHECK(output_tokens>=0 AND output_tokens<=65536),
 images INTEGER NOT NULL CHECK(images>=0 AND images<=8)
);
