CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  avatar TEXT NOT NULL,
  password TEXT NOT NULL,
  points INTEGER DEFAULT 0,
  correct_scores INTEGER DEFAULT 0,
  correct_winners INTEGER DEFAULT 0,
  wrong_predictions INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0,
  prev_points INTEGER DEFAULT 0,
  badges TEXT DEFAULT '[]',
  joined TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invite_codes (
  code TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  used_count INTEGER DEFAULT 0,
  used_by TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS predictions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  match_id TEXT NOT NULL,
  home_score INTEGER NOT NULL,
  away_score INTEGER NOT NULL,
  winner TEXT NOT NULL,
  first_scorer TEXT,
  potm TEXT,
  penalty_winner TEXT,
  submitted_at TEXT NOT NULL,
  points_earned INTEGER DEFAULT 0,
  status TEXT DEFAULT 'pending',
  UNIQUE(user_id, match_id)
);

CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions(user_id);
CREATE INDEX IF NOT EXISTS idx_predictions_match ON predictions(match_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
