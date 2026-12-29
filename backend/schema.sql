-- Players: login is the name in small letters, mark the fingerprint of the key that a browser works out from the password, lock the key to the player's saves, locked with a second key from the password. The password itself never arrives here
CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, mark TEXT NOT NULL, lock TEXT NOT NULL, made INTEGER NOT NULL) WITHOUT ROWID;
-- Devices that are signed in: the fingerprint of the token each one keeps
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sessions_of ON sessions (id);
-- Counts tries to sign in, so that nobody can guess passwords. Cleared after a day
CREATE TABLE IF NOT EXISTS tries (who TEXT PRIMARY KEY, n INTEGER NOT NULL, since INTEGER NOT NULL) WITHOUT ROWID;
-- Saved games: one row for each player and game. note and data arrive locked, and cannot be read here
CREATE TABLE IF NOT EXISTS saves (id TEXT NOT NULL, slot TEXT NOT NULL, rev INTEGER NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, PRIMARY KEY (id, slot)) WITHOUT ROWID;
-- The security log: how often something happened on a day, such as a failed sign-in, without names or addresses. Cleared after 90 days
CREATE TABLE IF NOT EXISTS log (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what)) WITHOUT ROWID;
