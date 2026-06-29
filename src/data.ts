// Mock data store (in production, use Supabase/D1)
export const INVITE_CODES = ['WORLD2026', 'FIFA2026', 'PREDICT26', 'GOALS2026'];

export const mockUsers: User[] = [
  { id: '1', name: 'Mithilesh Ghorpade', email: 'mithilesh@example.com', avatar: 'MG', points: 287, correctScores: 14, correctWinners: 31, wrongPredictions: 8, rank: 1, prevRank: 2, streak: 5, joined: '2026-01-01', badges: ['🏆', '🔥', '⚡', '🎯', '👑'], accuracy: 84 },
  { id: '2', name: 'Rahul Sharma', email: 'rahul@example.com', avatar: 'RS', points: 265, correctScores: 12, correctWinners: 29, wrongPredictions: 10, rank: 2, prevRank: 1, streak: 3, joined: '2026-01-01', badges: ['🥈', '🔥', '⚡'], accuracy: 78 },
  { id: '3', name: 'Priya Patel', email: 'priya@example.com', avatar: 'PP', points: 248, correctScores: 11, correctWinners: 26, wrongPredictions: 12, rank: 3, prevRank: 3, streak: 7, joined: '2026-01-01', badges: ['🥉', '🔥', '🎯'], accuracy: 75 },
  { id: '4', name: 'Arjun Mehta', email: 'arjun@example.com', avatar: 'AM', points: 231, correctScores: 10, correctWinners: 24, wrongPredictions: 15, rank: 4, prevRank: 6, streak: 2, joined: '2026-01-02', badges: ['⚡', '🎯'], accuracy: 69 },
  { id: '5', name: 'Sneha Kumar', email: 'sneha@example.com', avatar: 'SK', points: 219, correctScores: 9, correctWinners: 22, wrongPredictions: 18, rank: 5, prevRank: 4, streak: 0, joined: '2026-01-02', badges: ['🎯'], accuracy: 63 },
  { id: '6', name: 'Vikram Singh', email: 'vikram@example.com', avatar: 'VS', points: 204, correctScores: 8, correctWinners: 21, wrongPredictions: 20, rank: 6, prevRank: 5, streak: 1, joined: '2026-01-03', badges: ['⚡'], accuracy: 59 },
  { id: '7', name: 'Anika Joshi', email: 'anika@example.com', avatar: 'AJ', points: 189, correctScores: 7, correctWinners: 19, wrongPredictions: 22, rank: 7, prevRank: 7, streak: 4, joined: '2026-01-03', badges: ['🔥'], accuracy: 56 },
  { id: '8', name: 'Dev Kapoor', email: 'dev@example.com', avatar: 'DK', points: 174, correctScores: 6, correctWinners: 17, wrongPredictions: 25, rank: 8, prevRank: 9, streak: 0, joined: '2026-01-04', badges: [], accuracy: 50 },
];

export const mockMatches: Match[] = [
  // Today's matches
  { id: 'm1', homeTeam: 'Brazil', awayTeam: 'Germany', homeFlag: '🇧🇷', awayFlag: '🇩🇪', kickoff: getTodayTime(20, 30), stage: 'Group Stage', group: 'A', status: 'upcoming', venue: 'MetLife Stadium', homeScore: null, awayScore: null },
  { id: 'm2', homeTeam: 'France', awayTeam: 'Argentina', homeFlag: '🇫🇷', awayFlag: '🇦🇷', kickoff: getTodayTime(23, 0), stage: 'Group Stage', group: 'B', status: 'upcoming', venue: 'SoFi Stadium', homeScore: null, awayScore: null },
  // Live match
  { id: 'm3', homeTeam: 'Spain', awayTeam: 'Portugal', homeFlag: '🇪🇸', awayFlag: '🇵🇹', kickoff: getTodayTime(17, 30), stage: 'Group Stage', group: 'C', status: 'live', venue: 'AT&T Stadium', homeScore: 2, awayScore: 1, minute: 67, scorers: ['Yamal 23\'', 'Morata 51\'', 'B.Fernandes 38\''] },
  // Completed
  { id: 'm4', homeTeam: 'England', awayTeam: 'Italy', homeFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', awayFlag: '🇮🇹', kickoff: getTodayTime(14, 0), stage: 'Group Stage', group: 'D', status: 'completed', venue: 'Rose Bowl', homeScore: 3, awayScore: 1, scorers: ['Kane 12\'', 'Bellingham 34\'', 'Kane 78\'', 'Chiesa 55\''] },
  { id: 'm5', homeTeam: 'Netherlands', awayTeam: 'Mexico', homeFlag: '🇳🇱', awayFlag: '🇲🇽', kickoff: getTodayTime(11, 30), stage: 'Group Stage', group: 'E', status: 'completed', venue: 'Estadio Azteca', homeScore: 1, awayScore: 1, scorers: ['Gakpo 44\'', 'Lozano 71\''] },
  // More upcoming
  { id: 'm6', homeTeam: 'Morocco', awayTeam: 'Japan', homeFlag: '🇲🇦', awayFlag: '🇯🇵', kickoff: getTomorrowTime(18, 0), stage: 'Group Stage', group: 'F', status: 'upcoming', venue: 'Levi\'s Stadium', homeScore: null, awayScore: null },
  { id: 'm7', homeTeam: 'USA', awayTeam: 'Canada', homeFlag: '🇺🇸', awayFlag: '🇨🇦', kickoff: getTomorrowTime(21, 0), stage: 'Group Stage', group: 'G', status: 'upcoming', venue: 'Arrowhead Stadium', homeScore: null, awayScore: null },
  { id: 'm8', homeTeam: 'Croatia', awayTeam: 'Belgium', homeFlag: '🇭🇷', awayFlag: '🇧🇪', kickoff: getTomorrowTime(23, 30), stage: 'Group Stage', group: 'H', status: 'upcoming', venue: 'Hard Rock Stadium', homeScore: null, awayScore: null },
];

export const mockPredictions: Record<string, Prediction[]> = {
  '1': [
    { matchId: 'm1', userId: '1', homeScore: 2, awayScore: 1, winner: 'Brazil', firstScorer: 'Vinicius Jr', status: 'pending' },
    { matchId: 'm3', userId: '1', homeScore: 1, awayScore: 1, winner: 'draw', status: 'locked', points: 3 },
    { matchId: 'm4', userId: '1', homeScore: 3, awayScore: 1, winner: 'England', status: 'exact', points: 10 },
    { matchId: 'm5', userId: '1', homeScore: 2, awayScore: 0, winner: 'Netherlands', status: 'wrong', points: -2 },
  ]
};

export const trophies = [
  { id: 't1', name: 'Group Stage Champion', icon: '🏆', desc: 'Top scorer in Group Stage', earned: true },
  { id: 't2', name: 'Perfect Predictor', icon: '🎯', desc: '5 exact scores in a row', earned: true },
  { id: 't3', name: 'Hot Streak', icon: '🔥', desc: '10 correct predictions streak', earned: false },
  { id: 't4', name: 'King of Day', icon: '👑', desc: 'Top scorer for the day', earned: true },
  { id: 't5', name: 'Quarter Finals Legend', icon: '⚡', desc: 'Top 3 in Quarter Finals', earned: false },
];

export interface User {
  id: string; name: string; email: string; avatar: string;
  points: number; correctScores: number; correctWinners: number;
  wrongPredictions: number; rank: number; prevRank: number;
  streak: number; joined: string; badges: string[]; accuracy: number;
}

export interface Match {
  id: string; homeTeam: string; awayTeam: string;
  homeFlag: string; awayFlag: string; kickoff: string;
  stage: string; group?: string; status: 'upcoming' | 'live' | 'completed';
  venue: string; homeScore: number | null; awayScore: number | null;
  minute?: number; scorers?: string[];
}

export interface Prediction {
  matchId: string; userId: string; homeScore: number; awayScore: number;
  winner: string; firstScorer?: string; penaltyWinner?: string;
  status: 'pending' | 'locked' | 'exact' | 'correct' | 'wrong';
  points?: number;
}

function getTodayTime(h: number, m: number): string {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function getTomorrowTime(h: number, m: number): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
