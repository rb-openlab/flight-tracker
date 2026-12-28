-- Saved games: one row for each player and game. id is the fingerprint of the player's private code
CREATE TABLE IF NOT EXISTS saves (id TEXT NOT NULL, slot TEXT NOT NULL, rev INTEGER NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, PRIMARY KEY (id, slot)) WITHOUT ROWID;
