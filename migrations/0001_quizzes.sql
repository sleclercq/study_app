-- Quizzes made by the children (worker/store.js). Never the photos, nor what
-- was read on them: only the questions, as the site plays them.

CREATE TABLE quizzes (
  slug       TEXT PRIMARY KEY,
  level      TEXT NOT NULL,
  subject    TEXT NOT NULL,
  kind       TEXT NOT NULL,
  chapter    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT                  -- set = hidden; back to NULL to restore it
);

-- One row per publication: adding a part to a quiz is one insert, so two phones
-- publishing at the same time never overwrite each other.
CREATE TABLE sections (
  id         TEXT PRIMARY KEY,     -- id of the draft: publishing it twice adds it once
  slug       TEXT NOT NULL REFERENCES quizzes (slug),
  theme      TEXT NOT NULL,
  entries    TEXT NOT NULL,        -- JSON list
  created_at TEXT NOT NULL
);
CREATE INDEX sections_slug ON sections (slug);

-- Generations per day, for the daily limit.
CREATE TABLE usage (
  day   TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);
