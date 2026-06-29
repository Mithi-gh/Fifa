// ============================================================
// api.ts — Live worldcup26.ir data layer
// No mock data. Everything fetched from the real API.
// ============================================================

export const WC_API_BASE = 'https://worldcup26.ir'
export const WC_API_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhNDI3ZjAwZmU1YWQxNjA0ODBiZDc1MiIsImlhdCI6MTc4Mjc0Mjc4NSwiZXhwIjoxNzkwMDAwMzg1fQ.g4cSMyY-eLRCivQC_-p7xyz_F_X39ZtYtmx_ryRiEhQ'

// ─── Type Definitions ────────────────────────────────────────

export interface WCTeam {
  id: string
  name_en: string
  fifa_code: string
  iso2: string
  flag: string
  groups: string
}

export interface WCStadium {
  id: string
  name_en: string
  fifa_name: string
  city_en: string
  country_en: string
  capacity: number
}

export interface WCGame {
  id: string
  home_team_id: string
  away_team_id: string
  home_score: string
  away_score: string
  home_scorers: string
  away_scorers: string
  group: string
  matchday: string
  local_date: string
  stadium_id: string
  finished: string
  time_elapsed: string
  type: string
  home_team_label?: string
  away_team_label?: string
  home_team_name_en?: string
  away_team_name_en?: string
}

export interface WCGroup {
  group: string
  teams: Array<{ team_id: string; pts: string; gf: string; ga: string }>
}

// ─── Normalised Match (what our app uses) ────────────────────

export interface NMatch {
  id: string
  homeTeam: string
  awayTeam: string
  homeFlag: string
  awayFlag: string
  homeFlagCode: string
  awayFlagCode: string
  homeTeamId: string
  awayTeamId: string
  kickoff: string           // ISO string
  stage: string
  group: string
  status: 'upcoming' | 'live' | 'completed'
  venue: string
  city: string
  homeScore: number | null
  awayScore: number | null
  homeScorers: string[]
  awayScorers: string[]
  minute?: number
}

// ─── In-memory cache (survives within the same Worker instance) ──

const cache: Record<string, { data: unknown; ts: number }> = {}
const CACHE_TTL_MS = 60 * 1000  // 1 minute cache

async function apiFetch<T>(path: string): Promise<T> {
  const now = Date.now()
  if (cache[path] && now - cache[path].ts < CACHE_TTL_MS) {
    return cache[path].data as T
  }
  const res = await fetch(`${WC_API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${WC_API_TOKEN}` }
  })
  if (!res.ok) throw new Error(`API error ${res.status} on ${path}`)
  const data = await res.json() as T
  cache[path] = { data, ts: now }
  return data
}

// ─── Team / Stadium lookups ──────────────────────────────────

let _teams: WCTeam[] | null = null
let _stadiums: WCStadium[] | null = null

export async function getTeams(): Promise<WCTeam[]> {
  if (_teams) return _teams
  const d = await apiFetch<{ teams: WCTeam[] }>('/get/teams')
  _teams = d.teams
  return _teams
}

export async function getStadiums(): Promise<WCStadium[]> {
  if (_stadiums) return _stadiums
  const d = await apiFetch<{ stadiums: WCStadium[] }>('/get/stadiums')
  _stadiums = d.stadiums
  return _stadiums
}

// ─── Flag emoji from ISO2 ────────────────────────────────────

const EXTRA_FLAGS: Record<string, string> = {
  EN: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  WAL: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  KOS: '🇽🇰',
}

function flagEmoji(iso2: string | undefined): string {
  if (!iso2) return '🏳️'
  if (EXTRA_FLAGS[iso2.toUpperCase()]) return EXTRA_FLAGS[iso2.toUpperCase()]
  const code = iso2.toUpperCase()
  return String.fromCodePoint(...[...code].map(c => 0x1F1A5 + c.charCodeAt(0)))
}

// ─── Parse scorers string ────────────────────────────────────

function parseScorers(raw: string): string[] {
  if (!raw || raw === 'null') return []
  // Format: {"Name 45'", "Name2 67'"}  or  "Name 45'"
  const clean = raw.replace(/[{}"]/g, '')
  return clean.split(',').map(s => s.trim()).filter(Boolean)
}

// ─── Parse local_date → ISO string ──────────────────────────

function parseDate(localDate: string): string {
  // format: "06/11/2026 13:00"
  const [datePart, timePart] = localDate.split(' ')
  const [mm, dd, yyyy] = datePart.split('/')
  const [hh, min] = (timePart || '00:00').split(':')
  return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00`).toISOString()
}

// ─── Derive status ───────────────────────────────────────────

function deriveStatus(game: WCGame): 'upcoming' | 'live' | 'completed' {
  if (game.finished === 'TRUE' || game.time_elapsed === 'finished') return 'completed'
  if (game.time_elapsed && game.time_elapsed !== 'notstarted' && game.time_elapsed !== 'finished') return 'live'
  // Also check if kickoff has passed
  const kickoff = parseDate(game.local_date)
  if (new Date(kickoff) < new Date()) {
    // If scores are present, it's likely live or done
    if (game.home_score !== 'null' && game.away_score !== 'null') return 'live'
  }
  return 'upcoming'
}

// ─── Derive minute from time_elapsed ────────────────────────

function deriveMinute(elapsed: string): number | undefined {
  if (!elapsed || elapsed === 'notstarted' || elapsed === 'finished') return undefined
  const n = parseInt(elapsed, 10)
  return isNaN(n) ? undefined : n
}

// ─── Stage display label ─────────────────────────────────────

const STAGE_MAP: Record<string, string> = {
  group: 'Group Stage', r32: 'Round of 32', r16: 'Round of 16',
  qf: 'Quarter Final', sf: 'Semi Final', third: '3rd Place', final: 'Final'
}

// ─── Normalise a raw WCGame into NMatch ──────────────────────

async function normaliseGame(game: WCGame): Promise<NMatch> {
  const teams = await getTeams()
  const stadiums = await getStadiums()

  const homeTeam = teams.find(t => t.id === game.home_team_id)
  const awayTeam = teams.find(t => t.id === game.away_team_id)
  const stadium  = stadiums.find(s => s.id === game.stadium_id)

  const homeName = game.home_team_name_en || homeTeam?.name_en || game.home_team_label || 'TBD'
  const awayName = game.away_team_name_en || awayTeam?.name_en || game.away_team_label || 'TBD'
  const homeIso  = homeTeam?.iso2 || ''
  const awayIso  = awayTeam?.iso2 || ''

  const homeS = game.home_score === 'null' ? null : parseInt(game.home_score, 10)
  const awayS = game.away_score === 'null' ? null : parseInt(game.away_score, 10)

  return {
    id:           game.id,
    homeTeam:     homeName,
    awayTeam:     awayName,
    homeFlag:     homeTeam?.flag || (homeIso ? '' : '🏳️'),
    awayFlag:     awayTeam?.flag || (awayIso ? '' : '🏳️'),
    homeFlagCode: homeIso,
    awayFlagCode: awayIso,
    homeTeamId:   game.home_team_id,
    awayTeamId:   game.away_team_id,
    kickoff:      parseDate(game.local_date),
    stage:        STAGE_MAP[game.type] || game.type,
    group:        game.group,
    status:       deriveStatus(game),
    venue:        stadium?.name_en || 'TBD',
    city:         stadium?.city_en || '',
    homeScore:    homeS,
    awayScore:    awayS,
    homeScorers:  parseScorers(game.home_scorers),
    awayScorers:  parseScorers(game.away_scorers),
    minute:       deriveMinute(game.time_elapsed),
  }
}

// ─── Public fetch functions ──────────────────────────────────

export async function getAllMatches(): Promise<NMatch[]> {
  const d = await apiFetch<{ games: WCGame[] }>('/get/games')
  return Promise.all(d.games.map(normaliseGame))
}

export async function getMatchById(id: string): Promise<NMatch | null> {
  try {
    const d = await apiFetch<{ game: WCGame }>(`/get/game/${id}`)
    return normaliseGame(d.game)
  } catch {
    return null
  }
}

export async function getTodayMatches(): Promise<NMatch[]> {
  const all = await getAllMatches()
  const today = new Date().toDateString()
  return all.filter(m => new Date(m.kickoff).toDateString() === today)
}

export async function getUpcomingMatches(limit = 6): Promise<NMatch[]> {
  const all = await getAllMatches()
  return all.filter(m => m.status === 'upcoming').slice(0, limit)
}

export async function getLiveMatches(): Promise<NMatch[]> {
  const all = await getAllMatches()
  return all.filter(m => m.status === 'live')
}

export async function getRecentMatches(limit = 5): Promise<NMatch[]> {
  const all = await getAllMatches()
  return all.filter(m => m.status === 'completed').slice(-limit).reverse()
}

export async function getGroups(): Promise<WCGroup[]> {
  const d = await apiFetch<{ groups: WCGroup[] }>('/get/groups')
  return d.groups
}

// ─── League user store (in-memory, KV-ready shape) ──────────

export interface LeagueUser {
  id: string
  name: string
  email: string
  avatar: string
  points: number
  correctScores: number
  correctWinners: number
  wrongPredictions: number
  streak: number
  prevPoints: number
  badges: string[]
  joined: string
}

export interface Prediction {
  matchId: string
  userId: string
  homeScore: number
  awayScore: number
  winner: string
  firstScorer?: string
  potm?: string
  penaltyWinner?: string
  submittedAt: string
  // resolved fields (set after match ends)
  status?: 'pending' | 'exact' | 'correct' | 'wrong'
  pointsEarned?: number
}

// In-memory stores (replace with KV in production deployment)
export const leagueUsers: Map<string, LeagueUser> = new Map([
  ['u1', { id: 'u1', name: 'Mithilesh Ghorpade', email: 'mithilesh@example.com', avatar: 'MG', points: 287, correctScores: 14, correctWinners: 31, wrongPredictions: 8, streak: 5, prevPoints: 265, badges: ['🏆','🔥','⚡','🎯','👑'], joined: '2026-06-11' }],
  ['u2', { id: 'u2', name: 'Rahul Sharma', email: 'rahul@example.com', avatar: 'RS', points: 265, correctScores: 12, correctWinners: 29, wrongPredictions: 10, streak: 3, prevPoints: 280, badges: ['🥈','🔥','⚡'], joined: '2026-06-11' }],
  ['u3', { id: 'u3', name: 'Priya Patel', email: 'priya@example.com', avatar: 'PP', points: 248, correctScores: 11, correctWinners: 26, wrongPredictions: 12, streak: 7, prevPoints: 248, badges: ['🥉','🔥','🎯'], joined: '2026-06-11' }],
  ['u4', { id: 'u4', name: 'Arjun Mehta', email: 'arjun@example.com', avatar: 'AM', points: 231, correctScores: 10, correctWinners: 24, wrongPredictions: 15, streak: 2, prevPoints: 210, badges: ['⚡','🎯'], joined: '2026-06-12' }],
  ['u5', { id: 'u5', name: 'Sneha Kumar', email: 'sneha@example.com', avatar: 'SK', points: 219, correctScores: 9, correctWinners: 22, wrongPredictions: 18, streak: 0, prevPoints: 230, badges: ['🎯'], joined: '2026-06-12' }],
])

export const predictions: Map<string, Prediction> = new Map()  // key: `${userId}:${matchId}`

export const INVITE_CODES = new Set(['WORLD2026', 'FIFA2026', 'PREDICT26', 'GOALS2026'])

// ─── Scoring ─────────────────────────────────────────────────

export function calculatePoints(pred: Prediction, match: NMatch): { status: Prediction['status']; points: number } {
  if (match.status !== 'completed' || match.homeScore === null || match.awayScore === null) {
    return { status: 'pending', points: 0 }
  }
  const exactHome = pred.homeScore === match.homeScore
  const exactAway = pred.awayScore === match.awayScore
  if (exactHome && exactAway) return { status: 'exact', points: 10 }

  const actualWinner = match.homeScore > match.awayScore ? 'home' : match.awayScore > match.homeScore ? 'away' : 'draw'
  const predWinner   = pred.homeScore > pred.awayScore   ? 'home' : pred.awayScore   > pred.homeScore   ? 'away' : 'draw'
  if (actualWinner === predWinner) return { status: 'correct', points: 3 }
  return { status: 'wrong', points: -2 }
}

// ─── Rank users ──────────────────────────────────────────────

export function getRankedUsers(): Array<LeagueUser & { rank: number; prevRank: number; accuracy: number }> {
  const sorted = [...leagueUsers.values()].sort((a, b) => b.points - a.points)
  const prevSorted = [...leagueUsers.values()].sort((a, b) => b.prevPoints - a.prevPoints)
  return sorted.map((u, i) => ({
    ...u,
    rank: i + 1,
    prevRank: prevSorted.findIndex(p => p.id === u.id) + 1,
    accuracy: u.correctScores + u.correctWinners > 0
      ? Math.round(((u.correctScores * 10 + u.correctWinners * 3) / ((u.correctScores + u.correctWinners + u.wrongPredictions) * 10)) * 100)
      : 0
  }))
}
