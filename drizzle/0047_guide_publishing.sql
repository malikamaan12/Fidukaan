-- One writer per day and slot. A pair becomes visible in a single guarded update.
CREATE TABLE guide_schedule (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  launch_day TEXT NOT NULL
);
--> statement-breakpoint
INSERT INTO guide_schedule (id,launch_day) VALUES (1,date('now','+3 hours'));
--> statement-breakpoint
CREATE TABLE guide_publications (
  day TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot>=0 AND slot<20),
  attempt INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  result TEXT NOT NULL DEFAULT 'pending',
  updated_at INTEGER NOT NULL,
  published_at INTEGER,
  visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0,1)),
  slug TEXT UNIQUE,
  title TEXT UNIQUE COLLATE NOCASE,
  title_ar TEXT UNIQUE,
  topic TEXT,
  preview TEXT,
  content TEXT,
  PRIMARY KEY(day,slot),
  CHECK(published_at IS NULL OR (slug IS NOT NULL AND title IS NOT NULL AND title_ar IS NOT NULL
    AND topic IS NOT NULL AND preview IS NOT NULL AND content IS NOT NULL
    AND json_valid(content) AND json_valid(preview)))
);
--> statement-breakpoint
CREATE INDEX guide_visible ON guide_publications(visible,day DESC,slot) WHERE published_at IS NOT NULL;
--> statement-breakpoint
CREATE INDEX guide_recent ON guide_publications(topic,published_at DESC);
