import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-workers'
import {
  getAllMatches, getTodayMatches, getLiveMatches, getRecentMatches,
  getUpcomingMatches, getMatchById, getTeams, getStadiums, getGroups,
  leagueUsers, predictions, INVITE_CODES, getRankedUsers,
  calculatePoints, type NMatch, type LeagueUser, type Prediction
} from './api'

const app = new Hono()

app.use('/static/*', serveStatic({ root: './' }))

app.get('/favicon.ico', (c) => {
  c.header('Content-Type', 'image/svg+xml')
  return c.body('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><text y="24" font-size="24">⚽</text></svg>')
})

// ═══════════════════════════════════════════════════════════════
//  API ROUTES
// ═══════════════════════════════════════════════════════════════

app.get('/api/matches', async (c) => {
  try {
    const matches = await getAllMatches()
    return c.json({ success: true, matches })
  } catch (e) {
    return c.json({ success: false, error: String(e) }, 500)
  }
})

app.get('/api/matches/today', async (c) => {
  const matches = await getTodayMatches()
  return c.json({ success: true, matches })
})

app.get('/api/matches/live', async (c) => {
  const matches = await getLiveMatches()
  return c.json({ success: true, matches })
})

app.get('/api/match/:id', async (c) => {
  const id = c.req.param('id')
  const match = await getMatchById(id)
  if (!match) return c.json({ error: 'Not found' }, 404)
  return c.json({ success: true, match })
})

app.get('/api/leaderboard', (c) => {
  return c.json({ success: true, users: getRankedUsers() })
})

app.get('/api/predictions/:userId', (c) => {
  const userId = c.req.param('userId')
  const userPreds = [...predictions.values()].filter(p => p.userId === userId)
  return c.json({ success: true, predictions: userPreds })
})

app.post('/api/predict', async (c) => {
  try {
    const body = await c.req.json()
    const { userId = 'u1', matchId, homeScore, awayScore, winner, firstScorer, potm, penaltyWinner } = body
    if (!matchId || homeScore === undefined || awayScore === undefined) {
      return c.json({ error: 'Missing fields' }, 400)
    }
    const match = await getMatchById(matchId)
    if (!match) return c.json({ error: 'Match not found' }, 404)
    if (match.status !== 'upcoming') return c.json({ error: 'Match has already started' }, 400)

    const key = `${userId}:${matchId}`
    const pred: Prediction = {
      matchId, userId, homeScore: parseInt(homeScore), awayScore: parseInt(awayScore),
      winner: winner || (homeScore > awayScore ? 'home' : awayScore > homeScore ? 'away' : 'draw'),
      firstScorer, potm, penaltyWinner, submittedAt: new Date().toISOString()
    }
    predictions.set(key, pred)
    return c.json({ success: true, message: 'Prediction saved!' })
  } catch (e) {
    return c.json({ error: String(e) }, 500)
  }
})

app.post('/api/login', async (c) => {
  const body = await c.req.json()
  const user = [...leagueUsers.values()].find(u => u.email === body.email)
  if (!user) return c.json({ error: 'User not found — check your email' }, 404)
  return c.json({ success: true, user })
})

app.post('/api/register', async (c) => {
  const body = await c.req.json()
  if (!INVITE_CODES.has(body.inviteCode?.toUpperCase())) {
    return c.json({ error: 'Invalid invite code' }, 400)
  }
  return c.json({ success: true, message: 'Welcome to the league! 🏆' })
})

app.get('/api/groups', async (c) => {
  try {
    const groups = await getGroups()
    return c.json({ success: true, groups })
  } catch (e) {
    return c.json({ success: false, error: String(e) }, 500)
  }
})

app.get('/api/teams', async (c) => {
  const teams = await getTeams()
  return c.json({ success: true, teams })
})

// ═══════════════════════════════════════════════════════════════
//  PAGE ROUTES
// ═══════════════════════════════════════════════════════════════

app.get('/', async (c) => {
  try {
    const [upcoming, ranked] = await Promise.all([getUpcomingMatches(4), getRankedUsers()])
    return c.html(landingPage(upcoming, ranked.slice(0, 5)))
  } catch (e) {
    return c.html(errorPage(String(e)))
  }
})

app.get('/login', (c) => c.html(loginPage()))
app.get('/register', (c) => c.html(registerPage()))

app.get('/dashboard', async (c) => {
  try {
    const [today, live, recent, ranked] = await Promise.all([
      getTodayMatches(), getLiveMatches(), getRecentMatches(3), getRankedUsers()
    ])
    const user = ranked.find(u => u.id === 'u1')!
    const userPreds = [...predictions.values()].filter(p => p.userId === 'u1')
    return c.html(dashboardPage(user, today, live, recent, ranked.slice(0, 6), userPreds))
  } catch (e) {
    return c.html(errorPage(String(e)))
  }
})

app.get('/leaderboard', async (c) => {
  const filter = c.req.query('filter') || 'overall'
  const ranked = getRankedUsers()
  return c.html(leaderboardPage(ranked, filter))
})

app.get('/matches', async (c) => {
  try {
    const all = await getAllMatches()
    return c.html(matchCentrePage(all))
  } catch (e) {
    return c.html(errorPage(String(e)))
  }
})

app.get('/predict/:matchId', async (c) => {
  try {
    const matchId = c.req.param('matchId')
    const match = await getMatchById(matchId)
    if (!match) return c.redirect('/matches')
    const pred = predictions.get(`u1:${matchId}`)
    return c.html(predictionPage(match, pred))
  } catch (e) {
    return c.html(errorPage(String(e)))
  }
})

app.get('/profile', (c) => c.redirect('/profile/u1'))
app.get('/profile/:userId', async (c) => {
  const userId = c.req.param('userId')
  const ranked = getRankedUsers()
  const user = ranked.find(u => u.id === userId) || ranked[0]
  const userPreds = [...predictions.values()].filter(p => p.userId === user.id)
  const recent = await getRecentMatches(10)
  return c.html(profilePage(user, userPreds, recent))
})

app.get('/admin', async (c) => {
  try {
    const [all, ranked] = await Promise.all([getAllMatches(), getRankedUsers()])
    return c.html(adminPage(ranked, all))
  } catch (e) {
    return c.html(errorPage(String(e)))
  }
})

// ═══════════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════════

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function fmtDate(iso: string) {
  const d = new Date(iso), t = new Date(), tom = new Date(t)
  tom.setDate(tom.getDate() + 1)
  if (d.toDateString() === t.toDateString()) return 'Today'
  if (d.toDateString() === tom.toDateString()) return 'Tomorrow'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function teamImg(m: NMatch, side: 'home' | 'away') {
  const url = side === 'home' ? m.homeFlag : m.awayFlag
  const name = side === 'home' ? m.homeTeam : m.awayTeam
  if (url && url.startsWith('http')) {
    return `<img src="${url}" alt="${name}" style="width:40px;height:28px;object-fit:contain;border-radius:3px;" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">`
      + `<span style="display:none;font-size:1.5rem;">🏳️</span>`
  }
  return `<span style="font-size:2rem;">${url || '🏳️'}</span>`
}

function teamImgSm(m: NMatch, side: 'home' | 'away') {
  const url = side === 'home' ? m.homeFlag : m.awayFlag
  const name = side === 'home' ? m.homeTeam : m.awayTeam
  if (url && url.startsWith('http')) {
    return `<img src="${url}" alt="${name}" style="width:28px;height:20px;object-fit:contain;border-radius:2px;">`
  }
  return `<span style="font-size:1.2rem;">${url || '🏳️'}</span>`
}

function statusBadge(m: NMatch) {
  if (m.status === 'live')      return `<span class="badge badge-live"><span class="live-dot"></span>LIVE${m.minute ? ' '+m.minute+"'" : ''}</span>`
  if (m.status === 'completed') return `<span class="badge badge-completed">Full Time</span>`
  return `<span class="badge badge-upcoming">${fmtDate(m.kickoff)}</span>`
}

function scoreDisplay(m: NMatch) {
  if (m.status === 'upcoming') return `<div style="font-family:'Orbitron',monospace;font-size:1rem;font-weight:700;background:rgba(255,255,255,0.08);padding:0.4rem 0.75rem;border-radius:8px;">${fmtTime(m.kickoff)}</div>`
  const c = m.status === 'live' ? 'var(--live)' : 'var(--gold)'
  return `<div class="score-box"><span class="score-num" style="color:${c};">${m.homeScore ?? '—'}</span><span class="score-sep">:</span><span class="score-num" style="color:${c};">${m.awayScore ?? '—'}</span></div>`
}

function errorPage(msg: string) {
  return baseHTML('Error', `
  <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:2rem;">
    <div>
      <div style="font-size:4rem;margin-bottom:1rem;">⚠️</div>
      <h1 style="color:var(--gold);margin-bottom:1rem;">Something went wrong</h1>
      <p style="color:var(--text-muted);max-width:500px;margin:0 auto 2rem;font-size:0.875rem;font-family:monospace;">${msg}</p>
      <a href="/" class="btn btn-primary">← Back Home</a>
    </div>
  </div>`)
}

// ═══════════════════════════════════════════════════════════════
//  CSS
// ═══════════════════════════════════════════════════════════════

const CSS = `
:root{--gold:#FFD700;--gold-dark:#B8860B;--blue:#0A3D8F;--blue-light:#1565C0;--blue-bright:#2979FF;--cyan:#00E5FF;--dark:#060B18;--dark2:#0D1528;--text:#E2E8F0;--text-muted:#94A3B8;--live:#EF4444;}
*{margin:0;padding:0;box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{font-family:'Inter',sans-serif;background:var(--dark);color:var(--text);min-height:100vh;overflow-x:hidden;}
.orbitron{font-family:'Orbitron',monospace;}
::-webkit-scrollbar{width:5px;}::-webkit-scrollbar-track{background:var(--dark2);}::-webkit-scrollbar-thumb{background:var(--blue-light);border-radius:3px;}
.glass-card{background:rgba(13,21,40,0.85);backdrop-filter:blur(20px);border:1px solid rgba(255,215,0,0.15);border-radius:16px;transition:all .3s;}
.glass-card:hover{border-color:rgba(255,215,0,0.3);transform:translateY(-2px);}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.75rem 1.5rem;border-radius:10px;font-weight:600;font-size:.9rem;cursor:pointer;border:none;text-decoration:none;transition:all .2s ease;font-family:'Inter',sans-serif;}
.btn-gold{background:linear-gradient(135deg,#B8860B,#FFD700);color:#060B18;box-shadow:0 4px 20px rgba(255,215,0,.3);}
.btn-gold:hover{transform:translateY(-2px);box-shadow:0 6px 28px rgba(255,215,0,.5);}
.btn-primary{background:linear-gradient(135deg,#0A3D8F,#2979FF);color:white;box-shadow:0 4px 20px rgba(41,121,255,.3);}
.btn-primary:hover{transform:translateY(-2px);}
.btn-outline{background:transparent;border:1px solid rgba(255,255,255,.1);color:var(--text);}
.btn-outline:hover{border-color:var(--gold);color:var(--gold);}
.btn-danger{background:linear-gradient(135deg,#991B1B,#EF4444);color:white;}
.btn-sm{padding:.45rem .9rem;font-size:.8rem;}
.btn-lg{padding:1rem 2.5rem;font-size:1.05rem;}
.btn-full{width:100%;}
.navbar{position:fixed;top:0;left:0;right:0;z-index:1000;background:rgba(6,11,24,.97);backdrop-filter:blur(20px);border-bottom:1px solid rgba(255,215,0,.2);padding:0 2rem;height:70px;display:flex;align-items:center;justify-content:space-between;}
.nav-logo{font-family:'Orbitron',monospace;font-size:1.15rem;font-weight:900;background:linear-gradient(135deg,#FFD700,#FFA500,#FF6B35);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;text-decoration:none;letter-spacing:1px;}
.nav-links{display:flex;gap:.15rem;align-items:center;}
.nav-link{color:var(--text-muted);text-decoration:none;padding:.5rem .85rem;border-radius:8px;font-size:.875rem;font-weight:500;transition:all .2s;display:flex;align-items:center;gap:.4rem;}
.nav-link:hover,.nav-link.active{color:var(--gold);background:rgba(255,215,0,.1);}
.avatar{background:linear-gradient(135deg,var(--blue-light),var(--blue-bright));border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid var(--gold);cursor:pointer;}
.page-wrapper{padding-top:70px;min-height:100vh;}
.container{max-width:1280px;margin:0 auto;padding:0 1.5rem;}
.badge{display:inline-flex;align-items:center;gap:.3rem;padding:.25rem .65rem;border-radius:50px;font-size:.75rem;font-weight:600;}
.badge-live{background:rgba(239,68,68,.2);color:#EF4444;border:1px solid rgba(239,68,68,.3);}
.badge-upcoming{background:rgba(41,121,255,.2);color:#60A5FA;border:1px solid rgba(41,121,255,.3);}
.badge-completed{background:rgba(16,185,129,.15);color:#10B981;border:1px solid rgba(16,185,129,.3);}
.badge-gold{background:rgba(255,215,0,.15);color:var(--gold);border:1px solid rgba(255,215,0,.3);}
.badge-exact{background:rgba(16,185,129,.2);color:#10B981;border:1px solid rgba(16,185,129,.3);}
.badge-correct{background:rgba(59,130,246,.2);color:#60A5FA;border:1px solid rgba(59,130,246,.3);}
.badge-wrong{background:rgba(239,68,68,.2);color:#EF4444;border:1px solid rgba(239,68,68,.3);}
.form-group{margin-bottom:1.25rem;}
.form-label{display:block;margin-bottom:.5rem;font-size:.85rem;font-weight:500;color:var(--text-muted);}
.form-input{width:100%;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:.75rem 1rem;color:var(--text);font-size:.9rem;transition:all .2s;outline:none;font-family:'Inter',sans-serif;}
.form-input:focus{border-color:var(--gold);background:rgba(255,215,0,.04);}
.form-input::placeholder{color:var(--text-muted);}
.stat-card{background:rgba(13,21,40,.9);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:1.25rem;text-align:center;transition:all .3s;}
.stat-card:hover{border-color:rgba(255,215,0,.3);}
.stat-value{font-family:'Orbitron',monospace;font-size:2rem;font-weight:700;line-height:1;}
.stat-label{font-size:.75rem;color:var(--text-muted);margin-top:.4rem;text-transform:uppercase;letter-spacing:.5px;}
.match-card{background:rgba(13,21,40,.9);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:1.25rem;transition:all .3s;position:relative;overflow:hidden;}
.match-card::before{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,var(--blue-bright),transparent);}
.match-card.live::before{background:linear-gradient(90deg,transparent,#EF4444,transparent);}
.match-card.completed::before{background:linear-gradient(90deg,transparent,#10B981,transparent);}
.match-card:hover{border-color:rgba(255,215,0,.3);transform:translateY(-2px);}
.teams-row{display:flex;align-items:center;justify-content:space-between;gap:.75rem;}
.team{display:flex;flex-direction:column;align-items:center;gap:.35rem;flex:1;}
.team-name{font-size:.85rem;font-weight:600;text-align:center;}
.score-box{display:flex;align-items:center;gap:.5rem;background:rgba(255,255,255,.06);border-radius:12px;padding:.65rem 1.1rem;}
.score-num{font-family:'Orbitron',monospace;font-size:1.8rem;font-weight:900;}
.score-sep{color:var(--text-muted);font-size:1.2rem;}
.section-title{font-family:'Orbitron',monospace;font-size:.95rem;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:1px;}
.grid-2{display:grid;grid-template-columns:repeat(2,1fr);gap:1.5rem;}
.grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:1.5rem;}
.grid-4{display:grid;grid-template-columns:repeat(4,1fr);gap:1rem;}
.grid-auto{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:1rem;}
.lb-table{width:100%;border-collapse:separate;border-spacing:0 .4rem;}
.lb-row{background:rgba(13,21,40,.9);border-radius:12px;transition:all .2s;cursor:pointer;}
.lb-row:hover{background:rgba(13,21,40,1);}
.lb-row td{padding:.9rem .65rem;border-top:1px solid rgba(255,255,255,.06);border-bottom:1px solid rgba(255,255,255,.06);}
.lb-row td:first-child{border-left:1px solid rgba(255,255,255,.06);border-radius:12px 0 0 12px;padding-left:1rem;}
.lb-row td:last-child{border-right:1px solid rgba(255,255,255,.06);border-radius:0 12px 12px 0;padding-right:1rem;}
.lb-row.gold td{border-color:rgba(255,215,0,.25);background:rgba(255,215,0,.05);}
.lb-row.silver td{border-color:rgba(192,192,192,.2);background:rgba(192,192,192,.03);}
.lb-row.bronze td{border-color:rgba(205,127,50,.2);background:rgba(205,127,50,.03);}
.lb-row.me td{border-color:rgba(41,121,255,.3);background:rgba(41,121,255,.06);}
.rank-badge{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:.85rem;font-family:'Orbitron',monospace;}
.rank-1{background:linear-gradient(135deg,#B8860B,#FFD700);color:#060B18;}
.rank-2{background:linear-gradient(135deg,#888,#C0C0C0);color:#060B18;}
.rank-3{background:linear-gradient(135deg,#8B4513,#CD7F32);color:white;}
.rank-n{background:rgba(255,255,255,.1);color:var(--text-muted);}
.progress-bar{background:rgba(255,255,255,.08);border-radius:50px;height:5px;overflow:hidden;}
.progress-fill{height:100%;border-radius:50px;background:linear-gradient(90deg,var(--blue-bright),var(--cyan));transition:width .5s ease;}
.live-dot{display:inline-block;width:7px;height:7px;background:var(--live);border-radius:50%;animation:pulse 1.5s ease-in-out infinite;}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1);}50%{opacity:.5;transform:scale(.8);}}
.countdown{font-family:'Orbitron',monospace;font-size:.85rem;color:var(--cyan);}
.filter-btn{padding:.45rem .9rem;border-radius:50px;border:1px solid rgba(255,255,255,.1);background:transparent;color:var(--text-muted);font-size:.8rem;font-weight:500;cursor:pointer;transition:all .2s;text-decoration:none;display:inline-block;}
.filter-btn.active,.filter-btn:hover{background:rgba(255,215,0,.15);color:var(--gold);border-color:rgba(255,215,0,.3);}
.toast{position:fixed;bottom:2rem;right:2rem;z-index:9999;background:rgba(16,185,129,.95);border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:1rem 1.5rem;color:white;font-weight:600;backdrop-filter:blur(20px);transform:translateX(120%);transition:transform .3s ease;display:flex;align-items:center;gap:.75rem;max-width:320px;}
.toast.show{transform:translateX(0);}
.toast.error{background:rgba(239,68,68,.95);}
.bg-effects{position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden;}
.bg-orb{position:absolute;border-radius:50%;filter:blur(120px);opacity:.07;}
.bg-orb-1{width:600px;height:600px;background:#0A3D8F;top:-200px;left:-100px;}
.bg-orb-2{width:500px;height:500px;background:#FFD700;top:40%;right:-100px;}
.bg-orb-3{width:400px;height:400px;background:#2979FF;bottom:-100px;left:30%;}
.hero-badge{display:inline-flex;align-items:center;gap:.5rem;background:rgba(255,215,0,.1);border:1px solid rgba(255,215,0,.3);border-radius:50px;padding:.4rem 1.2rem;font-size:.8rem;font-weight:600;color:var(--gold);letter-spacing:1px;text-transform:uppercase;margin-bottom:1.5rem;}
.hero-title{font-family:'Orbitron',monospace;font-size:clamp(2rem,5vw,4.5rem);font-weight:900;line-height:1.1;margin-bottom:1.5rem;}
.hero-title .gold{background:linear-gradient(135deg,#FFD700,#FFA500,#FF6B35);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;}
.score-input{width:68px;height:68px;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.15);border-radius:12px;color:white;text-align:center;font-family:'Orbitron',monospace;font-size:1.8rem;font-weight:700;outline:none;transition:all .2s;}
.score-input:focus{border-color:var(--gold);background:rgba(255,215,0,.1);}
.mobile-nav{display:none;position:fixed;bottom:0;left:0;right:0;z-index:999;background:rgba(6,11,24,.98);border-top:1px solid rgba(255,215,0,.2);padding:.4rem;grid-template-columns:repeat(5,1fr);gap:.2rem;}
.mobile-nav-item{display:flex;flex-direction:column;align-items:center;gap:.15rem;padding:.45rem;border-radius:8px;color:var(--text-muted);text-decoration:none;font-size:.6rem;font-weight:500;transition:all .2s;}
.mobile-nav-item.active,.mobile-nav-item:hover{color:var(--gold);background:rgba(255,215,0,.1);}
.mobile-nav-item i{font-size:1.1rem;}
.auth-container{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;background:radial-gradient(ellipse at 20% 50%,rgba(10,61,143,.4) 0%,transparent 50%),linear-gradient(180deg,#060B18,#0D1528);}
.auth-card{width:100%;max-width:420px;background:rgba(13,21,40,.97);border:1px solid rgba(255,215,0,.2);border-radius:24px;padding:2.5rem;backdrop-filter:blur(30px);}
.auth-title{font-family:'Orbitron',monospace;font-size:1.4rem;font-weight:900;color:var(--gold);}
@media(max-width:1024px){.grid-4{grid-template-columns:repeat(2,1fr);}.grid-3{grid-template-columns:repeat(2,1fr);}}
@media(max-width:768px){.navbar{padding:0 1rem;}.nav-links{display:none;}.grid-2,.grid-3,.grid-4{grid-template-columns:1fr;}.mobile-nav{display:grid;}.page-wrapper{padding-bottom:70px;}.container{padding:0 1rem;}.hero-title{font-size:1.8rem;}}
`

const TOAST_JS = `
function showToast(msg,type='success'){
  const t=document.getElementById('toast');const m=document.getElementById('toast-msg');
  m.textContent=msg;t.className='toast'+(type==='error'?' error':'');
  setTimeout(()=>t.classList.add('show'),10);setTimeout(()=>t.classList.remove('show'),3500);
}`

function baseHTML(title: string, content: string, extraHead = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${title} | FIFA 2026 Prediction League</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
${extraHead}
<style>${CSS}</style>
</head>
<body>
<div class="bg-effects"><div class="bg-orb bg-orb-1"></div><div class="bg-orb bg-orb-2"></div><div class="bg-orb bg-orb-3"></div></div>
${content}
<div id="toast" class="toast"><i class="fas fa-check-circle"></i><span id="toast-msg"></span></div>
<script>${TOAST_JS}</script>
</body></html>`
}

function navbar(active = '') {
  const links = [
    ['/dashboard','fa-home','Dashboard'],
    ['/matches','fa-futbol','Matches'],
    ['/leaderboard','fa-trophy','League'],
    ['/profile/u1','fa-user','Profile'],
    ['/admin','fa-cog','Admin'],
  ]
  return `
  <nav class="navbar">
    <a href="/" class="nav-logo">⚽ FIFA 2026</a>
    <div class="nav-links">
      ${links.map(([h,i,l]) => `<a href="${h}" class="nav-link ${active===h?'active':''}"><i class="fas ${i}"></i>${l}</a>`).join('')}
    </div>
    <div style="display:flex;align-items:center;gap:.75rem;">
      <div class="avatar" style="width:38px;height:38px;font-size:.8rem;font-weight:700;">MG</div>
    </div>
  </nav>
  <nav class="mobile-nav">
    ${links.map(([h,i,l]) => `<a href="${h}" class="mobile-nav-item ${active===h?'active':''}"><i class="fas ${i}"></i>${l}</a>`).join('')}
  </nav>`
}

// ═══════════════════════════════════════════════════════════════
//  LANDING PAGE
// ═══════════════════════════════════════════════════════════════

function landingPage(upcoming: NMatch[], ranked: ReturnType<typeof getRankedUsers>) {
  return baseHTML('Welcome', `
  ${navbar('/')}
  <section style="padding-top:70px;min-height:100vh;display:flex;align-items:center;position:relative;overflow:hidden;">
    <div style="position:absolute;inset:0;background:radial-gradient(ellipse 80% 60% at 20% 40%,rgba(10,61,143,.5) 0%,transparent 60%),radial-gradient(ellipse 60% 50% at 80% 60%,rgba(255,215,0,.1) 0%,transparent 50%),linear-gradient(180deg,#060B18 0%,#0D1528 50%,#060B18 100%);z-index:-1;"></div>
    <div style="position:absolute;inset:0;background-image:radial-gradient(circle,rgba(255,215,0,.15) 1px,transparent 1px);background-size:60px 60px;animation:particleFloat 30s linear infinite;z-index:-1;opacity:.4;"></div>
    <div class="container" style="width:100%;padding:3rem 1.5rem;">
      <div class="grid-2" style="align-items:center;gap:3rem;">
        <div>
          <div class="hero-badge"><i class="fas fa-globe"></i> FIFA WORLD CUP 2026 · LIVE NOW</div>
          <h1 class="hero-title">Predict.<br><span class="gold">Compete.</span><br>Conquer.</h1>
          <p style="font-size:1.1rem;color:var(--text-muted);max-width:520px;line-height:1.7;margin-bottom:2.5rem;">
            Your private World Cup prediction league — powered by live match data. Forecast every result, earn points, and dominate the leaderboard.
          </p>
          <div style="display:flex;gap:1rem;flex-wrap:wrap;">
            <a href="/register" class="btn btn-gold btn-lg"><i class="fas fa-rocket"></i> Join the League</a>
            <a href="/dashboard" class="btn btn-outline btn-lg"><i class="fas fa-eye"></i> Live Dashboard</a>
          </div>
          <div style="display:flex;gap:2.5rem;margin-top:3rem;padding-top:2rem;border-top:1px solid rgba(255,255,255,.1);flex-wrap:wrap;">
            ${[['48','Teams'],['104','Matches'],['Live','Scores'],['R32','Now']].map(([v,l])=>`<div><div style="font-family:'Orbitron',monospace;font-size:1.8rem;font-weight:900;background:linear-gradient(135deg,var(--gold),var(--cyan));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;">${v}</div><div style="font-size:.75rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;">${l}</div></div>`).join('')}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:1rem;">
          <div style="text-align:center;margin-bottom:.5rem;">
            <div style="font-size:5rem;filter:drop-shadow(0 0 40px rgba(255,215,0,.6));animation:trophyFloat 3s ease-in-out infinite;">🏆</div>
          </div>
          <div style="font-family:'Orbitron',monospace;font-size:.7rem;color:var(--gold);text-align:center;letter-spacing:2px;margin-bottom:.5rem;">CURRENT STANDINGS</div>
          ${ranked.slice(0,5).map((u,i)=>`
          <div class="glass-card" style="padding:.85rem 1.25rem;display:flex;align-items:center;gap:.85rem;">
            <div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}" style="width:32px;height:32px;font-size:.8rem;">${i+1}</div>
            <div class="avatar" style="width:34px;height:34px;font-size:.7rem;">${u.avatar}</div>
            <div style="flex:1;"><div style="font-weight:600;font-size:.875rem;">${u.name}</div><div style="font-size:.7rem;color:var(--text-muted);">${u.streak>0?'🔥'+u.streak+' streak':'—'}</div></div>
            <div style="font-family:'Orbitron',monospace;font-weight:900;color:var(--gold);font-size:.95rem;">${u.points}</div>
          </div>`).join('')}
          <a href="/leaderboard" style="text-align:center;color:var(--text-muted);font-size:.8rem;text-decoration:none;margin-top:.25rem;">View full leaderboard →</a>
        </div>
      </div>
    </div>
  </section>

  <section style="padding:5rem 0;background:rgba(13,21,40,.6);">
    <div class="container">
      <div style="text-align:center;margin-bottom:3rem;">
        <div class="hero-badge" style="display:inline-flex;margin-bottom:1rem;">UPCOMING MATCHES</div>
        <h2 class="orbitron" style="font-size:1.75rem;font-weight:900;">Live from FIFA 2026</h2>
      </div>
      <div class="grid-auto">
        ${upcoming.map(m => `
        <div class="match-card">
          ${statusBadge(m)}
          <div class="teams-row" style="margin-top:.75rem;margin-bottom:.75rem;">
            <div class="team">${teamImg(m,'home')}<div class="team-name">${m.homeTeam}</div></div>
            <div style="text-align:center;">${scoreDisplay(m)}</div>
            <div class="team">${teamImg(m,'away')}<div class="team-name">${m.awayTeam}</div></div>
          </div>
          <div style="font-size:.75rem;color:var(--text-muted);text-align:center;">${m.stage} · ${m.venue}</div>
          <a href="/predict/${m.id}" class="btn btn-primary btn-sm btn-full" style="margin-top:.85rem;">
            <i class="fas fa-pencil-alt"></i> Predict
          </a>
        </div>`).join('')}
      </div>
    </div>
  </section>

  <section style="padding:5rem 0;text-align:center;">
    <div class="container">
      <div class="glass-card" style="padding:4rem 2rem;border-color:rgba(255,215,0,.25);">
        <div style="font-size:3rem;margin-bottom:1.5rem;">🏆</div>
        <h2 class="orbitron" style="font-size:1.75rem;font-weight:900;margin-bottom:1rem;">Ready to Compete?</h2>
        <p style="color:var(--text-muted);max-width:440px;margin:0 auto 2rem;line-height:1.7;">Invite only. Enter your code and get instant access to live predictions.</p>
        <div style="display:flex;gap:1rem;justify-content:center;flex-wrap:wrap;">
          <a href="/register" class="btn btn-gold btn-lg"><i class="fas fa-key"></i> Use Invite Code</a>
          <a href="/login" class="btn btn-outline btn-lg"><i class="fas fa-sign-in-alt"></i> Sign In</a>
        </div>
      </div>
    </div>
  </section>
  <footer style="padding:2rem;text-align:center;border-top:1px solid rgba(255,255,255,.05);color:var(--text-muted);font-size:.8rem;">
    <div class="orbitron" style="font-size:1rem;font-weight:700;color:var(--gold);margin-bottom:.5rem;">⚽ FIFA 2026 PREDICTION LEAGUE</div>
    <p>Live data powered by <a href="https://worldcup26.ir" target="_blank" style="color:var(--cyan);">worldcup26.ir</a></p>
  </footer>
  <style>@keyframes trophyFloat{0%,100%{transform:translateY(0) rotate(-3deg);}50%{transform:translateY(-16px) rotate(3deg);}}@keyframes particleFloat{from{transform:translateY(0);}to{transform:translateY(-60px);}}</style>
  `)
}

// ═══════════════════════════════════════════════════════════════
//  LOGIN / REGISTER
// ═══════════════════════════════════════════════════════════════

function loginPage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Login | FIFA 2026</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<style>${CSS}</style></head>
<body>
<div class="bg-effects"><div class="bg-orb bg-orb-1"></div><div class="bg-orb bg-orb-2"></div></div>
<div class="auth-container">
  <div class="auth-card">
    <div style="text-align:center;margin-bottom:2rem;">
      <div style="font-size:2.5rem;margin-bottom:.5rem;">⚽</div>
      <div class="auth-title">FIFA 2026</div>
      <div style="font-size:.8rem;color:var(--text-muted);margin-top:.25rem;letter-spacing:2px;text-transform:uppercase;">Prediction League</div>
    </div>
    <h2 style="font-size:1.25rem;font-weight:700;margin-bottom:1.75rem;text-align:center;">Welcome Back</h2>
    <div style="background:rgba(255,215,0,.07);border:1px solid rgba(255,215,0,.2);border-radius:12px;padding:1rem;margin-bottom:1.5rem;font-size:.8rem;color:var(--text-muted);">
      <strong style="color:var(--gold);">Demo:</strong> Use any email from the league (e.g. mithilesh@example.com)
    </div>
    <form onsubmit="handleLogin(event)">
      <div class="form-group"><label class="form-label">Email</label><input type="email" id="email" class="form-input" placeholder="your@email.com" required></div>
      <div class="form-group"><label class="form-label">Password</label><input type="password" id="password" class="form-input" placeholder="••••••••" required></div>
      <button type="submit" class="btn btn-gold btn-full btn-lg" style="margin-top:.5rem;"><i class="fas fa-sign-in-alt"></i> Sign In</button>
    </form>
    <p style="text-align:center;margin-top:1.5rem;font-size:.85rem;color:var(--text-muted);">No account? <a href="/register" style="color:var(--gold);font-weight:600;">Use Invite Code</a></p>
    <p style="text-align:center;margin-top:.75rem;font-size:.8rem;"><a href="/" style="color:var(--text-muted);">← Back</a></p>
  </div>
</div>
<div id="toast" class="toast"><i class="fas fa-check-circle"></i><span id="toast-msg"></span></div>
<script>${TOAST_JS}
async function handleLogin(e){e.preventDefault();const email=document.getElementById('email').value;
  try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'demo'})});
  const d=await r.json();if(d.success){showToast('Welcome back, '+d.user.name+'! 🏆');setTimeout(()=>window.location.href='/dashboard',1200);}else{showToast(d.error||'Not found','error');}}
  catch(err){showToast('Login failed','error');}}</script>
</body></html>`
}

function registerPage() {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Register | FIFA 2026</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<style>${CSS}</style></head>
<body>
<div class="bg-effects"><div class="bg-orb bg-orb-1"></div><div class="bg-orb bg-orb-2"></div></div>
<div class="auth-container">
  <div class="auth-card" style="max-width:460px;">
    <div style="text-align:center;margin-bottom:1.5rem;"><div style="font-size:2.5rem;margin-bottom:.5rem;">🏆</div><div class="auth-title">Join the League</div><div style="font-size:.8rem;color:var(--text-muted);margin-top:.25rem;">Invite only access</div></div>
    <div style="background:rgba(255,215,0,.07);border:1px solid rgba(255,215,0,.2);border-radius:12px;padding:.85rem 1rem;margin-bottom:1.5rem;font-size:.8rem;color:var(--text-muted);">
      <strong style="color:var(--gold);">Demo codes:</strong> WORLD2026 · FIFA2026 · PREDICT26 · GOALS2026
    </div>
    <form onsubmit="handleReg(event)">
      <div class="form-group"><label class="form-label">Invite Code</label><input type="text" id="code" class="form-input" placeholder="YOUR CODE" required style="text-transform:uppercase;letter-spacing:3px;font-family:'Orbitron',monospace;font-weight:700;font-size:1.1rem;text-align:center;"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;">
        <div class="form-group"><label class="form-label">First Name</label><input type="text" id="fname" class="form-input" placeholder="John" required></div>
        <div class="form-group"><label class="form-label">Last Name</label><input type="text" id="lname" class="form-input" placeholder="Doe" required></div>
      </div>
      <div class="form-group"><label class="form-label">Email</label><input type="email" id="email" class="form-input" placeholder="john@example.com" required></div>
      <div class="form-group"><label class="form-label">Password</label><input type="password" id="password" class="form-input" placeholder="Create a strong password" required></div>
      <button type="submit" class="btn btn-gold btn-full btn-lg"><i class="fas fa-rocket"></i> Create Account</button>
    </form>
    <p style="text-align:center;margin-top:1.5rem;font-size:.85rem;color:var(--text-muted);">Have an account? <a href="/login" style="color:var(--gold);font-weight:600;">Sign In</a></p>
  </div>
</div>
<div id="toast" class="toast"><i class="fas fa-check-circle"></i><span id="toast-msg"></span></div>
<script>${TOAST_JS}
document.getElementById('code').addEventListener('input',function(){this.value=this.value.toUpperCase();});
async function handleReg(e){e.preventDefault();const code=document.getElementById('code').value.toUpperCase();
  try{const r=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({inviteCode:code})});
  const d=await r.json();if(d.success){showToast('Account created! Welcome to the league! 🏆');setTimeout(()=>window.location.href='/dashboard',1500);}else{showToast(d.error||'Invalid code','error');}}
  catch(err){showToast('Registration failed','error');}}</script>
</body></html>`
}

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD
// ═══════════════════════════════════════════════════════════════

type RankedUser = ReturnType<typeof getRankedUsers>[0]

function dashboardPage(user: RankedUser, today: NMatch[], live: NMatch[], recent: NMatch[], topRanked: RankedUser[], userPreds: Prediction[]) {
  const pending = today.filter(m => m.status === 'upcoming')
  const todayPoints = userPreds.reduce((s, p) => s + (p.pointsEarned || 0), 0)
  const todayCorrect = userPreds.filter(p => p.status === 'exact' || p.status === 'correct').length

  return baseHTML('Dashboard', `
  ${navbar('/dashboard')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;">

      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2rem;flex-wrap:wrap;gap:1rem;">
        <div style="display:flex;align-items:center;gap:1rem;">
          <div class="avatar" style="width:52px;height:52px;font-size:1rem;font-weight:800;">${user.avatar}</div>
          <div>
            <h1 style="font-size:1.4rem;font-weight:800;">Welcome back, ${user.name.split(' ')[0]} 👋</h1>
            <div style="color:var(--text-muted);font-size:.85rem;display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;">
              <span>Rank #${user.rank}</span>
              <span style="color:rgba(255,255,255,.2)">|</span>
              <span style="color:var(--gold);">${user.points} pts</span>
              <span style="color:rgba(255,255,255,.2)">|</span>
              <span style="color:#10B981;">🔥 ${user.streak} streak</span>
            </div>
          </div>
        </div>
        <div style="display:flex;gap:.75rem;align-items:center;">
          ${pending.length > 0 ? `<div style="background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.3);border-radius:10px;padding:.5rem 1rem;font-size:.85rem;color:#EF4444;font-weight:600;"><i class="fas fa-exclamation-circle"></i> ${pending.length} predictions open</div>` : ''}
          <a href="/matches" class="btn btn-gold btn-sm"><i class="fas fa-futbol"></i> Predict Now</a>
        </div>
      </div>

      <!-- Stats -->
      <div class="grid-4" style="margin-bottom:2rem;">
        ${[['⭐','Total Points',user.points+'','var(--gold)'],['🎯','Exact Scores',user.correctScores+'','#10B981'],['🔥','Win Streak',user.streak+'','#F59E0B'],['📊','Accuracy',user.accuracy+'%','#60A5FA']].map(([i,l,v,c])=>`
        <div class="stat-card"><div style="font-size:1.75rem;margin-bottom:.5rem;">${i}</div><div class="stat-value" style="color:${c};">${v}</div><div class="stat-label">${l}</div></div>`).join('')}
      </div>

      <div class="grid-2" style="gap:2rem;margin-bottom:2rem;">
        <!-- Matches Column -->
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.25rem;">
            <h2 class="section-title">⚽ Today's Matches</h2>
            <a href="/matches" style="color:var(--text-muted);font-size:.8rem;text-decoration:none;">All Matches →</a>
          </div>
          <div style="display:flex;flex-direction:column;gap:.75rem;">
            ${live.map(m => `
            <div class="match-card live" style="border-color:rgba(239,68,68,.3);background:rgba(239,68,68,.04);">
              <div style="display:flex;justify-content:space-between;margin-bottom:.75rem;">
                ${statusBadge(m)}
                <span style="font-size:.75rem;color:var(--text-muted);">${m.stage}</span>
              </div>
              <div class="teams-row">
                <div class="team">${teamImg(m,'home')}<div class="team-name">${m.homeTeam}</div></div>
                ${scoreDisplay(m)}
                <div class="team">${teamImg(m,'away')}<div class="team-name">${m.awayTeam}</div></div>
              </div>
              ${m.homeScorers.length || m.awayScorers.length ? `<div style="font-size:.75rem;color:var(--text-muted);margin-top:.6rem;text-align:center;">⚽ ${[...m.homeScorers,...m.awayScorers].join(' · ')}</div>` : ''}
            </div>`).join('')}

            ${pending.map(m => {
              const pred = userPreds.find(p => p.matchId === m.id)
              return `
              <div class="match-card">
                <div style="display:flex;justify-content:space-between;margin-bottom:.75rem;">
                  ${statusBadge(m)}
                  <span class="countdown" id="cd-${m.id}" data-time="${m.kickoff}">--:--:--</span>
                </div>
                <div class="teams-row">
                  <div class="team">${teamImg(m,'home')}<div class="team-name">${m.homeTeam}</div></div>
                  <div style="text-align:center;"><div style="font-size:.7rem;color:var(--text-muted);margin-bottom:.25rem;">Kickoff</div><div style="background:rgba(255,255,255,.08);border-radius:8px;padding:.4rem .75rem;font-family:'Orbitron',monospace;font-size:.95rem;font-weight:700;">${fmtTime(m.kickoff)}</div></div>
                  <div class="team">${teamImg(m,'away')}<div class="team-name">${m.awayTeam}</div></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:.85rem;padding-top:.85rem;border-top:1px solid rgba(255,255,255,.07);">
                  ${pred ? `<span class="badge badge-gold">✓ ${pred.homeScore}–${pred.awayScore}</span>` : `<span class="badge" style="background:rgba(239,68,68,.1);color:#EF4444;border:1px solid rgba(239,68,68,.25);">⏰ Not predicted</span>`}
                  <a href="/predict/${m.id}" class="btn btn-primary btn-sm">${pred ? '<i class="fas fa-edit"></i> Edit' : '<i class="fas fa-plus"></i> Predict'}</a>
                </div>
              </div>`
            }).join('')}

            ${recent.map(m => {
              const pred = userPreds.find(p => p.matchId === m.id)
              const statusColor = pred?.status === 'exact' ? '#10B981' : pred?.status === 'correct' ? '#60A5FA' : pred?.status === 'wrong' ? '#EF4444' : 'var(--text-muted)'
              const statusLabel = pred?.status === 'exact' ? '🎯 Exact! +10' : pred?.status === 'correct' ? '✅ Winner +3' : pred?.status === 'wrong' ? '❌ Wrong −2' : 'No prediction'
              return `
              <div class="match-card completed">
                <div style="display:flex;justify-content:space-between;margin-bottom:.75rem;">${statusBadge(m)}<span style="font-size:.75rem;color:var(--text-muted);">${m.stage}</span></div>
                <div class="teams-row">
                  <div class="team">${teamImg(m,'home')}<div class="team-name">${m.homeTeam}</div></div>
                  ${scoreDisplay(m)}
                  <div class="team">${teamImg(m,'away')}<div class="team-name">${m.awayTeam}</div></div>
                </div>
                <div style="margin-top:.7rem;font-size:.8rem;color:${statusColor};text-align:center;">${statusLabel}</div>
              </div>`
            }).join('')}

            ${today.length === 0 && live.length === 0 ? `
            <div class="glass-card" style="padding:2rem;text-align:center;">
              <div style="font-size:2rem;margin-bottom:.75rem;">📅</div>
              <div style="font-weight:600;margin-bottom:.5rem;">No matches today</div>
              <div style="color:var(--text-muted);font-size:.85rem;">Check the Match Centre for upcoming fixtures</div>
              <a href="/matches" class="btn btn-primary btn-sm" style="margin-top:1rem;">View All Matches</a>
            </div>` : ''}
          </div>
        </div>

        <!-- Right Column -->
        <div style="display:flex;flex-direction:column;gap:1.5rem;">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:1.25rem;">
              <h2 class="section-title">🏆 Live Rankings</h2>
              <a href="/leaderboard" style="color:var(--text-muted);font-size:.8rem;text-decoration:none;">Full Table →</a>
            </div>
            <div style="display:flex;flex-direction:column;gap:.5rem;">
              ${topRanked.map((u,i) => `
              <div style="display:flex;align-items:center;gap:.75rem;padding:.75rem 1rem;background:rgba(13,21,40,${u.id==='u1'?'1':'.8'});border:1px solid ${u.id==='u1'?'rgba(41,121,255,.3)':'rgba(255,255,255,.06)'};border-radius:12px;transition:all .2s;" onclick="window.location='/profile/${u.id}'" style="cursor:pointer;">
                <div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}" style="width:30px;height:30px;font-size:.75rem;">${i+1}</div>
                <div class="avatar" style="width:32px;height:32px;font-size:.7rem;">${u.avatar}</div>
                <div style="flex:1;"><div style="font-size:.875rem;font-weight:600;">${u.name} ${u.id==='u1'?'<span style="color:var(--cyan);font-size:.7rem;">(You)</span>':''}</div><div style="font-size:.7rem;color:var(--text-muted);">${u.streak>0?'🔥'+u.streak:''} ${u.correctScores} exact scores</div></div>
                <div style="text-align:right;"><div style="font-family:'Orbitron',monospace;font-weight:900;font-size:.9rem;color:var(--gold);">${u.points}</div><div style="font-size:.65rem;color:${u.rank<u.prevRank?'#10B981':u.rank>u.prevRank?'#EF4444':'var(--text-muted)'};">${u.rank<u.prevRank?'▲':u.rank>u.prevRank?'▼':'—'}</div></div>
              </div>`).join('')}
            </div>
          </div>

          <!-- Today summary -->
          <div class="glass-card" style="padding:1.5rem;">
            <h3 class="section-title" style="margin-bottom:1rem;font-size:.85rem;">📈 Today's Summary</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:.85rem;text-align:center;">
              ${[['Points','+'+(todayPoints||0),'#10B981'],['Predicted',userPreds.length+'/'+today.length,'var(--gold)'],['Correct',todayCorrect+'','#60A5FA'],['Pending',pending.length+'','#F59E0B']].map(([l,v,c])=>`
              <div style="background:rgba(255,255,255,.04);border-radius:10px;padding:.75rem;">
                <div style="font-family:'Orbitron',monospace;font-size:1.3rem;font-weight:900;color:${c};">${v}</div>
                <div style="font-size:.7rem;color:var(--text-muted);margin-top:.2rem;">${l}</div>
              </div>`).join('')}
            </div>
            <div style="margin-top:1rem;">
              <div style="display:flex;justify-content:space-between;font-size:.75rem;color:var(--text-muted);margin-bottom:.4rem;"><span>Prediction Progress</span><span>${today.length>0?Math.round((userPreds.length/today.length)*100):0}%</span></div>
              <div class="progress-bar"><div class="progress-fill" style="width:${today.length>0?Math.round((userPreds.length/today.length)*100):0}%;"></div></div>
            </div>
          </div>

          <!-- Live API badge -->
          <div class="glass-card" style="padding:1.25rem;border-color:rgba(0,229,255,.2);background:rgba(0,229,255,.03);">
            <div style="display:flex;align-items:center;gap:.75rem;">
              <span class="live-dot" style="background:var(--cyan);"></span>
              <div><div style="font-size:.8rem;font-weight:600;color:var(--cyan);">LIVE DATA CONNECTED</div><div style="font-size:.75rem;color:var(--text-muted);">worldcup26.ir · Auto-refreshes every 60s</div></div>
              <button onclick="location.reload()" style="margin-left:auto;background:rgba(0,229,255,.1);border:1px solid rgba(0,229,255,.2);border-radius:8px;padding:.35rem .7rem;color:var(--cyan);cursor:pointer;font-size:.75rem;"><i class="fas fa-sync-alt"></i></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script>
  function updateCountdowns(){
    document.querySelectorAll('[data-time]').forEach(el=>{
      const diff=new Date(el.dataset.time).getTime()-Date.now();
      if(diff<=0){el.innerHTML='<span style="color:var(--live)">Started</span>';return;}
      const h=Math.floor(diff/3600000),m=Math.floor((diff%3600000)/60000),s=Math.floor((diff%60000)/1000);
      el.textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
    });
  }
  updateCountdowns();setInterval(updateCountdowns,1000);
  // Auto-refresh live data every 60s
  setTimeout(()=>location.reload(),60000);
  </script>`)
}

// ═══════════════════════════════════════════════════════════════
//  MATCH CENTRE
// ═══════════════════════════════════════════════════════════════

function matchCentrePage(all: NMatch[]) {
  const live      = all.filter(m => m.status === 'live')
  const upcoming  = all.filter(m => m.status === 'upcoming')
  const completed = all.filter(m => m.status === 'completed')

  const section = (title: string, matches: NMatch[]) => matches.length === 0 ? '' : `
  <div style="margin-bottom:2rem;">
    <h2 class="section-title" style="margin-bottom:1rem;">${title}</h2>
    <div class="grid-auto">
      ${matches.map(m => `
      <div class="match-card ${m.status}">
        <div style="display:flex;justify-content:space-between;margin-bottom:.85rem;">${statusBadge(m)}<span style="font-size:.75rem;color:var(--text-muted);">${m.group !== 'FINAL' && m.group.length < 4 ? 'Group '+m.group : m.stage}</span></div>
        <div class="teams-row" style="margin-bottom:.75rem;">
          <div class="team">${teamImg(m,'home')}<div class="team-name" style="font-size:.9rem;font-weight:700;">${m.homeTeam}</div></div>
          <div style="text-align:center;">${scoreDisplay(m)}</div>
          <div class="team">${teamImg(m,'away')}<div class="team-name" style="font-size:.9rem;font-weight:700;">${m.awayTeam}</div></div>
        </div>
        ${m.homeScorers.length||m.awayScorers.length?`<div style="font-size:.72rem;color:var(--text-muted);margin-bottom:.6rem;text-align:center;">⚽ ${[...m.homeScorers,...m.awayScorers].join(' · ')}</div>`:''}
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:.65rem;border-top:1px solid rgba(255,255,255,.07);">
          <span style="font-size:.72rem;color:var(--text-muted);"><i class="fas fa-map-marker-alt"></i> ${m.venue}${m.city?', '+m.city:''}</span>
          ${m.status==='upcoming'?`<a href="/predict/${m.id}" class="btn btn-primary btn-sm"><i class="fas fa-pencil-alt"></i> Predict</a>`:''}
        </div>
        ${m.status==='upcoming'?`<div style="font-size:.75rem;color:var(--cyan);text-align:center;margin-top:.5rem;" class="countdown" data-time="${m.kickoff}">--:--:--</div>`:''}
      </div>`).join('')}
    </div>
  </div>`

  return baseHTML('Match Centre', `
  ${navbar('/matches')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2rem;flex-wrap:wrap;gap:1rem;">
        <div>
          <h1 class="orbitron" style="font-size:1.75rem;font-weight:900;color:var(--gold);">⚽ Match Centre</h1>
          <p style="color:var(--text-muted);font-size:.875rem;margin-top:.25rem;">FIFA World Cup 2026 · ${all.length} matches · Live Data</p>
        </div>
        <div style="display:flex;gap:.75rem;align-items:center;">
          ${live.length>0?`<span class="badge badge-live"><span class="live-dot"></span>${live.length} Live</span>`:''}
          <span style="font-size:.8rem;color:var(--text-muted);">${upcoming.length} upcoming · ${completed.length} completed</span>
          <button onclick="location.reload()" class="btn btn-outline btn-sm"><i class="fas fa-sync-alt"></i> Refresh</button>
        </div>
      </div>
      ${section('<span class="live-dot"></span> Live Now', live)}
      ${section('📅 Upcoming', upcoming)}
      ${section('✅ Completed', completed)}
    </div>
  </div>
  <script>
  function updateCountdowns(){
    document.querySelectorAll('[data-time]').forEach(el=>{
      const diff=new Date(el.dataset.time).getTime()-Date.now();
      if(diff<=0){el.textContent='Started';el.style.color='var(--live)';return;}
      const h=Math.floor(diff/3600000),m=Math.floor((diff%3600000)/60000),s=Math.floor((diff%60000)/1000);
      el.textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
    });
  }
  updateCountdowns();setInterval(updateCountdowns,1000);
  setTimeout(()=>location.reload(),60000);
  </script>`)
}

// ═══════════════════════════════════════════════════════════════
//  PREDICTION PAGE
// ═══════════════════════════════════════════════════════════════

function predictionPage(match: NMatch, existing?: Prediction) {
  const locked = match.status !== 'upcoming'

  return baseHTML(`Predict: ${match.homeTeam} vs ${match.awayTeam}`, `
  ${navbar('/matches')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;max-width:680px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:2rem;">
        <a href="/matches" style="color:var(--text-muted);font-size:.875rem;text-decoration:none;display:inline-flex;align-items:center;gap:.4rem;margin-bottom:1.25rem;"><i class="fas fa-arrow-left"></i> Back to Matches</a>
        <div style="margin-bottom:.75rem;">${statusBadge(match)}</div>
        <h1 class="orbitron" style="font-size:1.4rem;font-weight:900;margin-bottom:.5rem;">${match.homeTeam} vs ${match.awayTeam}</h1>
        <p style="color:var(--text-muted);font-size:.875rem;">${match.stage} · ${fmtDate(match.kickoff)} · ${fmtTime(match.kickoff)} · ${match.venue}</p>
        ${!locked ? `<div style="margin-top:1rem;font-size:.85rem;color:var(--cyan);">⏰ Closes in: <span class="countdown" id="pred-cd" data-time="${match.kickoff}">--:--:--</span></div>` : ''}
      </div>

      <!-- Teams -->
      <div class="glass-card" style="padding:2rem;margin-bottom:1.25rem;">
        <div class="teams-row">
          <div class="team" style="gap:.75rem;">${teamImg(match,'home')}<div style="font-size:1.1rem;font-weight:800;">${match.homeTeam}</div><div style="font-size:.75rem;color:var(--text-muted);">Home</div></div>
          <div style="text-align:center;">
            ${match.status!=='upcoming' ? scoreDisplay(match) : `<div class="orbitron" style="font-size:1.5rem;font-weight:900;color:var(--text-muted);">VS</div>`}
            <div style="font-size:.75rem;color:var(--text-muted);margin-top:.5rem;">${match.group.length<4?'Group '+match.group:match.stage}</div>
          </div>
          <div class="team" style="gap:.75rem;">${teamImg(match,'away')}<div style="font-size:1.1rem;font-weight:800;">${match.awayTeam}</div><div style="font-size:.75rem;color:var(--text-muted);">Away</div></div>
        </div>
        ${match.homeScorers.length||match.awayScorers.length?`<div style="margin-top:1rem;padding-top:.85rem;border-top:1px solid rgba(255,255,255,.07);font-size:.8rem;color:var(--text-muted);text-align:center;">⚽ ${[...match.homeScorers,...match.awayScorers].join(' · ')}</div>`:''}
      </div>

      ${!locked ? `
      <form onsubmit="submitPred(event)">
        <!-- Score -->
        <div class="glass-card" style="padding:1.75rem;margin-bottom:1.25rem;">
          <h3 style="font-size:1rem;font-weight:700;margin-bottom:1.25rem;display:flex;align-items:center;gap:.5rem;">⚽ Predict the Score <span class="badge badge-gold" style="font-size:.7rem;">+10 exact</span></h3>
          <div style="display:flex;align-items:center;justify-content:center;gap:1.5rem;">
            <div style="text-align:center;">
              <div style="font-size:.75rem;color:var(--text-muted);margin-bottom:.5rem;">${match.homeTeam}</div>
              <input type="number" id="hs" class="score-input" min="0" max="20" value="${existing?.homeScore ?? 0}" required>
            </div>
            <div class="orbitron" style="font-size:2rem;font-weight:700;color:var(--text-muted);">:</div>
            <div style="text-align:center;">
              <div style="font-size:.75rem;color:var(--text-muted);margin-bottom:.5rem;">${match.awayTeam}</div>
              <input type="number" id="as" class="score-input" min="0" max="20" value="${existing?.awayScore ?? 0}" required>
            </div>
          </div>
          <div style="text-align:center;margin-top:1rem;font-size:.875rem;color:var(--text-muted);">Your prediction: <span id="pred-display" style="color:var(--gold);font-family:'Orbitron',monospace;font-weight:700;">${existing?.homeScore ?? 0} – ${existing?.awayScore ?? 0}</span></div>
        </div>

        <!-- Winner -->
        <div class="glass-card" style="padding:1.75rem;margin-bottom:1.25rem;">
          <h3 style="font-size:1rem;font-weight:700;margin-bottom:1.25rem;display:flex;align-items:center;gap:.5rem;">🏆 Match Winner <span class="badge badge-correct" style="font-size:.7rem;">+3 pts</span></h3>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.75rem;" id="winner-opts">
            ${[['home',match.homeFlag,match.homeTeam],['draw','🤝','Draw'],['away',match.awayFlag,match.awayTeam]].map(([v,f,l])=>`
            <div class="winner-opt" data-v="${v}" onclick="selWinner('${v}')" style="text-align:center;padding:1rem;background:rgba(255,255,255,.05);border:2px solid rgba(255,255,255,.1);border-radius:14px;cursor:pointer;transition:all .2s;">
              ${f.startsWith('http')?`<img src="${f}" style="width:36px;height:26px;object-fit:contain;border-radius:3px;margin-bottom:.4rem;" onerror="this.outerHTML='<span style=font-size:1.5rem>🏳️</span>'">`:`<div style="font-size:1.6rem;margin-bottom:.4rem;">${f}</div>`}
              <div style="font-size:.8rem;font-weight:600;">${l}</div>
            </div>`).join('')}
          </div>
        </div>

        <!-- Bonus -->
        <div class="glass-card" style="padding:1.75rem;margin-bottom:1.25rem;">
          <h3 style="font-size:1rem;font-weight:700;margin-bottom:.25rem;">⭐ Bonus Predictions <span class="badge badge-gold" style="font-size:.7rem;">Optional</span></h3>
          <p style="color:var(--text-muted);font-size:.8rem;margin-bottom:1.25rem;">Earn extra points!</p>
          <div class="form-group" style="margin-bottom:.85rem;">
            <label class="form-label" style="display:flex;justify-content:space-between;"><span>⚽ First Goal Scorer</span><span class="badge badge-gold">+5 pts</span></label>
            <input type="text" id="scorer" class="form-input" placeholder="e.g. Kylian Mbappé" value="${existing?.firstScorer||''}">
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" style="display:flex;justify-content:space-between;"><span>🌟 Player of Match</span><span class="badge badge-correct">+2 pts</span></label>
            <input type="text" id="potm" class="form-input" placeholder="e.g. Vinicius Jr" value="${existing?.potm||''}">
          </div>
        </div>

        <!-- Scoring ref -->
        <div style="background:rgba(41,121,255,.07);border:1px solid rgba(41,121,255,.15);border-radius:14px;padding:1rem;margin-bottom:1.5rem;">
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;font-size:.75rem;text-align:center;">
            <div><span style="color:#10B981;font-weight:700;font-size:1rem;">+10</span><div style="color:var(--text-muted);">Exact Score</div></div>
            <div><span style="color:#60A5FA;font-weight:700;font-size:1rem;">+3</span><div style="color:var(--text-muted);">Correct Winner</div></div>
            <div><span style="color:#EF4444;font-weight:700;font-size:1rem;">-2</span><div style="color:var(--text-muted);">Wrong</div></div>
          </div>
        </div>

        <button type="submit" class="btn btn-gold btn-full btn-lg"><i class="fas fa-check-circle"></i> Lock In Prediction</button>
        <p style="text-align:center;font-size:.75rem;color:var(--text-muted);margin-top:.75rem;"><i class="fas fa-lock"></i> Locks automatically at kickoff</p>
      </form>
      ` : `
      <div class="glass-card" style="padding:2rem;text-align:center;border-color:rgba(239,68,68,.3);">
        <div style="font-size:3rem;margin-bottom:1rem;">🔒</div>
        <h3 style="font-size:1.2rem;font-weight:700;margin-bottom:.5rem;">Predictions Locked</h3>
        <p style="color:var(--text-muted);">This match has already started — no more predictions accepted.</p>
        ${match.homeScore!==null?`<div style="margin-top:1.5rem;font-family:'Orbitron',monospace;font-size:2rem;font-weight:900;color:var(--gold);">${match.homeScore} – ${match.awayScore}</div><div style="color:var(--text-muted);margin-top:.5rem;">${match.status==='live'?`LIVE ${match.minute||''}′`:'Full Time'}</div>`:``}
        <a href="/matches" class="btn btn-primary" style="margin-top:1.5rem;"><i class="fas fa-arrow-left"></i> Back to Matches</a>
      </div>
      `}
    </div>
  </div>
  <script>
  let selectedWinner='${existing?.winner||'home'}';
  function selWinner(v){selectedWinner=v;document.querySelectorAll('.winner-opt').forEach(el=>{el.style.borderColor='rgba(255,255,255,.1)';el.style.background='rgba(255,255,255,.05)';});const s=document.querySelector('[data-v="'+v+'"]');if(s){s.style.borderColor='rgba(255,215,0,.4)';s.style.background='rgba(255,215,0,.08)';}}
  selWinner(selectedWinner);
  function updDisp(){const h=document.getElementById('hs')?.value||'0';const a=document.getElementById('as')?.value||'0';const el=document.getElementById('pred-display');if(el)el.textContent=h+' – '+a;}
  document.getElementById('hs')?.addEventListener('input',updDisp);document.getElementById('as')?.addEventListener('input',updDisp);
  async function submitPred(e){
    e.preventDefault();const btn=e.target.querySelector('button[type=submit]');btn.disabled=true;btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Saving…';
    const data={matchId:'${match.id}',homeScore:document.getElementById('hs').value,awayScore:document.getElementById('as').value,winner:selectedWinner,firstScorer:document.getElementById('scorer')?.value,potm:document.getElementById('potm')?.value};
    try{const r=await fetch('/api/predict',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();
    if(d.success){showToast('Prediction locked! 🎯 Good luck!');setTimeout(()=>window.location.href='/dashboard',1500);}else{showToast(d.error||'Error saving','error');}}catch(err){showToast('Network error','error');}
    btn.disabled=false;btn.innerHTML='<i class="fas fa-check-circle"></i> Lock In Prediction';}
  function updCD(){const el=document.getElementById('pred-cd');if(!el)return;const diff=new Date(el.dataset.time).getTime()-Date.now();if(diff<=0){el.textContent='LOCKED';el.style.color='var(--live)';return;}const h=Math.floor(diff/3600000),m=Math.floor((diff%3600000)/60000),s=Math.floor((diff%60000)/1000);el.textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}
  updCD();setInterval(updCD,1000);
  </script>`)
}

// ═══════════════════════════════════════════════════════════════
//  LEADERBOARD
// ═══════════════════════════════════════════════════════════════

function leaderboardPage(ranked: RankedUser[], filter: string) {
  const filters = [['overall','🌍 Overall'],['today','📅 Today'],['round','🔄 This Round'],['group','🏟️ Group Stage'],['knockout','⚡ Knockouts'],['weekly','📆 This Week']]

  return baseHTML('Leaderboard', `
  ${navbar('/leaderboard')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2rem;flex-wrap:wrap;gap:1rem;">
        <div><h1 class="orbitron" style="font-size:1.75rem;font-weight:900;color:var(--gold);">🏆 Leaderboard</h1><p style="color:var(--text-muted);font-size:.875rem;margin-top:.25rem;">Live rankings · FIFA World Cup 2026</p></div>
        <span class="badge badge-live"><span class="live-dot"></span>Live</span>
      </div>

      <!-- Podium -->
      <div style="display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:1rem;margin-bottom:2.5rem;align-items:end;max-width:580px;margin-left:auto;margin-right:auto;">
        ${ranked[1] ? `<div style="text-align:center;padding:1.5rem 1rem;background:linear-gradient(180deg,rgba(192,192,192,.08),transparent);border:1px solid rgba(192,192,192,.2);border-radius:16px 16px 0 0;">
          <div class="avatar" style="width:50px;height:50px;margin:0 auto;font-size:.95rem;border-color:silver;">${ranked[1].avatar}</div>
          <div style="font-size:1.4rem;margin:.5rem 0;">🥈</div><div style="font-weight:700;font-size:.9rem;">${ranked[1].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace;font-size:1.2rem;font-weight:900;color:silver;">${ranked[1].points}</div>
        </div>` : ''}
        ${ranked[0] ? `<div style="text-align:center;padding:2rem 1rem;background:linear-gradient(180deg,rgba(255,215,0,.12),transparent);border:1px solid rgba(255,215,0,.3);border-radius:16px 16px 0 0;position:relative;">
          <div style="position:absolute;top:-12px;left:50%;transform:translateX(-50%);font-size:1.4rem;">👑</div>
          <div class="avatar" style="width:60px;height:60px;margin:0 auto;font-size:1rem;border-color:var(--gold);border-width:3px;">${ranked[0].avatar}</div>
          <div style="font-size:1.7rem;margin:.5rem 0;">🥇</div><div style="font-weight:700;font-size:.95rem;">${ranked[0].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace;font-size:1.5rem;font-weight:900;color:var(--gold);">${ranked[0].points}</div>
        </div>` : ''}
        ${ranked[2] ? `<div style="text-align:center;padding:1.25rem 1rem;background:linear-gradient(180deg,rgba(205,127,50,.08),transparent);border:1px solid rgba(205,127,50,.2);border-radius:16px 16px 0 0;">
          <div class="avatar" style="width:46px;height:46px;margin:0 auto;font-size:.9rem;border-color:#CD7F32;">${ranked[2].avatar}</div>
          <div style="font-size:1.3rem;margin:.5rem 0;">🥉</div><div style="font-weight:700;font-size:.85rem;">${ranked[2].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace;font-size:1.1rem;font-weight:900;color:#CD7F32;">${ranked[2].points}</div>
        </div>` : ''}
      </div>

      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:1.5rem;">
        ${filters.map(([k,l])=>`<a href="/leaderboard?filter=${k}" class="filter-btn ${filter===k?'active':''}">${l}</a>`).join('')}
      </div>

      <div style="overflow-x:auto;">
        <table class="lb-table">
          <thead><tr>${['#','Player','Points','Exact','Winners','Wrong','Streak','Acc%','▲▼',''].map(h=>`<th style="padding:.5rem .65rem;text-align:left;font-size:.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;">${h}</th>`).join('')}</tr></thead>
          <tbody>
            ${ranked.map((u,i)=>{
              const rc = i===0?'gold':i===1?'silver':i===2?'bronze':u.id==='u1'?'me':''
              const move = u.rank<u.prevRank?`<span style="color:#10B981;">▲${u.prevRank-u.rank}</span>`:u.rank>u.prevRank?`<span style="color:#EF4444;">▼${u.rank-u.prevRank}</span>`:`<span style="color:var(--text-muted);">—</span>`
              return `
              <tr class="lb-row ${rc}" onclick="window.location='/profile/${u.id}'" style="cursor:pointer;">
                <td><div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}">${i+1}</div></td>
                <td><div style="display:flex;align-items:center;gap:.65rem;"><div class="avatar" style="width:34px;height:34px;font-size:.7rem;">${u.avatar}</div><div><div style="font-weight:600;font-size:.85rem;">${u.name} ${u.id==='u1'?'<span style="color:var(--cyan);font-size:.7rem;">(You)</span>':''}</div><div style="font-size:.7rem;color:var(--text-muted);">${u.badges.slice(0,3).join(' ')}</div></div></div></td>
                <td><span style="font-family:'Orbitron',monospace;font-weight:900;font-size:.95rem;color:var(--gold);">${u.points}</span></td>
                <td><span style="color:#10B981;font-weight:700;">${u.correctScores}</span></td>
                <td><span style="color:#60A5FA;font-weight:700;">${u.correctWinners}</span></td>
                <td><span style="color:#EF4444;font-weight:700;">${u.wrongPredictions}</span></td>
                <td>${u.streak>0?`<span style="color:#F59E0B;">🔥${u.streak}</span>`:'💤'}</td>
                <td><div style="display:flex;align-items:center;gap:.4rem;min-width:75px;"><div class="progress-bar" style="flex:1;"><div class="progress-fill" style="width:${u.accuracy}%;"></div></div><span style="font-size:.72rem;color:var(--text-muted);">${u.accuracy}%</span></div></td>
                <td>${move}</td>
                <td><a href="/predict/76" class="btn btn-outline btn-sm" onclick="event.stopPropagation()">Predict</a></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>`)
}

// ═══════════════════════════════════════════════════════════════
//  PROFILE
// ═══════════════════════════════════════════════════════════════

function profilePage(user: RankedUser, userPreds: Prediction[], recentMatches: NMatch[]) {
  const exact   = userPreds.filter(p => p.status === 'exact').length
  const correct = userPreds.filter(p => p.status === 'correct').length
  const wrong   = userPreds.filter(p => p.status === 'wrong').length

  return baseHTML(user.name+' Profile', `
  ${navbar('/profile/u1')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;">
      <!-- Header -->
      <div class="glass-card" style="padding:2rem;margin-bottom:2rem;position:relative;overflow:hidden;">
        <div style="position:absolute;inset:0;background:linear-gradient(135deg,rgba(10,61,143,.3),rgba(255,215,0,.04));pointer-events:none;"></div>
        <div style="position:relative;display:flex;gap:2rem;flex-wrap:wrap;align-items:center;">
          <div style="text-align:center;"><div class="avatar" style="width:78px;height:78px;font-size:1.4rem;margin:0 auto 0.75rem;border-width:3px;">${user.avatar}</div><div style="font-family:'Orbitron',monospace;font-size:.7rem;color:var(--gold);">RANK #${user.rank}</div></div>
          <div style="flex:1;">
            <h1 style="font-size:1.75rem;font-weight:800;margin-bottom:.25rem;">${user.name}</h1>
            <div style="color:var(--text-muted);font-size:.875rem;margin-bottom:.75rem;">${user.email}</div>
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;">${user.badges.map(b=>`<span style="font-size:1.5rem;">${b}</span>`).join('')}</div>
            <div style="margin-top:.75rem;color:var(--text-muted);font-size:.8rem;">Joined ${new Date(user.joined).toLocaleDateString('en-US',{month:'long',year:'numeric'})}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:.75rem;text-align:center;">
            ${[['Points',user.points,'var(--gold)'],['Accuracy',user.accuracy+'%','#10B981'],['Exact',user.correctScores,'#60A5FA'],['Streak','🔥'+user.streak,'#F59E0B']].map(([l,v,c])=>`<div style="background:rgba(255,255,255,.05);border-radius:12px;padding:.85rem;"><div style="font-family:'Orbitron',monospace;font-size:1.3rem;font-weight:900;color:${c};">${v}</div><div style="font-size:.7rem;color:var(--text-muted);margin-top:.2rem;">${l}</div></div>`).join('')}
          </div>
        </div>
      </div>

      <div class="grid-2" style="gap:2rem;">
        <div>
          <h2 class="section-title" style="margin-bottom:1rem;">📊 Prediction Breakdown</h2>
          <div class="glass-card" style="padding:1.5rem;">
            ${[[`🎯 Exact Scores (${exact}×)`,exact*10,'#10B981',exact],[`✅ Correct Winners (${correct}×)`,correct*3,'#60A5FA',correct],[`❌ Wrong (${wrong}×)`,wrong*-2,'#EF4444',wrong]].map(([l,pts,c,n])=>`
            <div style="margin-bottom:1rem;">
              <div style="display:flex;justify-content:space-between;font-size:.875rem;margin-bottom:.4rem;"><span style="color:${c};font-weight:600;">${l}</span><span style="color:${c};font-weight:700;">${Number(pts)>=0?'+':''}${pts} pts</span></div>
              <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100,Number(n)*15)}%;background:${c};"></div></div>
            </div>`).join('')}
            ${exact+correct+wrong > 0 ? `<div style="margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid rgba(255,255,255,.08);"><canvas id="predChart" height="200"></canvas></div>` : '<div style="text-align:center;color:var(--text-muted);padding:1rem;">No resolved predictions yet — go predict!</div>'}
          </div>

          <h2 class="section-title" style="margin:1.5rem 0 1rem;">🏅 Achievements</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.75rem;">
            ${[['🏆','Group Champion',true],['🎯','Perfect Predictor',user.correctScores>=3],['🔥','Hot Streak',user.streak>=5],['👑','King of Day',user.points>200],['⚡','QF Legend',false],['🌟','Tournament Hero',false]].map(([ic,nm,earned])=>`
            <div style="text-align:center;padding:1rem;background:${earned?'rgba(255,215,0,.07)':'rgba(255,255,255,.03)'};border:1px solid ${earned?'rgba(255,215,0,.25)':'rgba(255,255,255,.06)'};border-radius:12px;opacity:${earned?1:.4};">
              <div style="font-size:1.8rem;margin-bottom:.4rem;">${ic}</div>
              <div style="font-size:.75rem;font-weight:600;color:${earned?'var(--gold)':'var(--text-muted)'};">${nm}</div>
              ${!earned?'<div style="font-size:.65rem;color:var(--text-muted);margin-top:.2rem;">Locked</div>':''}
            </div>`).join('')}
          </div>
        </div>

        <div>
          <h2 class="section-title" style="margin-bottom:1rem;">📋 Prediction History</h2>
          <div style="display:flex;flex-direction:column;gap:.75rem;">
            ${recentMatches.length === 0 ? '<div class="glass-card" style="padding:2rem;text-align:center;"><div style="color:var(--text-muted);">No completed matches yet</div></div>' :
              recentMatches.map(m=>{
                const pred = userPreds.find(p=>p.matchId===m.id)
                return `
                <div style="background:rgba(13,21,40,.9);border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:1rem;">
                  <div style="display:flex;justify-content:space-between;margin-bottom:.75rem;"><span style="font-size:.75rem;color:var(--text-muted);">${m.stage}</span>${statusBadge(m)}</div>
                  <div style="display:flex;align-items:center;gap:.5rem;justify-content:space-between;">
                    <div style="display:flex;align-items:center;gap:.4rem;flex:1;">${teamImgSm(m,'home')}<span style="font-weight:600;font-size:.85rem;">${m.homeTeam}</span></div>
                    <div style="font-family:'Orbitron',monospace;font-weight:900;font-size:1rem;color:var(--gold);padding:.25rem .65rem;background:rgba(255,215,0,.1);border-radius:7px;">${m.homeScore??'?'} – ${m.awayScore??'?'}</div>
                    <div style="display:flex;align-items:center;gap:.4rem;flex:1;justify-content:flex-end;"><span style="font-weight:600;font-size:.85rem;">${m.awayTeam}</span>${teamImgSm(m,'away')}</div>
                  </div>
                  ${pred?`<div style="margin-top:.75rem;padding-top:.75rem;border-top:1px solid rgba(255,255,255,.07);display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-size:.8rem;color:var(--text-muted);">Predicted: <strong style="color:white;">${pred.homeScore}–${pred.awayScore}</strong></span>
                    <div style="display:flex;align-items:center;gap:.4rem;">
                      <span class="badge ${pred.status==='exact'?'badge-exact':pred.status==='correct'?'badge-correct':pred.status==='pending'?'badge-gold':'badge-wrong'}">${pred.status==='exact'?'🎯 Exact':pred.status==='correct'?'✅ Winner':pred.status==='pending'?'⏳ Pending':'❌ Wrong'}</span>
                      ${pred.pointsEarned!==undefined?`<span style="font-family:'Orbitron',monospace;font-size:.85rem;font-weight:900;color:${pred.pointsEarned>0?'#10B981':'#EF4444'};">${pred.pointsEarned>0?'+':''}${pred.pointsEarned}</span>`:''}
                    </div>
                  </div>`:
                  `<div style="margin-top:.65rem;font-size:.8rem;color:var(--text-muted);padding-top:.65rem;border-top:1px solid rgba(255,255,255,.07);">No prediction submitted</div>`}
                </div>`
              }).join('')}
          </div>
        </div>
      </div>
    </div>
  </div>
  <script>
  const ctx=document.getElementById('predChart')?.getContext('2d');
  if(ctx&&${exact+correct+wrong}>0)new Chart(ctx,{type:'doughnut',data:{labels:['Exact','Winner','Wrong'],datasets:[{data:[${exact},${correct},${wrong}],backgroundColor:['#10B981','#3B82F6','#EF4444'],borderWidth:0,hoverOffset:6}]},options:{responsive:true,cutout:'72%',plugins:{legend:{position:'bottom',labels:{color:'#94A3B8',font:{size:11},padding:16}}}}});
  </script>`)
}

// ═══════════════════════════════════════════════════════════════
//  ADMIN
// ═══════════════════════════════════════════════════════════════

function adminPage(ranked: RankedUser[], all: NMatch[]) {
  const live = all.filter(m=>m.status==='live').length
  const upcoming = all.filter(m=>m.status==='upcoming').length
  const completed = all.filter(m=>m.status==='completed').length

  return baseHTML('Admin Panel', `
  ${navbar('/admin')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem;padding-bottom:2rem;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2rem;flex-wrap:wrap;gap:1rem;">
        <div><h1 class="orbitron" style="font-size:1.75rem;font-weight:900;color:var(--gold);">⚙️ Admin Panel</h1><p style="color:var(--text-muted);font-size:.875rem;margin-top:.25rem;">League management · Live from worldcup26.ir</p></div>
        <span class="badge badge-gold"><i class="fas fa-shield-alt"></i> Administrator</span>
      </div>

      <!-- Stats -->
      <div class="grid-4" style="margin-bottom:2rem;">
        ${[['👥','Players',ranked.length,'#60A5FA'],['⚽','Total Matches',all.length,'var(--gold)'],['🔴','Live Now',live,'#EF4444'],['✅','Completed',completed,'#10B981']].map(([ic,l,v,c])=>`
        <div style="background:rgba(13,21,40,.9);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:1.5rem;border-left:4px solid ${c};">
          <div style="font-size:1.75rem;margin-bottom:.5rem;">${ic}</div>
          <div style="font-family:'Orbitron',monospace;font-size:2rem;font-weight:900;color:${c};">${v}</div>
          <div style="font-size:.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;margin-top:.25rem;">${l}</div>
        </div>`).join('')}
      </div>

      <div class="grid-2" style="gap:2rem;">
        <div>
          <!-- Quick Actions -->
          <h2 class="section-title" style="margin-bottom:1rem;">⚡ Quick Actions</h2>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:1.5rem;">
            ${[['fa-sync-alt','Refresh Fixtures','#60A5FA'],['fa-calculator','Recalculate Pts','#10B981'],['fa-user-plus','Invite Player','var(--gold)'],['fa-download','Export CSV','#A78BFA'],['fa-edit','Override Score','#F59E0B'],['fa-redo','Reset Stage','#EF4444']].map(([i,l,c])=>`
            <button onclick="showToast('${l} executed ✅')" class="btn btn-outline" style="justify-content:flex-start;gap:.65rem;"><i class="fas ${i}" style="color:${c};width:16px;"></i>${l}</button>`).join('')}
          </div>

          <!-- Invite Codes -->
          <h2 class="section-title" style="margin-bottom:1rem;">🔑 Active Invite Codes</h2>
          <div class="glass-card" style="padding:1.25rem;margin-bottom:1.5rem;">
            ${['WORLD2026','FIFA2026','PREDICT26','GOALS2026'].map(code=>`
            <div style="display:flex;align-items:center;justify-content:space-between;padding:.65rem 1rem;background:rgba(255,215,0,.06);border:1px solid rgba(255,215,0,.2);border-radius:10px;margin-bottom:.5rem;">
              <span style="font-family:'Orbitron',monospace;font-weight:700;color:var(--gold);letter-spacing:2px;font-size:.9rem;">${code}</span>
              <div style="display:flex;gap:.35rem;">
                <button onclick="navigator.clipboard.writeText('${code}');showToast('Code copied!')" class="btn btn-outline btn-sm"><i class="fas fa-copy"></i></button>
                <button onclick="showToast('Code deactivated')" class="btn btn-danger btn-sm"><i class="fas fa-times"></i></button>
              </div>
            </div>`).join('')}
            <button onclick="showToast('New code generated!')" class="btn btn-primary btn-full" style="margin-top:.75rem;"><i class="fas fa-plus"></i> Generate New Code</button>
          </div>

          <!-- Scoring Rules -->
          <h2 class="section-title" style="margin-bottom:1rem;">📋 Scoring Rules</h2>
          <div class="glass-card" style="padding:1.25rem;">
            ${[['Exact Score',10,'#10B981'],['Correct Winner',3,'#60A5FA'],['Wrong Prediction',-2,'#EF4444'],['First Scorer Bonus',5,'#F59E0B'],['Penalty Winner Bonus',2,'#A78BFA'],['Perfect Day Bonus',5,'var(--gold)']].map(([l,p,c])=>`
            <div style="display:flex;align-items:center;justify-content:space-between;padding:.5rem .75rem;background:rgba(255,255,255,.04);border-radius:8px;margin-bottom:.4rem;">
              <span style="font-size:.875rem;">${l}</span>
              <div style="display:flex;align-items:center;gap:.5rem;">
                <input type="number" value="${p}" style="width:58px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1);border-radius:6px;padding:.3rem .5rem;color:${c};text-align:center;font-family:'Orbitron',monospace;font-weight:700;outline:none;font-size:.9rem;">
                <span style="font-size:.72rem;color:var(--text-muted);">pts</span>
              </div>
            </div>`).join('')}
            <button onclick="showToast('Rules saved! ✅')" class="btn btn-gold btn-full" style="margin-top:1rem;"><i class="fas fa-save"></i> Save Rules</button>
          </div>
        </div>

        <div>
          <!-- Player Management -->
          <h2 class="section-title" style="margin-bottom:1rem;">👥 Player Management</h2>
          <div style="display:flex;flex-direction:column;gap:.5rem;margin-bottom:1.5rem;">
            ${ranked.map((u,i)=>`
            <div style="display:flex;align-items:center;gap:.75rem;padding:.75rem 1rem;background:rgba(13,21,40,.9);border:1px solid rgba(255,255,255,.07);border-radius:12px;">
              <div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}" style="width:28px;height:28px;font-size:.7rem;">${i+1}</div>
              <div class="avatar" style="width:34px;height:34px;font-size:.72rem;">${u.avatar}</div>
              <div style="flex:1;"><div style="font-size:.875rem;font-weight:600;">${u.name}</div><div style="font-size:.7rem;color:var(--text-muted);">${u.email}</div></div>
              <div style="font-family:'Orbitron',monospace;font-size:.85rem;color:var(--gold);font-weight:700;">${u.points}</div>
              <div style="display:flex;gap:.25rem;">
                <button onclick="window.location='/profile/${u.id}'" class="btn btn-outline btn-sm" style="padding:.35rem .6rem;"><i class="fas fa-eye"></i></button>
                <button onclick="showToast('${u.name} action taken')" class="btn btn-danger btn-sm" style="padding:.35rem .6rem;"><i class="fas fa-ban"></i></button>
              </div>
            </div>`).join('')}
          </div>

          <!-- Live Matches Monitor -->
          <h2 class="section-title" style="margin-bottom:1rem;">📡 Live Match Monitor</h2>
          <div class="glass-card" style="padding:1.25rem;">
            <div style="display:flex;align-items:center;gap:.75rem;margin-bottom:1rem;">
              <span class="live-dot"></span>
              <span style="color:var(--cyan);font-size:.85rem;font-weight:600;">worldcup26.ir API</span>
              <span class="badge badge-live" style="margin-left:auto;">Connected</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.75rem;text-align:center;margin-bottom:1rem;">
              ${[[live,'Live','#EF4444'],[upcoming,'Upcoming','#60A5FA'],[completed,'Done','#10B981']].map(([v,l,c])=>`<div style="background:rgba(255,255,255,.04);border-radius:10px;padding:.85rem;"><div style="font-family:'Orbitron',monospace;font-size:1.5rem;font-weight:900;color:${c};">${v}</div><div style="font-size:.7rem;color:var(--text-muted);">${l}</div></div>`).join('')}
            </div>
            <button onclick="location.reload();showToast('Data refreshed from worldcup26.ir ✅')" class="btn btn-primary btn-full"><i class="fas fa-sync-alt"></i> Force Refresh Live Data</button>
            <p style="font-size:.7rem;color:var(--text-muted);text-align:center;margin-top:.5rem;">Auto-refresh: 60s · Cache TTL: 60s</p>
          </div>
        </div>
      </div>
    </div>
  </div>`)
}

export default app
