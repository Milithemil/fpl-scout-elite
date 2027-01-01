PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS seasons(
 season_id TEXT PRIMARY KEY, label TEXT NOT NULL, source TEXT, imported_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS teams(
 season_id TEXT NOT NULL, team_id INTEGER NOT NULL, name TEXT, short_name TEXT,
 PRIMARY KEY(season_id,team_id)
);
CREATE TABLE IF NOT EXISTS players(
 season_id TEXT NOT NULL, player_id INTEGER NOT NULL, web_name TEXT, team_id INTEGER,
 position INTEGER, now_cost INTEGER, total_points INTEGER, minutes INTEGER, form REAL,
 points_per_game REAL, selected_by_percent REAL, expected_goals REAL, expected_assists REAL,
 creativity REAL, threat REAL, influence REAL, status TEXT, updated_at TEXT,
 PRIMARY KEY(season_id,player_id)
);
CREATE TABLE IF NOT EXISTS fixtures(
 season_id TEXT NOT NULL, fixture_id INTEGER NOT NULL, gameweek INTEGER,
 team_h INTEGER, team_a INTEGER, team_h_difficulty INTEGER, team_a_difficulty INTEGER,
 kickoff_time TEXT, finished INTEGER, PRIMARY KEY(season_id,fixture_id)
);
CREATE TABLE IF NOT EXISTS gameweek_player_stats(
 season_id TEXT NOT NULL, gameweek INTEGER NOT NULL, player_id INTEGER NOT NULL,
 minutes INTEGER DEFAULT 0, total_points REAL DEFAULT 0, goals_scored REAL DEFAULT 0,
 assists REAL DEFAULT 0, clean_sheets REAL DEFAULT 0, goals_conceded REAL DEFAULT 0,
 bonus REAL DEFAULT 0, bps REAL DEFAULT 0, saves REAL DEFAULT 0,
 expected_goals REAL, expected_assists REAL, expected_goal_involvements REAL,
 expected_goals_conceded REAL,
 PRIMARY KEY(season_id,gameweek,player_id)
);
CREATE INDEX IF NOT EXISTS idx_player_gw ON gameweek_player_stats(season_id,player_id,gameweek);
CREATE INDEX IF NOT EXISTS idx_gw_player ON gameweek_player_stats(season_id,gameweek,player_id);
CREATE TABLE IF NOT EXISTS manager_snapshots(
 season_id TEXT NOT NULL, gameweek INTEGER NOT NULL, entry_id INTEGER NOT NULL,
 overall_rank INTEGER, total_points INTEGER, team_name TEXT, fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
 accepted INTEGER DEFAULT 0, report_json TEXT
);
CREATE TABLE IF NOT EXISTS sync_runs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT, season_id TEXT,
 gameweek INTEGER, status TEXT, rows_written INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
