PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS seasons(
 season_id TEXT PRIMARY KEY, label TEXT NOT NULL, source TEXT, imported_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS players(
 season_id TEXT NOT NULL, player_id INTEGER NOT NULL, player_code INTEGER,
 web_name TEXT, first_name TEXT, second_name TEXT, team_id INTEGER, position INTEGER,
 PRIMARY KEY(season_id,player_id)
);
CREATE TABLE IF NOT EXISTS gameweek_player_stats(
 season_id TEXT NOT NULL, gameweek INTEGER NOT NULL, player_id INTEGER NOT NULL,
 fixture_id INTEGER, opponent_team_id INTEGER, was_home INTEGER,
 minutes INTEGER DEFAULT 0, total_points REAL DEFAULT 0, goals_scored REAL DEFAULT 0,
 assists REAL DEFAULT 0, clean_sheets REAL DEFAULT 0, goals_conceded REAL DEFAULT 0,
 bonus REAL DEFAULT 0, bps REAL DEFAULT 0, expected_goals REAL, expected_assists REAL,
 expected_goal_involvements REAL, expected_goals_conceded REAL, value REAL,
 selected REAL, transfers_in REAL, transfers_out REAL, source_updated_at TEXT,
 PRIMARY KEY(season_id,gameweek,player_id)
);
CREATE INDEX IF NOT EXISTS idx_stats_player ON gameweek_player_stats(season_id,player_id,gameweek);
CREATE INDEX IF NOT EXISTS idx_stats_gw ON gameweek_player_stats(season_id,gameweek);
CREATE TABLE IF NOT EXISTS manager_snapshots(
 season_id TEXT NOT NULL, gameweek INTEGER NOT NULL, entry_id INTEGER NOT NULL,
 overall_rank INTEGER, total_points INTEGER, team_name TEXT,
 active_score REAL, fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(season_id,gameweek,entry_id)
);
CREATE TABLE IF NOT EXISTS manager_picks(
 season_id TEXT NOT NULL, gameweek INTEGER NOT NULL, entry_id INTEGER NOT NULL,
 player_id INTEGER NOT NULL, position INTEGER, multiplier INTEGER,
 is_captain INTEGER DEFAULT 0, is_vice_captain INTEGER DEFAULT 0,
 PRIMARY KEY(season_id,gameweek,entry_id,player_id)
);
CREATE TABLE IF NOT EXISTS model_runs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, model_version TEXT, trained_at TEXT,
 train_rows INTEGER, test_rows INTEGER, mae REAL, rmse REAL, baseline_mae REAL,
 accepted INTEGER DEFAULT 0, artifact_json TEXT
);
CREATE TABLE IF NOT EXISTS sync_log(
 id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT, entity TEXT, season_id TEXT,
 gameweek INTEGER, status TEXT, rows_written INTEGER DEFAULT 0, message TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
