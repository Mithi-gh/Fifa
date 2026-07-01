// ============================================================
// api.ts — Live worldcup26.ir data layer
// No mock data. Everything fetched from the real API.
// ============================================================

export const WC_API_BASE = 'https://worldcup26.ir'
export const WC_API_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhNDI3ZjAwZmU1YWQxNjA0ODBiZDc1MiIsImlhdCI6MTc4Mjc0Mjc4NSwiZXhwIjoxNzkwMDAwMzg1fQ.g4cSMyY-eLRCivQC_-p7xyz_F_X39ZtYtmx_ryRiEhQ'

// ─── Admin credentials (server-side only, never exposed to client) ───
export const ADMIN_EMAIL    = 'admin@fifa2026.league'
export const ADMIN_PASSWORD = 'FIFA2026@Admin!'
export const ADMIN_NAME     = 'League Admin'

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
  kickoff: string           // ISO string (UTC)
  kickoffIST: string        // Human-readable IST string e.g. "29 Jun · 5:30 PM IST"
  deadlineIST: string       // 30 min before kickoff in IST e.g. "5:00 PM IST"
  deadlineMs: number        // epoch ms of deadline (kickoff − 30 min)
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
  deadlinePassed: boolean   // true when Date.now() >= kickoff − 30 min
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

// ─── IST formatter (UTC + 5:30) ─────────────────────────────

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000  // +05:30

export function toIST(isoUtc: string): Date {
  return new Date(new Date(isoUtc).getTime() + IST_OFFSET_MS)
}

export function fmtKickoffIST(isoUtc: string): string {
  const d = toIST(isoUtc)
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const day   = d.getUTCDate()
  const mon   = months[d.getUTCMonth()]
  let   h     = d.getUTCHours()
  const min   = String(d.getUTCMinutes()).padStart(2,'0')
  const ampm  = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${day} ${mon} · ${h}:${min} ${ampm} IST`
}

export function fmtTimeIST(isoUtc: string): string {
  const d = toIST(isoUtc)
  let h   = d.getUTCHours()
  const m = String(d.getUTCMinutes()).padStart(2,'0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${m} ${ampm}`
}

export function fmtDateIST(isoUtc: string): string {
  const d    = toIST(isoUtc)
  const now  = toIST(new Date().toISOString())
  const tom  = new Date(now.getTime() + 24*60*60*1000)
  if (d.toUTCString().slice(0,16) === now.toUTCString().slice(0,16)) return 'Today'
  if (d.toUTCString().slice(0,16) === tom.toUTCString().slice(0,16)) return 'Tomorrow'
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const days   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  return `${days[d.getUTCDay()]}, ${months[d.getUTCMonth()]} ${d.getUTCDate()}`
}

// ─── 30-minute prediction deadline ──────────────────────────

export function isPredictionDeadlinePassed(kickoffIso: string): boolean {
  const kickoffMs = new Date(kickoffIso).getTime()
  return Date.now() >= kickoffMs - 30 * 60 * 1000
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
  const clean = raw.replace(/[{}"]/g, '')
  return clean.split(',').map(s => s.trim()).filter(Boolean)
}

// ─── Stadium timezone offsets (hours from UTC, during summer 2026) ──
// Source: CBS Sports / FIFA official
// EDT (UTC-4): Atlanta(7), Boston(9), Miami(8), New York/NJ(11), Philadelphia(10), Toronto(12)
// CDT (UTC-5): Dallas(4), Houston(5), Kansas City(6)
// CST (UTC-6): Mexico City(1), Guadalajara/Zapopan(2), Monterrey(3)
// PDT (UTC-7): Los Angeles(16), San Francisco Bay Area(15), Seattle(14), Vancouver(13)

const STADIUM_UTC_OFFSET: Record<string, number> = {
  '1':  -6,  // Estadio Azteca — Mexico City (CST, no DST)
  '2':  -6,  // Estadio Akron — Guadalajara (CST, no DST)
  '3':  -6,  // Estadio BBVA — Monterrey (CST, no DST)
  '4':  -5,  // AT&T Stadium — Dallas/Arlington (CDT)
  '5':  -5,  // NRG Stadium — Houston (CDT)
  '6':  -5,  // Arrowhead Stadium — Kansas City (CDT)
  '7':  -4,  // Mercedes-Benz Stadium — Atlanta (EDT)
  '8':  -4,  // Hard Rock Stadium — Miami (EDT)
  '9':  -4,  // Gillette Stadium — Boston (EDT)
  '10': -4,  // Lincoln Financial Field — Philadelphia (EDT)
  '11': -4,  // MetLife Stadium — New York/New Jersey (EDT)
  '12': -4,  // BMO Field — Toronto (EDT)
  '13': -7,  // BC Place — Vancouver (PDT)
  '14': -7,  // Lumen Field — Seattle (PDT)
  '15': -7,  // Levi's Stadium — San Francisco Bay Area (PDT)
  '16': -7,  // SoFi Stadium — Los Angeles (PDT)
}

// ─── Parse local_date → ISO string (UTC) ────────────────────
// local_date format: "06/11/2026 13:00" — this is LOCAL stadium time
// We convert to UTC using the stadium's timezone offset

function parseDate(localDate: string, stadiumId?: string): string {
  const [datePart, timePart] = localDate.split(' ')
  const [mm, dd, yyyy] = datePart.split('/')
  const [hh, min] = (timePart || '00:00').split(':')
  const offsetHours = stadiumId ? (STADIUM_UTC_OFFSET[stadiumId] ?? -5) : -5
  // Build UTC time by subtracting the local offset
  // local + (-offset) = UTC, so UTC = local - offset
  const localMs = Date.UTC(
    parseInt(yyyy), parseInt(mm) - 1, parseInt(dd),
    parseInt(hh), parseInt(min), 0
  )
  const utcMs = localMs - offsetHours * 60 * 60 * 1000
  return new Date(utcMs).toISOString()
}

// ─── Derive status ───────────────────────────────────────────

function deriveStatus(game: WCGame): 'upcoming' | 'live' | 'completed' {
  if (game.finished === 'TRUE' || game.time_elapsed === 'finished') return 'completed'
  if (game.time_elapsed && game.time_elapsed !== 'notstarted' && game.time_elapsed !== 'finished') return 'live'
  const kickoff = parseDate(game.local_date, game.stadium_id)
  if (new Date(kickoff) < new Date()) {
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
  const teams    = await getTeams()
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
  const kickoff = parseDate(game.local_date, game.stadium_id)

  const deadlineMs = new Date(kickoff).getTime() - 30 * 60 * 1000

  return {
    id:            game.id,
    homeTeam:      homeName,
    awayTeam:      awayName,
    homeFlag:      homeTeam?.flag || (homeIso ? '' : '🏳️'),
    awayFlag:      awayTeam?.flag || (awayIso ? '' : '🏳️'),
    homeFlagCode:  homeIso,
    awayFlagCode:  awayIso,
    homeTeamId:    game.home_team_id,
    awayTeamId:    game.away_team_id,
    kickoff,
    kickoffIST:    fmtKickoffIST(kickoff),
    deadlineIST:   fmtTimeIST(new Date(deadlineMs).toISOString()),
    deadlineMs,
    stage:         STAGE_MAP[game.type] || game.type,
    group:         game.group,
    status:        deriveStatus(game),
    venue:         stadium?.name_en || 'TBD',
    city:          stadium?.city_en || '',
    homeScore:     homeS,
    awayScore:     awayS,
    homeScorers:   parseScorers(game.home_scorers),
    awayScorers:   parseScorers(game.away_scorers),
    minute:        deriveMinute(game.time_elapsed),
    deadlinePassed: isPredictionDeadlinePassed(kickoff),
  }
}

// ─── Public fetch functions ──────────────────────────────────

export async function getAllMatches(): Promise<NMatch[]> {
  const d = await apiFetch<{ games: WCGame[] }>('/get/games')
  return Promise.all(d.games.map(normaliseGame))
}

export async function getMatchById(id: string): Promise<NMatch | null> {
  // The upstream /get/game/:id endpoint fails for knockout TBD matches.
  // Always look up from the full cached list to guarantee reliability.
  const all = await getAllMatches()
  return all.find(m => m.id === id) ?? null
}

export async function getTodayMatches(): Promise<NMatch[]> {
  const all   = await getAllMatches()
  const todayIST = toIST(new Date().toISOString())
  const todayStr = `${todayIST.getUTCFullYear()}-${todayIST.getUTCMonth()}-${todayIST.getUTCDate()}`
  return all.filter(m => {
    const d = toIST(m.kickoff)
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}` === todayStr
  })
}

export async function getTomorrowMatches(): Promise<NMatch[]> {
  const all   = await getAllMatches()
  const tomorrowIST = toIST(new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString())
  const tomStr = `${tomorrowIST.getUTCFullYear()}-${tomorrowIST.getUTCMonth()}-${tomorrowIST.getUTCDate()}`
  return all.filter(m => {
    const d = toIST(m.kickoff)
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}` === tomStr
  })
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

// ─── League user & prediction types ──────────────────────────

export interface LeagueUser {
  id: string
  name: string
  email: string
  avatar: string
  password: string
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
  status?: 'pending' | 'exact' | 'correct' | 'wrong'
  pointsEarned?: number
}

export interface InviteCode {
  code: string
  createdAt: string
  usedCount: number
  usedBy: string[]
}

// ─── D1 row → typed object helpers ───────────────────────────

function rowToUser(row: Record<string, unknown>): LeagueUser {
  return {
    id:               row.id as string,
    name:             row.name as string,
    email:            row.email as string,
    avatar:           row.avatar as string,
    password:         row.password as string,
    points:           (row.points as number) || 0,
    correctScores:    (row.correct_scores as number) || 0,
    correctWinners:   (row.correct_winners as number) || 0,
    wrongPredictions: (row.wrong_predictions as number) || 0,
    streak:           (row.streak as number) || 0,
    prevPoints:       (row.prev_points as number) || 0,
    badges:           JSON.parse((row.badges as string) || '[]'),
    joined:           row.joined as string,
  }
}

function rowToPrediction(row: Record<string, unknown>): Prediction {
  return {
    matchId:       row.match_id as string,
    userId:        row.user_id as string,
    homeScore:     row.home_score as number,
    awayScore:     row.away_score as number,
    winner:        row.winner as string,
    firstScorer:   (row.first_scorer as string) || undefined,
    potm:          (row.potm as string) || undefined,
    penaltyWinner: (row.penalty_winner as string) || undefined,
    submittedAt:   row.submitted_at as string,
    status:        (row.status as Prediction['status']) || 'pending',
    pointsEarned:  (row.points_earned as number) || 0,
  }
}

function rowToCode(row: Record<string, unknown>): InviteCode {
  return {
    code:      row.code as string,
    createdAt: row.created_at as string,
    usedCount: (row.used_count as number) || 0,
    usedBy:    JSON.parse((row.used_by as string) || '[]'),
  }
}

// ─── D1-backed user functions ─────────────────────────────────

export async function dbGetUser(DB: D1Database, id: string): Promise<LeagueUser | null> {
  const row = await DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first()
  return row ? rowToUser(row as Record<string, unknown>) : null
}

export async function dbGetUserByEmail(DB: D1Database, email: string): Promise<LeagueUser | null> {
  const row = await DB.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').bind(email).first()
  return row ? rowToUser(row as Record<string, unknown>) : null
}

export async function dbGetAllUsers(DB: D1Database): Promise<LeagueUser[]> {
  const result = await DB.prepare('SELECT * FROM users').all()
  return (result.results as Record<string, unknown>[]).map(rowToUser)
}

export async function dbCreateUser(DB: D1Database, user: LeagueUser): Promise<void> {
  await DB.prepare(`
    INSERT INTO users (id, name, email, avatar, password, points, correct_scores,
      correct_winners, wrong_predictions, streak, prev_points, badges, joined)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    user.id, user.name, user.email, user.avatar, user.password,
    user.points, user.correctScores, user.correctWinners,
    user.wrongPredictions, user.streak, user.prevPoints,
    JSON.stringify(user.badges), user.joined
  ).run()
}

export async function dbUpdateUser(DB: D1Database, user: LeagueUser): Promise<void> {
  await DB.prepare(`
    UPDATE users SET name=?, avatar=?, points=?, correct_scores=?, correct_winners=?,
      wrong_predictions=?, streak=?, prev_points=?, badges=?
    WHERE id=?
  `).bind(
    user.name, user.avatar, user.points, user.correctScores, user.correctWinners,
    user.wrongPredictions, user.streak, user.prevPoints,
    JSON.stringify(user.badges), user.id
  ).run()
}

export async function dbDeleteUser(DB: D1Database, id: string): Promise<void> {
  await DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run()
  await DB.prepare('DELETE FROM predictions WHERE user_id = ?').bind(id).run()
}

// ─── D1-backed invite code functions ─────────────────────────

export async function dbGetAllCodes(DB: D1Database): Promise<InviteCode[]> {
  const result = await DB.prepare('SELECT * FROM invite_codes ORDER BY created_at DESC').all()
  return (result.results as Record<string, unknown>[]).map(rowToCode)
}

export async function dbIsValidCode(DB: D1Database, code: string): Promise<boolean> {
  const row = await DB.prepare('SELECT 1 FROM invite_codes WHERE code = ?').bind(code.toUpperCase()).first()
  return row !== null
}

export async function dbAddCode(DB: D1Database, code?: string): Promise<string> {
  const newCode = code || generateInviteCode()
  await DB.prepare(
    'INSERT INTO invite_codes (code, created_at, used_count, used_by) VALUES (?, ?, 0, ?)'
  ).bind(newCode.toUpperCase(), new Date().toISOString(), '[]').run()
  return newCode.toUpperCase()
}

export async function dbMarkCodeUsed(DB: D1Database, code: string, userId: string): Promise<void> {
  const row = await DB.prepare('SELECT used_by FROM invite_codes WHERE code = ?').bind(code.toUpperCase()).first()
  if (!row) return
  const usedBy: string[] = JSON.parse((row as Record<string, unknown>).used_by as string || '[]')
  if (!usedBy.includes(userId)) usedBy.push(userId)
  await DB.prepare(
    'UPDATE invite_codes SET used_count = used_count + 1, used_by = ? WHERE code = ?'
  ).bind(JSON.stringify(usedBy), code.toUpperCase()).run()
}

export async function dbDeleteCode(DB: D1Database, code: string): Promise<boolean> {
  const result = await DB.prepare('DELETE FROM invite_codes WHERE code = ?').bind(code.toUpperCase()).run()
  return (result.meta?.changes ?? 0) > 0
}

// ─── D1-backed prediction functions ──────────────────────────

export async function dbGetPrediction(DB: D1Database, userId: string, matchId: string): Promise<Prediction | null> {
  const row = await DB.prepare(
    'SELECT * FROM predictions WHERE user_id = ? AND match_id = ?'
  ).bind(userId, matchId).first()
  return row ? rowToPrediction(row as Record<string, unknown>) : null
}

export async function dbGetUserPredictions(DB: D1Database, userId: string): Promise<Prediction[]> {
  const result = await DB.prepare(
    'SELECT * FROM predictions WHERE user_id = ? ORDER BY submitted_at DESC'
  ).bind(userId).all()
  return (result.results as Record<string, unknown>[]).map(rowToPrediction)
}

export async function dbSavePrediction(DB: D1Database, pred: Prediction): Promise<void> {
  await DB.prepare(`
    INSERT INTO predictions (id, user_id, match_id, home_score, away_score, winner,
      first_scorer, potm, penalty_winner, submitted_at, points_earned, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, match_id) DO UPDATE SET
      home_score=excluded.home_score, away_score=excluded.away_score,
      winner=excluded.winner, first_scorer=excluded.first_scorer,
      potm=excluded.potm, penalty_winner=excluded.penalty_winner,
      submitted_at=excluded.submitted_at
  `).bind(
    `${pred.userId}:${pred.matchId}`,
    pred.userId, pred.matchId,
    pred.homeScore, pred.awayScore, pred.winner,
    pred.firstScorer || null, pred.potm || null, pred.penaltyWinner || null,
    pred.submittedAt,
    pred.pointsEarned || 0,
    pred.status || 'pending'
  ).run()
}

// ─── Generate invite code string ─────────────────────────────

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

// ─── Rank users (async, from D1) ─────────────────────────────

export async function getRankedUsers(DB: D1Database): Promise<Array<LeagueUser & { rank: number; prevRank: number; accuracy: number }>> {
  const users      = await dbGetAllUsers(DB)
  const sorted     = users.sort((a, b) => b.points - a.points)
  const prevSorted = [...users].sort((a, b) => b.prevPoints - a.prevPoints)
  return sorted.map((u, i) => ({
    ...u,
    rank:     i + 1,
    prevRank: prevSorted.findIndex(p => p.id === u.id) + 1,
    accuracy: u.correctScores + u.correctWinners > 0
      ? Math.round(((u.correctScores * 10 + u.correctWinners * 3) / ((u.correctScores + u.correctWinners + u.wrongPredictions) * 10)) * 100)
      : 0
  }))
}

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

// ─── Grading engine ──────────────────────────────────────────
// Grades all pending predictions for completed matches.
// Updates predictions.status / points_earned and recalculates
// each user's total points / correctScores / correctWinners /
// wrongPredictions in D1.
// Returns a summary of what was graded.

export interface GradeResult {
  graded: number
  skipped: number   // match not completed yet
  details: Array<{ userId: string; matchId: string; status: string; points: number }>
}

export async function gradeAllPredictions(DB: D1Database): Promise<GradeResult> {
  // 1. Fetch all pending predictions
  const pendingResult = await DB.prepare(
    "SELECT * FROM predictions WHERE status = 'pending'"
  ).all()
  const pending = (pendingResult.results as Record<string, unknown>[]).map(rowToPrediction)

  if (pending.length === 0) return { graded: 0, skipped: 0, details: [] }

  // 2. Get all matches (cached) — one fetch covers all
  const allMatches = await getAllMatches()
  const matchMap = new Map<string, NMatch>(allMatches.map(m => [m.id, m]))

  // 3. For each pending prediction, check if match is completed
  const details: GradeResult['details'] = []
  let graded = 0, skipped = 0

  // Collect per-user point deltas so we can batch-update
  const userDeltas = new Map<string, {
    pointsDelta: number
    exactDelta: number
    correctDelta: number
    wrongDelta: number
  }>()

  for (const pred of pending) {
    const match = matchMap.get(pred.matchId)
    if (!match || match.status !== 'completed') {
      skipped++
      continue
    }

    const { status, points } = calculatePoints(pred, match)
    if (status === 'pending') { skipped++; continue }

    // Update prediction row
    await DB.prepare(
      "UPDATE predictions SET status = ?, points_earned = ? WHERE user_id = ? AND match_id = ?"
    ).bind(status, points, pred.userId, pred.matchId).run()

    // Accumulate user deltas
    if (!userDeltas.has(pred.userId)) {
      userDeltas.set(pred.userId, { pointsDelta: 0, exactDelta: 0, correctDelta: 0, wrongDelta: 0 })
    }
    const d = userDeltas.get(pred.userId)!
    d.pointsDelta  += points
    if (status === 'exact')   d.exactDelta++
    if (status === 'correct') d.correctDelta++
    if (status === 'wrong')   d.wrongDelta++

    details.push({ userId: pred.userId, matchId: pred.matchId, status, points })
    graded++
  }

  // 4. Update each affected user's stats atomically
  for (const [userId, d] of userDeltas.entries()) {
    // Save prevPoints = current points before update (for rank movement)
    await DB.prepare(`
      UPDATE users SET
        prev_points       = points,
        points            = points + ?,
        correct_scores    = correct_scores + ?,
        correct_winners   = correct_winners + ?,
        wrong_predictions = wrong_predictions + ?,
        streak            = CASE
          WHEN ? > 0 THEN streak + 1
          WHEN ? < 0 THEN 0
          ELSE streak
        END
      WHERE id = ?
    `).bind(
      d.pointsDelta,
      d.exactDelta,
      d.correctDelta,
      d.wrongDelta,
      d.pointsDelta,  // for streak WHEN > 0
      d.pointsDelta,  // for streak WHEN < 0
      userId
    ).run()
  }

  return { graded, skipped, details }
}
