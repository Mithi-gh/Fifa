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
  try {
    const d = await apiFetch<{ game: WCGame }>(`/get/game/${id}`)
    return normaliseGame(d.game)
  } catch {
    return null
  }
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

// ─── League user store (empty by default — users register via invite) ──

export interface LeagueUser {
  id: string
  name: string
  email: string
  avatar: string
  password: string      // stored as plain text (upgrade to bcrypt for prod KV)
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

// Empty league — real users register with invite codes only
export const leagueUsers: Map<string, LeagueUser> = new Map()

export const predictions: Map<string, Prediction> = new Map()

// ─── Invite code management (runtime mutable) ────────────────

export const inviteCodes: Map<string, { code: string; createdAt: string; usedCount: number; usedBy: string[] }> = new Map()

// Generate a random invite code
export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

// Add a new invite code
export function addInviteCode(code?: string): string {
  const newCode = code || generateInviteCode()
  inviteCodes.set(newCode, { code: newCode, createdAt: new Date().toISOString(), usedCount: 0, usedBy: [] })
  return newCode
}

// Check if invite code is valid and unused
export function isValidInviteCode(code: string): boolean {
  // Codes are reusable — valid as long as the code exists
  return inviteCodes.has(code.toUpperCase())
}

// Mark code as used
export function markCodeUsed(code: string, userId: string): void {
  const entry = inviteCodes.get(code.toUpperCase())
  if (entry) {
    entry.usedCount = (entry.usedCount || 0) + 1
    if (!entry.usedBy.includes(userId)) entry.usedBy.push(userId)
  }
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

// ─── Rank users ──────────────────────────────────────────────

export function getRankedUsers(): Array<LeagueUser & { rank: number; prevRank: number; accuracy: number }> {
  const sorted     = [...leagueUsers.values()].sort((a, b) => b.points - a.points)
  const prevSorted = [...leagueUsers.values()].sort((a, b) => b.prevPoints - a.prevPoints)
  return sorted.map((u, i) => ({
    ...u,
    rank:     i + 1,
    prevRank: prevSorted.findIndex(p => p.id === u.id) + 1,
    accuracy: u.correctScores + u.correctWinners > 0
      ? Math.round(((u.correctScores * 10 + u.correctWinners * 3) / ((u.correctScores + u.correctWinners + u.wrongPredictions) * 10)) * 100)
      : 0
  }))
}
