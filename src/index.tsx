import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-workers'
import { mockUsers, mockMatches, mockPredictions, INVITE_CODES } from './data'

const app = new Hono()

// Serve static files
app.use('/static/*', serveStatic({ root: './' }))

// Favicon
app.get('/favicon.ico', (c) => {
  // Return a simple SVG favicon as data URI redirect
  c.header('Content-Type', 'image/svg+xml')
  return c.body('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><text y="24" font-size="24">⚽</text></svg>')
})

// ==================== API ROUTES ====================

app.get('/api/matches', (c) => {
  return c.json(mockMatches)
})

app.get('/api/leaderboard', (c) => {
  const filter = c.req.query('filter') || 'overall'
  const users = [...mockUsers].sort((a, b) => b.points - a.points)
  return c.json(users)
})

app.get('/api/user/:id', (c) => {
  const id = c.req.param('id')
  const user = mockUsers.find(u => u.id === id)
  if (!user) return c.json({ error: 'Not found' }, 404)
  return c.json(user)
})

app.get('/api/predictions/:userId', (c) => {
  const userId = c.req.param('userId')
  return c.json(mockPredictions[userId] || [])
})

app.post('/api/login', async (c) => {
  const body = await c.req.json()
  const user = mockUsers.find(u => u.email === body.email)
  if (!user) return c.json({ error: 'User not found' }, 404)
  return c.json({ success: true, user })
})

app.post('/api/register', async (c) => {
  const body = await c.req.json()
  if (!INVITE_CODES.includes(body.inviteCode?.toUpperCase())) {
    return c.json({ error: 'Invalid invite code' }, 400)
  }
  return c.json({ success: true, message: 'Registration successful!' })
})

app.post('/api/predict', async (c) => {
  const body = await c.req.json()
  return c.json({ success: true, message: 'Prediction saved!' })
})

// ==================== PAGE ROUTES ====================

// Landing Page
app.get('/', (c) => {
  const topUsers = [...mockUsers].sort((a, b) => b.points - a.points).slice(0, 5)
  const upcomingMatches = mockMatches.filter(m => m.status === 'upcoming').slice(0, 3)
  
  return c.html(landingPage(topUsers, upcomingMatches))
})

// Login Page
app.get('/login', (c) => {
  return c.html(loginPage())
})

// Register Page
app.get('/register', (c) => {
  return c.html(registerPage())
})

// Dashboard
app.get('/dashboard', (c) => {
  const userId = '1' // Demo: logged in as Mithilesh
  const user = mockUsers.find(u => u.id === userId)!
  const todayMatches = mockMatches.filter(m => {
    const matchDate = new Date(m.kickoff)
    const today = new Date()
    return matchDate.toDateString() === today.toDateString()
  })
  const liveMatches = mockMatches.filter(m => m.status === 'live')
  const completedToday = mockMatches.filter(m => m.status === 'completed')
  const topUsers = [...mockUsers].sort((a, b) => b.points - a.points).slice(0, 5)
  const userPredictions = mockPredictions[userId] || []
  
  return c.html(dashboardPage(user, todayMatches, liveMatches, completedToday, topUsers, userPredictions))
})

// Leaderboard
app.get('/leaderboard', (c) => {
  const filter = c.req.query('filter') || 'overall'
  const users = [...mockUsers].sort((a, b) => b.points - a.points)
  return c.html(leaderboardPage(users, filter))
})

// Match Centre
app.get('/matches', (c) => {
  return c.html(matchCentrePage(mockMatches))
})

// Match Prediction
app.get('/predict/:matchId', (c) => {
  const matchId = c.req.param('matchId')
  const match = mockMatches.find(m => m.id === matchId)
  if (!match) return c.redirect('/matches')
  return c.html(predictionPage(match))
})

// User Profile
app.get('/profile/:userId', (c) => {
  const userId = c.req.param('userId')
  const user = mockUsers.find(u => u.id === userId) || mockUsers[0]
  const predictions = mockPredictions[userId] || mockPredictions['1']
  return c.html(profilePage(user, predictions))
})

app.get('/profile', (c) => {
  return c.redirect('/profile/1')
})

// Admin Panel
app.get('/admin', (c) => {
  return c.html(adminPage(mockUsers, mockMatches))
})

// ==================== PAGE TEMPLATES ====================

function baseHTML(title: string, content: string, extraHead: string = ''): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} | FIFA 2026 Prediction League</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
${extraHead}
<style>
  :root {
    --gold: #FFD700;
    --gold-dark: #B8860B;
    --blue: #0A3D8F;
    --blue-light: #1565C0;
    --blue-bright: #2979FF;
    --cyan: #00E5FF;
    --dark: #060B18;
    --dark2: #0D1528;
    --dark3: #111827;
    --dark4: #1a2435;
    --glass: rgba(255,255,255,0.05);
    --glass-border: rgba(255,255,255,0.1);
    --text: #E2E8F0;
    --text-muted: #94A3B8;
    --success: #10B981;
    --danger: #EF4444;
    --warning: #F59E0B;
    --live: #EF4444;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    font-family: 'Inter', sans-serif;
    background: var(--dark);
    color: var(--text);
    min-height: 100vh;
    overflow-x: hidden;
  }
  .orbitron { font-family: 'Orbitron', monospace; }
  
  /* Scrollbar */
  ::-webkit-scrollbar { width: 6px; }
  ::-webkit-scrollbar-track { background: var(--dark2); }
  ::-webkit-scrollbar-thumb { background: var(--blue-light); border-radius: 3px; }
  
  /* Glassmorphism */
  .glass {
    background: var(--glass);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    border: 1px solid var(--glass-border);
    border-radius: 16px;
  }
  .glass-card {
    background: rgba(13,21,40,0.8);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255,215,0,0.15);
    border-radius: 16px;
    transition: all 0.3s ease;
  }
  .glass-card:hover { border-color: rgba(255,215,0,0.35); transform: translateY(-2px); }
  
  /* Navigation */
  .navbar {
    position: fixed; top: 0; left: 0; right: 0; z-index: 1000;
    background: rgba(6,11,24,0.95);
    backdrop-filter: blur(20px);
    border-bottom: 1px solid rgba(255,215,0,0.2);
    padding: 0 2rem;
    height: 70px;
    display: flex; align-items: center; justify-content: space-between;
  }
  .nav-logo {
    font-family: 'Orbitron', monospace;
    font-size: 1.2rem;
    font-weight: 900;
    background: linear-gradient(135deg, #FFD700, #FFA500, #FF6B35);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    text-decoration: none;
    letter-spacing: 1px;
  }
  .nav-links { display: flex; gap: 0.25rem; align-items: center; }
  .nav-link {
    color: var(--text-muted);
    text-decoration: none;
    padding: 0.5rem 0.85rem;
    border-radius: 8px;
    font-size: 0.875rem;
    font-weight: 500;
    transition: all 0.2s;
    display: flex; align-items: center; gap: 0.4rem;
  }
  .nav-link:hover, .nav-link.active { 
    color: var(--gold); 
    background: rgba(255,215,0,0.1); 
  }
  .nav-user {
    display: flex; align-items: center; gap: 0.75rem;
  }
  .avatar {
    width: 38px; height: 38px;
    background: linear-gradient(135deg, var(--blue-light), var(--blue-bright));
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-weight: 700; font-size: 0.8rem;
    border: 2px solid var(--gold);
    cursor: pointer;
  }
  
  /* Page Layout */
  .page-wrapper {
    padding-top: 70px;
    min-height: 100vh;
  }
  .container {
    max-width: 1280px;
    margin: 0 auto;
    padding: 0 1.5rem;
  }
  
  /* Buttons */
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
    padding: 0.75rem 1.5rem;
    border-radius: 10px;
    font-weight: 600; font-size: 0.9rem;
    cursor: pointer; border: none;
    text-decoration: none;
    transition: all 0.2s ease;
    letter-spacing: 0.3px;
  }
  .btn-primary {
    background: linear-gradient(135deg, #0A3D8F, #2979FF);
    color: white;
    box-shadow: 0 4px 20px rgba(41,121,255,0.35);
  }
  .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 28px rgba(41,121,255,0.5); }
  .btn-gold {
    background: linear-gradient(135deg, #B8860B, #FFD700);
    color: #060B18;
    box-shadow: 0 4px 20px rgba(255,215,0,0.3);
  }
  .btn-gold:hover { transform: translateY(-2px); box-shadow: 0 6px 28px rgba(255,215,0,0.5); }
  .btn-outline {
    background: transparent;
    border: 1px solid var(--glass-border);
    color: var(--text);
  }
  .btn-outline:hover { border-color: var(--gold); color: var(--gold); background: rgba(255,215,0,0.05); }
  .btn-danger {
    background: linear-gradient(135deg, #991B1B, #EF4444);
    color: white;
  }
  .btn-sm { padding: 0.5rem 1rem; font-size: 0.8rem; }
  .btn-lg { padding: 1rem 2.5rem; font-size: 1.05rem; }
  .btn-full { width: 100%; }
  
  /* Badges */
  .badge {
    display: inline-flex; align-items: center; gap: 0.3rem;
    padding: 0.25rem 0.65rem;
    border-radius: 50px;
    font-size: 0.75rem; font-weight: 600;
  }
  .badge-live { background: rgba(239,68,68,0.2); color: #EF4444; border: 1px solid rgba(239,68,68,0.3); }
  .badge-upcoming { background: rgba(41,121,255,0.2); color: #60A5FA; border: 1px solid rgba(41,121,255,0.3); }
  .badge-completed { background: rgba(16,185,129,0.15); color: #10B981; border: 1px solid rgba(16,185,129,0.3); }
  .badge-gold { background: rgba(255,215,0,0.15); color: var(--gold); border: 1px solid rgba(255,215,0,0.3); }
  .badge-exact { background: rgba(16,185,129,0.2); color: #10B981; border: 1px solid rgba(16,185,129,0.3); }
  .badge-correct { background: rgba(59,130,246,0.2); color: #60A5FA; border: 1px solid rgba(59,130,246,0.3); }
  .badge-wrong { background: rgba(239,68,68,0.2); color: #EF4444; border: 1px solid rgba(239,68,68,0.3); }
  
  /* Forms */
  .form-group { margin-bottom: 1.25rem; }
  .form-label { display: block; margin-bottom: 0.5rem; font-size: 0.85rem; font-weight: 500; color: var(--text-muted); }
  .form-input {
    width: 100%;
    background: rgba(255,255,255,0.06);
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    padding: 0.75rem 1rem;
    color: var(--text);
    font-size: 0.9rem;
    transition: all 0.2s;
    outline: none;
    font-family: inherit;
  }
  .form-input:focus { border-color: var(--gold); background: rgba(255,215,0,0.05); box-shadow: 0 0 0 3px rgba(255,215,0,0.1); }
  .form-input::placeholder { color: var(--text-muted); }
  
  /* Stats Cards */
  .stat-card {
    background: rgba(13,21,40,0.9);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 14px;
    padding: 1.25rem;
    text-align: center;
    transition: all 0.3s;
  }
  .stat-card:hover { border-color: rgba(255,215,0,0.3); }
  .stat-value { font-family: 'Orbitron', monospace; font-size: 2rem; font-weight: 700; line-height: 1; }
  .stat-label { font-size: 0.75rem; color: var(--text-muted); margin-top: 0.4rem; text-transform: uppercase; letter-spacing: 0.5px; }
  
  /* Match Card */
  .match-card {
    background: rgba(13,21,40,0.9);
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 16px;
    padding: 1.25rem;
    transition: all 0.3s;
    position: relative;
    overflow: hidden;
  }
  .match-card::before {
    content: '';
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 2px;
    background: linear-gradient(90deg, transparent, var(--blue-bright), transparent);
  }
  .match-card.live::before { background: linear-gradient(90deg, transparent, #EF4444, transparent); }
  .match-card.completed::before { background: linear-gradient(90deg, transparent, #10B981, transparent); }
  .match-card:hover { border-color: rgba(255,215,0,0.3); transform: translateY(-2px); }
  
  .teams-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
  .team { display: flex; flex-direction: column; align-items: center; gap: 0.4rem; flex: 1; }
  .team-flag { font-size: 2rem; line-height: 1; }
  .team-name { font-size: 0.85rem; font-weight: 600; text-align: center; }
  .score-box {
    display: flex; align-items: center; gap: 0.5rem;
    background: rgba(255,255,255,0.06);
    border-radius: 12px;
    padding: 0.75rem 1.25rem;
  }
  .score-num { font-family: 'Orbitron', monospace; font-size: 1.8rem; font-weight: 900; }
  .score-sep { color: var(--text-muted); font-size: 1.2rem; font-weight: 300; }
  .match-time { text-align: center; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.75rem; }
  
  /* Leaderboard */
  .lb-table { width: 100%; border-collapse: separate; border-spacing: 0 0.5rem; }
  .lb-row {
    background: rgba(13,21,40,0.9);
    border-radius: 12px;
    transition: all 0.2s;
  }
  .lb-row:hover { background: rgba(13,21,40,1); }
  .lb-row td {
    padding: 1rem 0.75rem;
    border-top: 1px solid rgba(255,255,255,0.06);
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }
  .lb-row td:first-child { border-left: 1px solid rgba(255,255,255,0.06); border-radius: 12px 0 0 12px; padding-left: 1.25rem; }
  .lb-row td:last-child { border-right: 1px solid rgba(255,255,255,0.06); border-radius: 0 12px 12px 0; padding-right: 1.25rem; }
  .lb-row.gold td { border-color: rgba(255,215,0,0.25); background: rgba(255,215,0,0.05); }
  .lb-row.silver td { border-color: rgba(192,192,192,0.2); background: rgba(192,192,192,0.03); }
  .lb-row.bronze td { border-color: rgba(205,127,50,0.2); background: rgba(205,127,50,0.03); }
  .lb-row.me td { border-color: rgba(41,121,255,0.3); background: rgba(41,121,255,0.06); }
  .rank-badge {
    width: 36px; height: 36px;
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-weight: 900; font-size: 0.9rem;
    font-family: 'Orbitron', monospace;
  }
  .rank-1 { background: linear-gradient(135deg, #B8860B, #FFD700); color: #060B18; }
  .rank-2 { background: linear-gradient(135deg, #888, #C0C0C0); color: #060B18; }
  .rank-3 { background: linear-gradient(135deg, #8B4513, #CD7F32); color: white; }
  .rank-n { background: rgba(255,255,255,0.1); color: var(--text-muted); }
  
  /* Section Header */
  .section-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 1.25rem;
  }
  .section-title {
    font-family: 'Orbitron', monospace;
    font-size: 1rem;
    font-weight: 700;
    color: var(--gold);
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  
  /* Grid layouts */
  .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1.5rem; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }
  .grid-auto { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
  
  /* Tabs */
  .tabs { display: flex; gap: 0.25rem; background: rgba(255,255,255,0.05); padding: 0.25rem; border-radius: 12px; }
  .tab {
    flex: 1; padding: 0.6rem 1rem;
    border-radius: 10px; border: none;
    font-size: 0.8rem; font-weight: 600;
    cursor: pointer; transition: all 0.2s;
    color: var(--text-muted); background: transparent;
    text-decoration: none; display: block; text-align: center;
  }
  .tab.active, .tab:hover { background: rgba(255,215,0,0.15); color: var(--gold); }
  
  /* Countdown */
  .countdown {
    display: flex; gap: 0.5rem; align-items: center;
    font-family: 'Orbitron', monospace; font-size: 0.9rem; color: var(--cyan);
  }
  .countdown-unit {
    background: rgba(0,229,255,0.1); border: 1px solid rgba(0,229,255,0.2);
    border-radius: 6px; padding: 0.3rem 0.5rem;
    font-weight: 700;
  }
  
  /* Live indicator */
  .live-dot {
    display: inline-block;
    width: 8px; height: 8px;
    background: var(--live);
    border-radius: 50%;
    animation: pulse 1.5s ease-in-out infinite;
    margin-right: 4px;
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.8); }
  }
  
  /* Progress Bar */
  .progress-bar {
    background: rgba(255,255,255,0.08);
    border-radius: 50px;
    height: 6px;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    border-radius: 50px;
    background: linear-gradient(90deg, var(--blue-bright), var(--cyan));
    transition: width 0.5s ease;
  }
  
  /* Notification dot */
  .notif-dot {
    width: 8px; height: 8px;
    background: var(--gold);
    border-radius: 50%;
    position: absolute; top: -2px; right: -2px;
    border: 2px solid var(--dark);
  }
  
  /* Movement arrows */
  .move-up { color: #10B981; }
  .move-down { color: #EF4444; }
  .move-same { color: var(--text-muted); }
  
  /* Score input */
  .score-input-box {
    display: flex; align-items: center; gap: 0.75rem;
    background: rgba(255,255,255,0.05);
    border: 2px solid rgba(255,255,255,0.1);
    border-radius: 16px;
    padding: 1.25rem;
    transition: all 0.2s;
  }
  .score-input-box:focus-within { border-color: var(--gold); background: rgba(255,215,0,0.05); }
  .score-input {
    width: 70px; height: 70px;
    background: rgba(255,255,255,0.08);
    border: 2px solid rgba(255,255,255,0.15);
    border-radius: 12px;
    color: white; text-align: center;
    font-family: 'Orbitron', monospace;
    font-size: 1.8rem; font-weight: 700;
    outline: none;
    transition: all 0.2s;
  }
  .score-input:focus { border-color: var(--gold); background: rgba(255,215,0,0.1); }
  
  /* Prediction status colors */
  .pred-exact { color: #10B981; }
  .pred-correct { color: #60A5FA; }
  .pred-wrong { color: #EF4444; }
  .pred-pending { color: var(--gold); }
  
  /* Background effects */
  .bg-effects {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    overflow: hidden;
  }
  .bg-orb {
    position: absolute;
    border-radius: 50%;
    filter: blur(120px);
    opacity: 0.08;
  }
  .bg-orb-1 { width: 600px; height: 600px; background: #0A3D8F; top: -200px; left: -100px; }
  .bg-orb-2 { width: 500px; height: 500px; background: #FFD700; top: 40%; right: -100px; }
  .bg-orb-3 { width: 400px; height: 400px; background: #2979FF; bottom: -100px; left: 30%; }
  
  /* Hero */
  .hero {
    position: relative;
    min-height: 100vh;
    display: flex; align-items: center;
    overflow: hidden;
  }
  .hero-bg {
    position: absolute; inset: 0;
    background: 
      radial-gradient(ellipse 80% 60% at 20% 40%, rgba(10,61,143,0.5) 0%, transparent 60%),
      radial-gradient(ellipse 60% 50% at 80% 60%, rgba(255,215,0,0.12) 0%, transparent 50%),
      linear-gradient(180deg, #060B18 0%, #0D1528 50%, #060B18 100%);
    z-index: -1;
  }
  .hero-particles {
    position: absolute; inset: 0;
    background-image: radial-gradient(circle, rgba(255,215,0,0.2) 1px, transparent 1px);
    background-size: 60px 60px;
    animation: particleFloat 30s linear infinite;
    z-index: -1;
  }
  @keyframes particleFloat {
    from { transform: translateY(0); }
    to { transform: translateY(-60px); }
  }
  .hero-content { position: relative; z-index: 1; }
  .hero-badge {
    display: inline-flex; align-items: center; gap: 0.5rem;
    background: rgba(255,215,0,0.1);
    border: 1px solid rgba(255,215,0,0.3);
    border-radius: 50px;
    padding: 0.4rem 1.2rem;
    font-size: 0.8rem; font-weight: 600; color: var(--gold);
    letter-spacing: 1px; text-transform: uppercase;
    margin-bottom: 1.5rem;
  }
  .hero-title {
    font-family: 'Orbitron', monospace;
    font-size: clamp(2.5rem, 6vw, 5rem);
    font-weight: 900;
    line-height: 1.1;
    margin-bottom: 1.5rem;
  }
  .hero-title .gold { 
    background: linear-gradient(135deg, #FFD700, #FFA500, #FF6B35);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
  }
  .hero-subtitle { font-size: 1.15rem; color: var(--text-muted); max-width: 540px; line-height: 1.7; margin-bottom: 2.5rem; }
  .hero-stats {
    display: flex; gap: 2.5rem; margin-top: 3rem;
    padding-top: 2.5rem;
    border-top: 1px solid rgba(255,255,255,0.1);
  }
  .hero-stat-val {
    font-family: 'Orbitron', monospace;
    font-size: 1.8rem; font-weight: 900;
    background: linear-gradient(135deg, var(--gold), var(--cyan));
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
  }
  .hero-stat-lbl { font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
  
  /* Trophy shimmer */
  .trophy-glow {
    font-size: 8rem;
    filter: drop-shadow(0 0 40px rgba(255,215,0,0.6));
    animation: trophyFloat 3s ease-in-out infinite;
  }
  @keyframes trophyFloat {
    0%, 100% { transform: translateY(0) rotate(-3deg); }
    50% { transform: translateY(-20px) rotate(3deg); }
  }
  
  /* Toast */
  .toast {
    position: fixed; bottom: 2rem; right: 2rem; z-index: 9999;
    background: rgba(16,185,129,0.95);
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 12px;
    padding: 1rem 1.5rem;
    color: white; font-weight: 600;
    backdrop-filter: blur(20px);
    transform: translateX(120%);
    transition: transform 0.3s ease;
    display: flex; align-items: center; gap: 0.75rem;
  }
  .toast.show { transform: translateX(0); }
  .toast.error { background: rgba(239,68,68,0.95); }
  
  /* Tooltip */
  [data-tooltip] { position: relative; }
  [data-tooltip]:hover::after {
    content: attr(data-tooltip);
    position: absolute; bottom: calc(100% + 8px); left: 50%;
    transform: translateX(-50%);
    background: rgba(13,21,40,0.95);
    border: 1px solid rgba(255,255,255,0.1);
    padding: 0.4rem 0.75rem;
    border-radius: 6px;
    font-size: 0.75rem; white-space: nowrap; color: var(--text);
    pointer-events: none; z-index: 100;
  }
  
  /* Mobile nav */
  .mobile-nav {
    display: none;
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 999;
    background: rgba(6,11,24,0.98);
    border-top: 1px solid rgba(255,215,0,0.2);
    padding: 0.5rem;
    grid-template-columns: repeat(5, 1fr);
    gap: 0.25rem;
  }
  .mobile-nav-item {
    display: flex; flex-direction: column; align-items: center; gap: 0.2rem;
    padding: 0.5rem; border-radius: 8px;
    color: var(--text-muted); text-decoration: none;
    font-size: 0.65rem; font-weight: 500;
    transition: all 0.2s;
  }
  .mobile-nav-item.active, .mobile-nav-item:hover { color: var(--gold); background: rgba(255,215,0,0.1); }
  .mobile-nav-item i { font-size: 1.2rem; }
  
  /* Animated number */
  .anim-num { transition: all 0.5s ease; }
  
  /* Filters */
  .filter-row { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
  .filter-btn {
    padding: 0.5rem 1rem;
    border-radius: 50px;
    border: 1px solid rgba(255,255,255,0.1);
    background: transparent;
    color: var(--text-muted);
    font-size: 0.8rem; font-weight: 500;
    cursor: pointer; transition: all 0.2s;
    text-decoration: none; display: inline-block;
  }
  .filter-btn.active, .filter-btn:hover { 
    background: rgba(255,215,0,0.15);
    color: var(--gold);
    border-color: rgba(255,215,0,0.3);
  }
  
  /* Auth page */
  .auth-container {
    min-height: 100vh;
    display: flex; align-items: center; justify-content: center;
    padding: 2rem;
    background: 
      radial-gradient(ellipse at 20% 50%, rgba(10,61,143,0.4) 0%, transparent 50%),
      radial-gradient(ellipse at 80% 50%, rgba(255,215,0,0.08) 0%, transparent 50%),
      linear-gradient(180deg, #060B18, #0D1528);
  }
  .auth-card {
    width: 100%; max-width: 420px;
    background: rgba(13,21,40,0.95);
    border: 1px solid rgba(255,215,0,0.2);
    border-radius: 24px;
    padding: 2.5rem;
    backdrop-filter: blur(30px);
  }
  .auth-logo { text-align: center; margin-bottom: 2rem; }
  .auth-title { font-family: 'Orbitron', monospace; font-size: 1.4rem; font-weight: 900; color: var(--gold); }
  
  /* Admin */
  .admin-stat { 
    background: rgba(13,21,40,0.9); border: 1px solid rgba(255,255,255,0.08);
    border-radius: 14px; padding: 1.5rem;
    border-left: 4px solid var(--blue-bright);
  }
  
  /* Responsive */
  @media (max-width: 1024px) {
    .grid-4 { grid-template-columns: repeat(2, 1fr); }
    .grid-3 { grid-template-columns: repeat(2, 1fr); }
  }
  @media (max-width: 768px) {
    .navbar { padding: 0 1rem; }
    .nav-links { display: none; }
    .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
    .hero-stats { flex-wrap: wrap; gap: 1.5rem; }
    .mobile-nav { display: grid; }
    .page-wrapper { padding-bottom: 70px; }
    .container { padding: 0 1rem; }
    .hero-title { font-size: 2rem; }
    .trophy-glow { font-size: 5rem; }
    .lb-table th:nth-child(4), .lb-table th:nth-child(5), .lb-table td:nth-child(4), .lb-table td:nth-child(5) { display: none; }
  }
</style>
</head>
<body>
<div class="bg-effects">
  <div class="bg-orb bg-orb-1"></div>
  <div class="bg-orb bg-orb-2"></div>
  <div class="bg-orb bg-orb-3"></div>
</div>
${content}
<div id="toast" class="toast">
  <i class="fas fa-check-circle"></i>
  <span id="toast-msg">Success!</span>
</div>
<script>
function showToast(msg, type='success') {
  const t = document.getElementById('toast');
  const m = document.getElementById('toast-msg');
  m.textContent = msg;
  t.className = 'toast' + (type === 'error' ? ' error' : '');
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => t.classList.remove('show'), 3500);
}
</script>
</body>
</html>`
}

function navBar(activePage: string = ''): string {
  const links = [
    { href: '/dashboard', icon: 'fa-home', label: 'Dashboard' },
    { href: '/matches', icon: 'fa-futbol', label: 'Matches' },
    { href: '/leaderboard', icon: 'fa-trophy', label: 'Leaderboard' },
    { href: '/profile/1', icon: 'fa-user', label: 'Profile' },
    { href: '/admin', icon: 'fa-cog', label: 'Admin' },
  ]
  
  return `
  <nav class="navbar">
    <a href="/" class="nav-logo">⚽ FIFA 2026</a>
    <div class="nav-links">
      ${links.map(l => `
        <a href="${l.href}" class="nav-link ${activePage === l.href ? 'active' : ''}">
          <i class="fas ${l.icon}"></i>${l.label}
        </a>
      `).join('')}
    </div>
    <div class="nav-user">
      <a href="/profile/1" class="avatar" data-tooltip="Mithilesh Ghorpade">MG</a>
    </div>
  </nav>
  <nav class="mobile-nav">
    <a href="/dashboard" class="mobile-nav-item ${activePage === '/dashboard' ? 'active' : ''}"><i class="fas fa-home"></i>Home</a>
    <a href="/matches" class="mobile-nav-item ${activePage === '/matches' ? 'active' : ''}"><i class="fas fa-futbol"></i>Matches</a>
    <a href="/leaderboard" class="mobile-nav-item ${activePage === '/leaderboard' ? 'active' : ''}"><i class="fas fa-trophy"></i>League</a>
    <a href="/profile/1" class="mobile-nav-item ${activePage === '/profile/1' ? 'active' : ''}"><i class="fas fa-user"></i>Profile</a>
    <a href="/admin" class="mobile-nav-item ${activePage === '/admin' ? 'active' : ''}"><i class="fas fa-cog"></i>Admin</a>
  </nav>`
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

import type { User, Match, Prediction } from './data'

function landingPage(topUsers: User[], upcomingMatches: Match[]): string {
  return baseHTML('Welcome', `
  ${navBar('/')}
  
  <!-- Hero Section -->
  <section class="hero page-wrapper">
    <div class="hero-bg"></div>
    <div class="hero-particles"></div>
    <div class="container" style="width:100%">
      <div class="grid-2" style="align-items:center; min-height: calc(100vh - 70px)">
        <div class="hero-content">
          <div class="hero-badge">
            <i class="fas fa-globe"></i>
            FIFA WORLD CUP 2026 · USA · CANADA · MEXICO
          </div>
          <h1 class="hero-title">
            Predict.<br>
            <span class="gold">Compete.</span><br>
            Conquer.
          </h1>
          <p class="hero-subtitle">
            Join your private prediction league. Forecast every World Cup match, earn points for accuracy, and rise to the top of the leaderboard. The ultimate football prediction experience.
          </p>
          <div style="display:flex; gap:1rem; flex-wrap:wrap;">
            <a href="/register" class="btn btn-gold btn-lg">
              <i class="fas fa-rocket"></i> Join the League
            </a>
            <a href="/dashboard" class="btn btn-outline btn-lg">
              <i class="fas fa-eye"></i> Preview
            </a>
          </div>
          <div class="hero-stats">
            <div>
              <div class="hero-stat-val">8</div>
              <div class="hero-stat-lbl">Players</div>
            </div>
            <div>
              <div class="hero-stat-val">48</div>
              <div class="hero-stat-lbl">Matches</div>
            </div>
            <div>
              <div class="hero-stat-val">287</div>
              <div class="hero-stat-lbl">Top Score</div>
            </div>
            <div>
              <div class="hero-stat-val">84%</div>
              <div class="hero-stat-lbl">Best Accuracy</div>
            </div>
          </div>
        </div>
        <div style="text-align:center; padding: 3rem 0;">
          <div class="trophy-glow">🏆</div>
          <div style="margin-top:2rem; display:flex; flex-direction:column; gap:0.75rem;">
            ${topUsers.slice(0,3).map((u, i) => `
            <div class="glass-card" style="padding: 0.85rem 1.25rem; display:flex; align-items:center; gap:1rem; text-align:left;">
              <div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':'rank-3'}">${i===0?'🥇':i===1?'🥈':'🥉'}</div>
              <div class="avatar" style="width:36px;height:36px;font-size:0.75rem;">${u.avatar}</div>
              <div style="flex:1">
                <div style="font-weight:600;font-size:0.9rem;">${u.name}</div>
                <div style="font-size:0.75rem;color:var(--text-muted);">Streak: ${u.streak} 🔥</div>
              </div>
              <div style="font-family:'Orbitron',monospace;font-weight:900;color:var(--gold)">${u.points}</div>
            </div>`).join('')}
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Features Section -->
  <section style="padding: 6rem 0; background: rgba(13,21,40,0.5);">
    <div class="container">
      <div style="text-align:center; margin-bottom:3rem;">
        <div class="hero-badge" style="display:inline-flex; margin-bottom:1rem;">HOW IT WORKS</div>
        <h2 class="orbitron" style="font-size:2rem; font-weight:900; margin-bottom:1rem;">
          Premium Prediction Experience
        </h2>
        <p style="color:var(--text-muted); max-width:540px; margin:0 auto; line-height:1.7;">
          Not just a prediction form. A full competitive experience with real scoring, live updates, and bragging rights.
        </p>
      </div>
      <div class="grid-3" style="gap:1.5rem;">
        ${[
          { icon: '⚽', title: 'Predict Every Match', desc: 'Submit scores, winners, first scorers, and bonus predictions before kickoff. Predictions lock automatically.' },
          { icon: '📊', title: 'Smart Scoring', desc: 'Exact scores earn 10 pts. Correct winner 3 pts. Bonus points for scorers, penalty winners, and perfect daily predictions.' },
          { icon: '🏆', title: 'Live Leaderboard', desc: 'Real-time rankings update instantly after every match. Weekly, monthly, and overall standings.' },
          { icon: '⚡', title: 'Live Match Updates', desc: 'Live scores, goal scorers, cards, and possession stats auto-refresh from football APIs.' },
          { icon: '🎯', title: 'Prediction Stats', desc: 'Track your accuracy, streaks, prediction history, and compare head-to-head with friends.' },
          { icon: '🔒', title: 'Private League', desc: 'Invite-only access keeps it exclusive. Share invite codes with your crew only.' },
        ].map(f => `
        <div class="glass-card" style="padding:2rem; text-align:center;">
          <div style="font-size:2.5rem; margin-bottom:1rem;">${f.icon}</div>
          <h3 style="font-size:1.1rem; font-weight:700; margin-bottom:0.75rem; color:white;">${f.title}</h3>
          <p style="color:var(--text-muted); font-size:0.875rem; line-height:1.7;">${f.desc}</p>
        </div>`).join('')}
      </div>
    </div>
  </section>

  <!-- Scoring Rules -->
  <section style="padding: 5rem 0;">
    <div class="container">
      <div class="grid-2" style="gap:3rem; align-items:center;">
        <div>
          <div class="hero-badge" style="display:inline-flex; margin-bottom:1.5rem;">SCORING SYSTEM</div>
          <h2 class="orbitron" style="font-size:1.8rem; font-weight:900; margin-bottom:1.5rem; line-height:1.3;">
            Points That Actually <span style="color:var(--gold)">Matter</span>
          </h2>
          <div style="display:flex; flex-direction:column; gap:0.75rem;">
            ${[
              { icon: '🎯', label: 'Exact Score', pts: '+10', color: '#10B981', desc: 'Predict the exact final score' },
              { icon: '✅', label: 'Correct Winner', pts: '+3', color: '#60A5FA', desc: 'Right team or draw, wrong score' },
              { icon: '❌', label: 'Wrong Prediction', pts: '-2', color: '#EF4444', desc: 'Completely wrong outcome' },
              { icon: '⚡', label: 'First Goal Scorer', pts: '+5', color: '#F59E0B', desc: 'Bonus for correct scorer' },
              { icon: '🥅', label: 'Penalty Winner', pts: '+2', color: '#A78BFA', desc: 'Correct knockout penalty winner' },
              { icon: '🔥', label: 'Perfect Day', pts: '+5', color: '#F97316', desc: 'All daily predictions correct' },
            ].map(r => `
            <div style="display:flex; align-items:center; gap:1rem; padding:0.85rem 1.25rem; background:rgba(13,21,40,0.8); border:1px solid rgba(255,255,255,0.07); border-radius:12px;">
              <span style="font-size:1.4rem;">${r.icon}</span>
              <div style="flex:1">
                <div style="font-weight:600; font-size:0.9rem;">${r.label}</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">${r.desc}</div>
              </div>
              <div style="font-family:'Orbitron',monospace; font-size:1.1rem; font-weight:900; color:${r.color};">${r.pts}</div>
            </div>`).join('')}
          </div>
        </div>
        <div>
          <h3 class="section-title" style="margin-bottom:1.5rem;">Upcoming Matches</h3>
          <div style="display:flex; flex-direction:column; gap:0.75rem;">
            ${upcomingMatches.map(m => `
            <div class="match-card">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
                <span class="badge badge-upcoming">${m.stage}</span>
                <span style="font-size:0.8rem; color:var(--text-muted);">${m.venue}</span>
              </div>
              <div class="teams-row">
                <div class="team">
                  <div class="team-flag">${m.homeFlag}</div>
                  <div class="team-name">${m.homeTeam}</div>
                </div>
                <div style="text-align:center;">
                  <div style="font-family:'Orbitron',monospace; font-size:0.7rem; color:var(--text-muted); margin-bottom:0.3rem;">${formatDate(m.kickoff)}</div>
                  <div style="background:rgba(255,255,255,0.08); border-radius:8px; padding:0.4rem 0.75rem; font-family:'Orbitron',monospace; font-size:0.9rem; font-weight:700;">${formatTime(m.kickoff)}</div>
                </div>
                <div class="team">
                  <div class="team-flag">${m.awayFlag}</div>
                  <div class="team-name">${m.awayTeam}</div>
                </div>
              </div>
            </div>`).join('')}
          </div>
          <div style="text-align:center; margin-top:1.5rem;">
            <a href="/register" class="btn btn-gold" style="width:100%">
              <i class="fas fa-rocket"></i> Join & Start Predicting
            </a>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- CTA -->
  <section style="padding: 5rem 0; text-align:center;">
    <div class="container">
      <div style="background: linear-gradient(135deg, rgba(10,61,143,0.4), rgba(255,215,0,0.1)); border: 1px solid rgba(255,215,0,0.2); border-radius:24px; padding:4rem 2rem;">
        <div style="font-size:3rem; margin-bottom:1.5rem;">🏆</div>
        <h2 class="orbitron" style="font-size:2rem; font-weight:900; margin-bottom:1rem;">Ready to Compete?</h2>
        <p style="color:var(--text-muted); max-width:480px; margin: 0 auto 2rem; line-height:1.7;">
          Your invite code is waiting. Join the FIFA 2026 Prediction League and prove you know football better than your friends.
        </p>
        <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap;">
          <a href="/register" class="btn btn-gold btn-lg"><i class="fas fa-key"></i> Use Invite Code</a>
          <a href="/login" class="btn btn-outline btn-lg"><i class="fas fa-sign-in-alt"></i> Sign In</a>
        </div>
      </div>
    </div>
  </section>
  
  <footer style="padding:2rem; text-align:center; border-top:1px solid rgba(255,255,255,0.06); color:var(--text-muted); font-size:0.8rem;">
    <div class="orbitron" style="font-size:1rem; font-weight:700; color:var(--gold); margin-bottom:0.5rem;">⚽ FIFA 2026 PREDICTION LEAGUE</div>
    <p>Private · Competitive · Premium Experience</p>
  </footer>
  `)
}

function loginPage(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Login | FIFA 2026 Prediction League</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<style>
  ${getBaseCSS()}
  .auth-container { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:2rem;
    background: radial-gradient(ellipse at 20% 50%, rgba(10,61,143,0.4) 0%, transparent 50%),
    radial-gradient(ellipse at 80% 50%, rgba(255,215,0,0.08) 0%, transparent 50%),
    linear-gradient(180deg, #060B18, #0D1528); }
</style>
</head>
<body>
<div class="bg-effects"><div class="bg-orb bg-orb-1"></div><div class="bg-orb bg-orb-2"></div></div>
<div class="auth-container">
  <div class="auth-card">
    <div class="auth-logo">
      <div style="font-size:2.5rem; margin-bottom:0.5rem;">⚽</div>
      <div class="auth-title">FIFA 2026</div>
      <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem; letter-spacing:2px; text-transform:uppercase;">Prediction League</div>
    </div>
    <h2 style="font-size:1.25rem; font-weight:700; margin-bottom:1.75rem; text-align:center;">Welcome Back</h2>
    
    <div style="display:flex; flex-direction:column; gap:0.75rem; margin-bottom:1.5rem;">
      <button onclick="googleLogin()" class="btn btn-outline btn-full" style="justify-content:center; gap:0.75rem;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
        Continue with Google
      </button>
    </div>
    
    <div style="display:flex; align-items:center; gap:1rem; margin-bottom:1.5rem; color:var(--text-muted); font-size:0.8rem;">
      <div style="flex:1; height:1px; background:rgba(255,255,255,0.1);"></div>
      or sign in with email
      <div style="flex:1; height:1px; background:rgba(255,255,255,0.1);"></div>
    </div>
    
    <form onsubmit="handleLogin(event)">
      <div class="form-group">
        <label class="form-label">Email Address</label>
        <input type="email" class="form-input" id="email" placeholder="your@email.com" required>
      </div>
      <div class="form-group">
        <label class="form-label">Password</label>
        <div style="position:relative;">
          <input type="password" class="form-input" id="password" placeholder="••••••••" required style="padding-right:3rem;">
          <button type="button" onclick="togglePass()" style="position:absolute;right:1rem;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--text-muted);cursor:pointer;">
            <i class="fas fa-eye" id="eye-icon"></i>
          </button>
        </div>
      </div>
      <button type="submit" class="btn btn-gold btn-full btn-lg" style="margin-top:0.5rem;">
        <i class="fas fa-sign-in-alt"></i> Sign In
      </button>
    </form>
    
    <p style="text-align:center; margin-top:1.5rem; font-size:0.85rem; color:var(--text-muted);">
      Don't have an account? <a href="/register" style="color:var(--gold); font-weight:600;">Get Invite Code</a>
    </p>
    <p style="text-align:center; margin-top:0.75rem; font-size:0.8rem;">
      <a href="/" style="color:var(--text-muted);"><i class="fas fa-arrow-left"></i> Back to Home</a>
    </p>
  </div>
</div>
<div id="toast" class="toast"><i class="fas fa-check-circle"></i><span id="toast-msg">Success!</span></div>
<script>
function showToast(msg, type='success') {
  const t=document.getElementById('toast');const m=document.getElementById('toast-msg');
  m.textContent=msg;t.className='toast'+(type==='error'?' error':'');
  setTimeout(()=>t.classList.add('show'),10);setTimeout(()=>t.classList.remove('show'),3500);
}
function togglePass() {
  const p=document.getElementById('password');const i=document.getElementById('eye-icon');
  p.type=p.type==='password'?'text':'password';
  i.className=p.type==='password'?'fas fa-eye':'fas fa-eye-slash';
}
function googleLogin() { showToast('Google login coming soon — use email for demo!','error'); }
async function handleLogin(e) {
  e.preventDefault();
  const email=document.getElementById('email').value;
  try {
    const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'demo'})});
    const d=await r.json();
    if(d.success){showToast('Welcome back, '+d.user.name+'!');setTimeout(()=>window.location.href='/dashboard',1200);}
    else{showToast('User not found. Try mithilesh@example.com','error');}
  } catch(err){showToast('Login failed — try again','error');}
}
</script>
</body></html>`
}

function registerPage(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Register | FIFA 2026 Prediction League</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Orbitron:wght@400;700;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
<style>${getBaseCSS()}</style>
</head>
<body>
<div class="bg-effects"><div class="bg-orb bg-orb-1"></div><div class="bg-orb bg-orb-2"></div></div>
<div class="auth-container">
  <div class="auth-card" style="max-width:460px;">
    <div class="auth-logo">
      <div style="font-size:2.5rem; margin-bottom:0.5rem;">🏆</div>
      <div class="auth-title">Join the League</div>
      <div style="font-size:0.8rem; color:var(--text-muted); margin-top:0.25rem;">Invite only. Enter your code to join.</div>
    </div>
    
    <div style="background:rgba(255,215,0,0.08); border:1px solid rgba(255,215,0,0.2); border-radius:12px; padding:1rem; margin-bottom:1.5rem; font-size:0.8rem; color:var(--text-muted);">
      <strong style="color:var(--gold);">Demo invite codes:</strong> WORLD2026, FIFA2026, PREDICT26, GOALS2026
    </div>
    
    <form onsubmit="handleRegister(event)">
      <div class="form-group">
        <label class="form-label">Invite Code</label>
        <input type="text" class="form-input" id="inviteCode" placeholder="Enter your invite code" required style="text-transform:uppercase; letter-spacing:2px; font-family:'Orbitron',monospace; font-weight:700; font-size:1.1rem; text-align:center;">
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
        <div class="form-group">
          <label class="form-label">First Name</label>
          <input type="text" class="form-input" id="firstName" placeholder="John" required>
        </div>
        <div class="form-group">
          <label class="form-label">Last Name</label>
          <input type="text" class="form-input" id="lastName" placeholder="Doe" required>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Email Address</label>
        <input type="email" class="form-input" id="email" placeholder="john@example.com" required>
      </div>
      <div class="form-group">
        <label class="form-label">Username</label>
        <input type="text" class="form-input" id="username" placeholder="@johndoe" required>
      </div>
      <div class="form-group">
        <label class="form-label">Password</label>
        <input type="password" class="form-input" id="password" placeholder="Create a strong password" required>
      </div>
      <button type="submit" class="btn btn-gold btn-full btn-lg" style="margin-top:0.5rem;">
        <i class="fas fa-rocket"></i> Create Account
      </button>
    </form>
    <p style="text-align:center; margin-top:1.5rem; font-size:0.85rem; color:var(--text-muted);">
      Already have an account? <a href="/login" style="color:var(--gold); font-weight:600;">Sign In</a>
    </p>
    <p style="text-align:center; margin-top:0.75rem; font-size:0.8rem;">
      <a href="/" style="color:var(--text-muted);"><i class="fas fa-arrow-left"></i> Back to Home</a>
    </p>
  </div>
</div>
<div id="toast" class="toast"><i class="fas fa-check-circle"></i><span id="toast-msg">Success!</span></div>
<script>
function showToast(msg, type='success') {
  const t=document.getElementById('toast');const m=document.getElementById('toast-msg');
  m.textContent=msg;t.className='toast'+(type==='error'?' error':'');
  setTimeout(()=>t.classList.add('show'),10);setTimeout(()=>t.classList.remove('show'),3500);
}
async function handleRegister(e) {
  e.preventDefault();
  const inviteCode=document.getElementById('inviteCode').value.toUpperCase();
  try {
    const r=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({inviteCode})});
    const d=await r.json();
    if(d.success){showToast('Account created! Welcome to the league! 🏆');setTimeout(()=>window.location.href='/dashboard',1500);}
    else{showToast(d.error||'Invalid invite code','error');}
  } catch(err){showToast('Registration failed — check your code','error');}
}
document.getElementById('inviteCode').addEventListener('input', function(){this.value=this.value.toUpperCase();});
</script>
</body></html>`
}

function dashboardPage(user: User, todayMatches: Match[], liveMatches: Match[], completedToday: Match[], topUsers: User[], userPredictions: Prediction[]): string {
  const pendingCount = todayMatches.filter(m => m.status === 'upcoming').length
  const userPoints = user.points
  
  return baseHTML('Dashboard', `
  ${navBar('/dashboard')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem;">
      
      <!-- Welcome Header -->
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:2rem; flex-wrap:wrap; gap:1rem;">
        <div style="display:flex; align-items:center; gap:1rem;">
          <div class="avatar" style="width:52px;height:52px;font-size:1rem;font-weight:800;">${user.avatar}</div>
          <div>
            <h1 style="font-size:1.4rem; font-weight:800;">Welcome back, ${user.name.split(' ')[0]} 👋</h1>
            <div style="color:var(--text-muted); font-size:0.85rem; display:flex; align-items:center; gap:0.75rem;">
              <span>Rank #${user.rank}</span>
              <span style="color:rgba(255,255,255,0.2);">|</span>
              <span style="color:var(--gold);">${userPoints} pts</span>
              <span style="color:rgba(255,255,255,0.2);">|</span>
              <span style="color:#10B981;">🔥 ${user.streak} streak</span>
            </div>
          </div>
        </div>
        <div style="display:flex; gap:0.75rem; align-items:center;">
          ${pendingCount > 0 ? `
          <div style="background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.3); border-radius:10px; padding:0.5rem 1rem; font-size:0.85rem; color:#EF4444; font-weight:600;">
            <i class="fas fa-exclamation-circle"></i> ${pendingCount} predictions pending
          </div>` : ''}
          <a href="/matches" class="btn btn-gold btn-sm">
            <i class="fas fa-futbol"></i> Predict Now
          </a>
        </div>
      </div>

      <!-- Quick Stats Row -->
      <div class="grid-4" style="margin-bottom:2rem;">
        ${[
          { label: 'Total Points', value: userPoints, icon: '⭐', color: 'var(--gold)', suffix: 'pts' },
          { label: 'Exact Scores', value: user.correctScores, icon: '🎯', color: '#10B981', suffix: '' },
          { label: 'Win Streak', value: user.streak, icon: '🔥', color: '#F59E0B', suffix: '' },
          { label: 'Accuracy', value: user.accuracy, icon: '📊', color: '#60A5FA', suffix: '%' },
        ].map(s => `
        <div class="stat-card">
          <div style="font-size:1.75rem; margin-bottom:0.5rem;">${s.icon}</div>
          <div class="stat-value" style="color:${s.color};">${s.value}${s.suffix}</div>
          <div class="stat-label">${s.label}</div>
        </div>`).join('')}
      </div>
      
      <div class="grid-2" style="gap:2rem; margin-bottom:2rem;">
        
        <!-- Today's Matches -->
        <div>
          <div class="section-header">
            <h2 class="section-title">⚽ Today's Matches</h2>
            <a href="/matches" style="color:var(--text-muted); font-size:0.8rem; text-decoration:none;">View All →</a>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.75rem;">
            
            ${liveMatches.map(m => `
            <div class="match-card live" style="border-color:rgba(239,68,68,0.3); background:rgba(239,68,68,0.05);">
              <div style="display:flex; justify-content:space-between; margin-bottom:0.75rem;">
                <span class="badge badge-live"><span class="live-dot"></span>LIVE ${m.minute}'</span>
                <span style="font-size:0.75rem; color:var(--text-muted);">${m.stage}</span>
              </div>
              <div class="teams-row">
                <div class="team"><div class="team-flag">${m.homeFlag}</div><div class="team-name">${m.homeTeam}</div></div>
                <div class="score-box">
                  <span class="score-num" style="color:var(--live);">${m.homeScore}</span>
                  <span class="score-sep">:</span>
                  <span class="score-num" style="color:var(--live);">${m.awayScore}</span>
                </div>
                <div class="team"><div class="team-flag">${m.awayFlag}</div><div class="team-name">${m.awayTeam}</div></div>
              </div>
              ${m.scorers ? `<div class="match-time" style="margin-top:0.75rem;">⚽ ${m.scorers.join(' · ')}</div>` : ''}
            </div>`).join('')}
            
            ${todayMatches.filter(m => m.status === 'upcoming').map(m => {
              const pred = userPredictions.find(p => p.matchId === m.id)
              return `
              <div class="match-card">
                <div style="display:flex; justify-content:space-between; margin-bottom:0.75rem;">
                  <span class="badge badge-upcoming">${m.stage}</span>
                  <div class="countdown" id="cd-${m.id}" data-time="${m.kickoff}">
                    <span class="countdown-unit">--</span>:<span class="countdown-unit">--</span>:<span class="countdown-unit">--</span>
                  </div>
                </div>
                <div class="teams-row">
                  <div class="team"><div class="team-flag">${m.homeFlag}</div><div class="team-name">${m.homeTeam}</div></div>
                  <div style="text-align:center;">
                    <div style="font-size:0.7rem; color:var(--text-muted); margin-bottom:0.25rem;">Kickoff</div>
                    <div style="background:rgba(255,255,255,0.08); border-radius:8px; padding:0.4rem 0.75rem; font-family:'Orbitron',monospace; font-size:0.95rem; font-weight:700;">${formatTime(m.kickoff)}</div>
                  </div>
                  <div class="team"><div class="team-flag">${m.awayFlag}</div><div class="team-name">${m.awayTeam}</div></div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.85rem; padding-top:0.85rem; border-top:1px solid rgba(255,255,255,0.07);">
                  ${pred ? `<span class="badge badge-gold">✓ Predicted: ${pred.homeScore}-${pred.awayScore}</span>` : 
                    `<span class="badge" style="background:rgba(239,68,68,0.15); color:#EF4444; border-color:rgba(239,68,68,0.3);">⏰ Not Predicted</span>`}
                  <a href="/predict/${m.id}" class="btn btn-primary btn-sm">
                    ${pred ? '<i class="fas fa-edit"></i> Edit' : '<i class="fas fa-plus"></i> Predict'}
                  </a>
                </div>
              </div>`
            }).join('')}
            
            ${completedToday.slice(0,2).map(m => `
            <div class="match-card completed">
              <div style="display:flex; justify-content:space-between; margin-bottom:0.75rem;">
                <span class="badge badge-completed">Final</span>
                <span style="font-size:0.75rem; color:var(--text-muted);">${m.stage}</span>
              </div>
              <div class="teams-row">
                <div class="team"><div class="team-flag">${m.homeFlag}</div><div class="team-name">${m.homeTeam}</div></div>
                <div class="score-box">
                  <span class="score-num" style="color:var(--gold);">${m.homeScore}</span>
                  <span class="score-sep">:</span>
                  <span class="score-num" style="color:var(--gold);">${m.awayScore}</span>
                </div>
                <div class="team"><div class="team-flag">${m.awayFlag}</div><div class="team-name">${m.awayTeam}</div></div>
              </div>
              ${(() => {
                const pred = userPredictions.find(p => p.matchId === m.id)
                if (!pred) return '<div class="match-time">No prediction submitted</div>'
                const statusMap: Record<string, string> = { exact: '🎯 Exact Score! +10 pts', correct: '✅ Correct Winner +3 pts', wrong: '❌ Wrong Prediction -2 pts' }
                const colorMap: Record<string, string> = { exact: '#10B981', correct: '#60A5FA', wrong: '#EF4444' }
                return `<div class="match-time" style="color:${colorMap[pred.status] || 'var(--text-muted)'};">
                  ${statusMap[pred.status] || `Predicted: ${pred.homeScore}-${pred.awayScore}`}
                </div>`
              })()}
            </div>`).join('')}
          </div>
        </div>
        
        <!-- Right Column -->
        <div style="display:flex; flex-direction:column; gap:1.5rem;">
          
          <!-- Mini Leaderboard -->
          <div>
            <div class="section-header">
              <h2 class="section-title">🏆 Top Rankings</h2>
              <a href="/leaderboard" style="color:var(--text-muted); font-size:0.8rem; text-decoration:none;">Full Table →</a>
            </div>
            <div style="display:flex; flex-direction:column; gap:0.5rem;">
              ${topUsers.map((u, i) => `
              <div style="display:flex; align-items:center; gap:0.75rem; padding:0.75rem 1rem; background:rgba(13,21,40,${u.id === '1' ? '1' : '0.7'}); border:1px solid ${u.id === '1' ? 'rgba(41,121,255,0.3)' : 'rgba(255,255,255,0.06)'}; border-radius:12px; transition: all 0.2s;" ${u.id === '1' ? 'style="background:rgba(41,121,255,0.06)"' : ''}>
                <div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}" style="width:30px;height:30px;font-size:0.75rem;">${i+1}</div>
                <div class="avatar" style="width:32px;height:32px;font-size:0.7rem;">${u.avatar}</div>
                <div style="flex:1;">
                  <div style="font-size:0.875rem; font-weight:600;">${u.name} ${u.id === '1' ? '<span style="color:var(--cyan); font-size:0.7rem;">(You)</span>' : ''}</div>
                  <div style="font-size:0.7rem; color:var(--text-muted);">${u.streak > 0 ? '🔥 '+u.streak : '💤'} streak</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-family:'Orbitron',monospace; font-weight:900; font-size:0.9rem; color:var(--gold);">${u.points}</div>
                  <div style="font-size:0.65rem; color:var(--text-muted);">${u.prevRank > u.rank ? '▲' : u.prevRank < u.rank ? '▼' : '—'}</div>
                </div>
              </div>`).join('')}
            </div>
          </div>
          
          <!-- Today's Stats -->
          <div>
            <h2 class="section-title" style="margin-bottom:1rem;">📈 Your Today's Stats</h2>
            <div class="glass-card" style="padding:1.5rem;">
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                ${[
                  { label: 'Points Today', value: '+13', color: '#10B981' },
                  { label: 'Predictions', value: '3/5', color: 'var(--gold)' },
                  { label: 'Exact Scores', value: '1', color: '#10B981' },
                  { label: 'Pending', value: '2', color: '#F59E0B' },
                ].map(s => `
                <div style="text-align:center; padding:0.75rem; background:rgba(255,255,255,0.04); border-radius:10px;">
                  <div style="font-family:'Orbitron',monospace; font-size:1.4rem; font-weight:900; color:${s.color};">${s.value}</div>
                  <div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.25rem;">${s.label}</div>
                </div>`).join('')}
              </div>
              <div style="margin-top:1rem;">
                <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem;">
                  <span>Daily Progress</span><span>60%</span>
                </div>
                <div class="progress-bar"><div class="progress-fill" style="width:60%;"></div></div>
              </div>
            </div>
          </div>
          
          <!-- Daily King -->
          <div class="glass-card" style="padding:1.5rem; border-color:rgba(255,215,0,0.3); background:rgba(255,215,0,0.04);">
            <div style="display:flex; align-items:center; gap:1rem;">
              <div style="font-size:2.5rem;">👑</div>
              <div>
                <div style="font-size:0.75rem; color:var(--gold); font-weight:600; text-transform:uppercase; letter-spacing:1px;">King of Predictions · Yesterday</div>
                <div style="font-size:1.1rem; font-weight:700; margin-top:0.25rem;">${topUsers[0].name}</div>
                <div style="font-size:0.8rem; color:var(--text-muted);">4 exact scores · +45 pts</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  
  <script>
  // Countdown timers
  function updateCountdowns() {
    document.querySelectorAll('[data-time]').forEach(el => {
      const target = new Date(el.dataset.time).getTime();
      const now = Date.now();
      const diff = target - now;
      if (diff <= 0) { el.innerHTML = '<span style="color:var(--live)">Kicked Off</span>'; return; }
      const h = Math.floor(diff/3600000), m = Math.floor((diff%3600000)/60000), s = Math.floor((diff%60000)/1000);
      const units = el.querySelectorAll('.countdown-unit');
      if (units.length >= 3) { units[0].textContent=String(h).padStart(2,'0'); units[1].textContent=String(m).padStart(2,'0'); units[2].textContent=String(s).padStart(2,'0'); }
    });
  }
  updateCountdowns();
  setInterval(updateCountdowns, 1000);
  </script>
  `)
}

function leaderboardPage(users: User[], filter: string): string {
  const filters = [
    { key: 'overall', label: '🌍 Overall' },
    { key: 'today', label: '📅 Today' },
    { key: 'round', label: '🔄 This Round' },
    { key: 'group', label: '🏟️ Group Stage' },
    { key: 'knockout', label: '⚡ Knockouts' },
    { key: 'weekly', label: '📆 This Week' },
  ]
  
  return baseHTML('Leaderboard', `
  ${navBar('/leaderboard')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem;">
      
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:2rem; flex-wrap:wrap; gap:1rem;">
        <div>
          <h1 class="orbitron" style="font-size:1.75rem; font-weight:900; color:var(--gold);">🏆 Leaderboard</h1>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-top:0.25rem;">Live rankings · Updated after every match</p>
        </div>
        <div style="display:flex; align-items:center; gap:0.75rem;">
          <span class="badge badge-live"><span class="live-dot"></span>Live</span>
          <a href="/profile/1" class="btn btn-outline btn-sm"><i class="fas fa-user"></i> My Profile</a>
        </div>
      </div>
      
      <!-- Top 3 Podium -->
      <div style="display:grid; grid-template-columns:1fr 1.15fr 1fr; gap:1rem; margin-bottom:2.5rem; align-items:end; max-width:600px; margin-left:auto; margin-right:auto;">
        <!-- 2nd -->
        <div style="text-align:center; padding:1.5rem 1rem; background:linear-gradient(180deg,rgba(192,192,192,0.08),transparent); border:1px solid rgba(192,192,192,0.2); border-radius:16px 16px 0 0;">
          <div class="avatar" style="width:52px;height:52px;margin:0 auto;font-size:1rem;border-color:silver;">${users[1].avatar}</div>
          <div style="font-size:1.5rem; margin:0.5rem 0;">🥈</div>
          <div style="font-weight:700; font-size:0.9rem;">${users[1].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace; font-size:1.2rem; font-weight:900; color:silver; margin-top:0.25rem;">${users[1].points}</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">${users[1].accuracy}% accuracy</div>
        </div>
        <!-- 1st -->
        <div style="text-align:center; padding:2rem 1rem; background:linear-gradient(180deg,rgba(255,215,0,0.12),transparent); border:1px solid rgba(255,215,0,0.3); border-radius:16px 16px 0 0; position:relative;">
          <div style="position:absolute;top:-12px;left:50%;transform:translateX(-50%); font-size:1.5rem;">👑</div>
          <div class="avatar" style="width:62px;height:62px;margin:0 auto;font-size:1.1rem;border-color:var(--gold);border-width:3px;">${users[0].avatar}</div>
          <div style="font-size:1.8rem; margin:0.5rem 0;">🥇</div>
          <div style="font-weight:700; font-size:1rem;">${users[0].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace; font-size:1.5rem; font-weight:900; color:var(--gold); margin-top:0.25rem;">${users[0].points}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${users[0].accuracy}% accuracy</div>
        </div>
        <!-- 3rd -->
        <div style="text-align:center; padding:1.25rem 1rem; background:linear-gradient(180deg,rgba(205,127,50,0.08),transparent); border:1px solid rgba(205,127,50,0.2); border-radius:16px 16px 0 0;">
          <div class="avatar" style="width:48px;height:48px;margin:0 auto;font-size:0.9rem;border-color:#CD7F32;">${users[2].avatar}</div>
          <div style="font-size:1.3rem; margin:0.5rem 0;">🥉</div>
          <div style="font-weight:700; font-size:0.85rem;">${users[2].name.split(' ')[0]}</div>
          <div style="font-family:'Orbitron',monospace; font-size:1.1rem; font-weight:900; color:#CD7F32; margin-top:0.25rem;">${users[2].points}</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">${users[2].accuracy}% accuracy</div>
        </div>
      </div>
      
      <!-- Filter Tabs -->
      <div class="filter-row" style="margin-bottom:1.5rem;">
        ${filters.map(f => `<a href="/leaderboard?filter=${f.key}" class="filter-btn ${filter === f.key ? 'active' : ''}">${f.label}</a>`).join('')}
      </div>
      
      <!-- Full Table -->
      <div style="overflow-x:auto;">
        <table class="lb-table">
          <thead>
            <tr>
              ${['#', 'Player', 'Points', 'Exact', 'Winners', 'Wrong', 'Streak', 'Acc%', 'Trend', ''].map(h => 
                `<th style="padding:0.5rem 0.75rem; text-align:left; font-size:0.75rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px; font-weight:600;">${h}</th>`
              ).join('')}
            </tr>
          </thead>
          <tbody>
            ${users.map((u, i) => {
              const rowClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : u.id === '1' ? 'me' : ''
              const move = u.prevRank > u.rank ? `<span class="move-up">▲${u.prevRank - u.rank}</span>` :
                           u.prevRank < u.rank ? `<span class="move-down">▼${u.rank - u.prevRank}</span>` :
                           `<span class="move-same">—</span>`
              return `
              <tr class="lb-row ${rowClass}" onclick="window.location='/profile/${u.id}'" style="cursor:pointer;">
                <td><div class="rank-badge ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}">${i+1}</div></td>
                <td>
                  <div style="display:flex; align-items:center; gap:0.75rem;">
                    <div class="avatar" style="width:36px;height:36px;font-size:0.75rem;">${u.avatar}</div>
                    <div>
                      <div style="font-weight:600; font-size:0.875rem;">${u.name} ${u.id === '1' ? '<span style="color:var(--cyan); font-size:0.7rem;">(You)</span>' : ''}</div>
                      <div style="font-size:0.7rem; color:var(--text-muted);">${u.badges.slice(0,3).join(' ')}</div>
                    </div>
                  </div>
                </td>
                <td><span style="font-family:'Orbitron',monospace; font-weight:900; font-size:1rem; color:var(--gold);">${u.points}</span></td>
                <td><span style="color:#10B981; font-weight:700;">${u.correctScores}</span></td>
                <td><span style="color:#60A5FA; font-weight:700;">${u.correctWinners}</span></td>
                <td><span style="color:#EF4444; font-weight:700;">${u.wrongPredictions}</span></td>
                <td>${u.streak > 0 ? `<span style="color:#F59E0B;">🔥 ${u.streak}</span>` : '💤'}</td>
                <td>
                  <div style="display:flex; align-items:center; gap:0.5rem; min-width:80px;">
                    <div class="progress-bar" style="flex:1;"><div class="progress-fill" style="width:${u.accuracy}%;"></div></div>
                    <span style="font-size:0.75rem; color:var(--text-muted);">${u.accuracy}%</span>
                  </div>
                </td>
                <td>${move}</td>
                <td><a href="/predict/m1" class="btn btn-outline btn-sm" onclick="event.stopPropagation()">Predict</a></td>
              </tr>`
            }).join('')}
          </tbody>
        </table>
      </div>
      
      <!-- H2H Banner -->
      <div style="margin-top:2rem; background:rgba(41,121,255,0.08); border:1px solid rgba(41,121,255,0.2); border-radius:16px; padding:1.5rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1rem;">
        <div>
          <div style="font-weight:700; margin-bottom:0.25rem;">⚡ Head-to-Head Challenge</div>
          <div style="color:var(--text-muted); font-size:0.875rem;">Compare predictions with any player in the league</div>
        </div>
        <button onclick="showToast('H2H comparison launching in next update! 🚀')" class="btn btn-primary">
          <i class="fas fa-exchange-alt"></i> Compare Players
        </button>
      </div>
    </div>
  </div>
  `)
}

function matchCentrePage(matches: Match[]): string {
  const live = matches.filter(m => m.status === 'live')
  const upcoming = matches.filter(m => m.status === 'upcoming')
  const completed = matches.filter(m => m.status === 'completed')
  
  return baseHTML('Match Centre', `
  ${navBar('/matches')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:2rem; flex-wrap:wrap; gap:1rem;">
        <div>
          <h1 class="orbitron" style="font-size:1.75rem; font-weight:900; color:var(--gold);">⚽ Match Centre</h1>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-top:0.25rem;">FIFA World Cup 2026 · Fixtures & Results</p>
        </div>
        <div style="display:flex; gap:0.75rem; align-items:center;">
          ${live.length > 0 ? `<span class="badge badge-live"><span class="live-dot"></span>${live.length} Live Now</span>` : ''}
          <button onclick="showToast('Fixtures refreshed! ✅')" class="btn btn-outline btn-sm"><i class="fas fa-sync-alt"></i> Refresh</button>
        </div>
      </div>
      
      ${live.length > 0 ? `
      <div style="margin-bottom:2rem;">
        <h2 class="section-title" style="margin-bottom:1rem;"><span class="live-dot"></span>Live Matches</h2>
        <div class="grid-auto">
          ${live.map(m => matchDetailCard(m)).join('')}
        </div>
      </div>` : ''}
      
      <div style="margin-bottom:2rem;">
        <h2 class="section-title" style="margin-bottom:1rem;">📅 Upcoming Matches</h2>
        <div class="grid-auto">
          ${upcoming.map(m => matchDetailCard(m)).join('')}
        </div>
      </div>
      
      <div>
        <h2 class="section-title" style="margin-bottom:1rem;">✅ Completed</h2>
        <div class="grid-auto">
          ${completed.map(m => matchDetailCard(m)).join('')}
        </div>
      </div>
    </div>
  </div>
  
  <script>
  function updateCountdowns() {
    document.querySelectorAll('[data-time]').forEach(el => {
      const target = new Date(el.dataset.time).getTime();
      const now = Date.now();
      const diff = target - now;
      if (diff <= 0) { el.innerHTML = '<span style="color:var(--live)">Started</span>'; return; }
      const h = Math.floor(diff/3600000), m = Math.floor((diff%3600000)/60000), s = Math.floor((diff%60000)/1000);
      el.textContent = String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    });
  }
  updateCountdowns(); setInterval(updateCountdowns, 1000);
  </script>
  `)
}

function matchDetailCard(m: Match): string {
  const statusClass = m.status === 'live' ? 'live' : m.status === 'completed' ? 'completed' : ''
  return `
  <div class="match-card ${statusClass}" style="position:relative;">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
      <span class="badge ${m.status === 'live' ? 'badge-live' : m.status === 'upcoming' ? 'badge-upcoming' : 'badge-completed'}">
        ${m.status === 'live' ? `<span class="live-dot"></span>LIVE ${m.minute}'` : m.status === 'upcoming' ? formatDate(m.kickoff) : 'Final'}
      </span>
      <span style="font-size:0.75rem; color:var(--text-muted);">${m.group ? `Group ${m.group}` : m.stage}</span>
    </div>
    
    <div class="teams-row" style="margin-bottom:0.75rem;">
      <div class="team">
        <div class="team-flag">${m.homeFlag}</div>
        <div class="team-name" style="font-size:0.95rem; font-weight:700;">${m.homeTeam}</div>
      </div>
      ${m.status !== 'upcoming' ? `
      <div class="score-box">
        <span class="score-num" style="color:${m.status === 'live' ? 'var(--live)' : 'var(--gold)'};">${m.homeScore}</span>
        <span class="score-sep">—</span>
        <span class="score-num" style="color:${m.status === 'live' ? 'var(--live)' : 'var(--gold)'};">${m.awayScore}</span>
      </div>` : `
      <div style="text-align:center;">
        <div style="font-size:0.7rem; color:var(--text-muted); margin-bottom:0.3rem;">Kickoff</div>
        <div style="font-family:'Orbitron',monospace; font-size:1.1rem; font-weight:700; background:rgba(255,255,255,0.08); padding:0.4rem 0.75rem; border-radius:8px;">${formatTime(m.kickoff)}</div>
        <div style="font-size:0.7rem; color:var(--cyan); margin-top:0.3rem;" data-time="${m.kickoff}">--:--:--</div>
      </div>`}
      <div class="team">
        <div class="team-flag">${m.awayFlag}</div>
        <div class="team-name" style="font-size:0.95rem; font-weight:700;">${m.awayTeam}</div>
      </div>
    </div>
    
    ${m.scorers && m.scorers.length > 0 ? `
    <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.5rem; padding-top:0.75rem; border-top:1px solid rgba(255,255,255,0.07);">
      ⚽ ${m.scorers.join(' · ')}
    </div>` : ''}
    
    <div style="display:flex; gap:0.5rem; margin-top:1rem; padding-top:0.75rem; border-top:1px solid rgba(255,255,255,0.07);">
      <span style="font-size:0.75rem; color:var(--text-muted);"><i class="fas fa-map-marker-alt"></i> ${m.venue}</span>
    </div>
    
    ${m.status === 'upcoming' ? `
    <a href="/predict/${m.id}" class="btn btn-primary btn-sm btn-full" style="margin-top:0.75rem;">
      <i class="fas fa-pencil-alt"></i> Make Prediction
    </a>` : ''}
  </div>`
}

function predictionPage(match: Match): string {
  const isLocked = match.status !== 'upcoming'
  
  return baseHTML(`Predict: ${match.homeTeam} vs ${match.awayTeam}`, `
  ${navBar('/matches')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem; max-width:700px; margin:0 auto;">
      
      <div style="text-align:center; margin-bottom:2rem;">
        <a href="/matches" style="color:var(--text-muted); font-size:0.875rem; text-decoration:none; display:inline-flex; align-items:center; gap:0.4rem; margin-bottom:1.5rem;">
          <i class="fas fa-arrow-left"></i> Back to Matches
        </a>
        <div class="badge ${isLocked ? 'badge-live' : 'badge-upcoming'}" style="margin:0 auto 1rem; width:fit-content;">
          ${isLocked ? '<span class="live-dot"></span>Predictions Locked' : '🔓 Predictions Open'}
        </div>
        <h1 class="orbitron" style="font-size:1.5rem; font-weight:900; margin-bottom:0.5rem;">${match.homeTeam} vs ${match.awayTeam}</h1>
        <p style="color:var(--text-muted); font-size:0.875rem;">${match.stage} · ${formatDate(match.kickoff)} · ${formatTime(match.kickoff)} · ${match.venue}</p>
        ${!isLocked ? `<div style="margin-top:1rem; font-size:0.85rem; color:var(--cyan);">⏰ Closes in: <span id="pred-countdown" data-time="${match.kickoff}" style="font-family:'Orbitron',monospace; font-weight:700;">--:--:--</span></div>` : ''}
      </div>
      
      <!-- Teams Visual -->
      <div class="glass-card" style="padding:2rem; margin-bottom:1.5rem;">
        <div class="teams-row" style="margin-bottom:1.5rem;">
          <div class="team" style="gap:0.75rem;">
            <div style="font-size:4rem;">${match.homeFlag}</div>
            <div style="font-size:1.1rem; font-weight:800;">${match.homeTeam}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Home</div>
          </div>
          <div style="text-align:center;">
            <div class="orbitron" style="font-size:1.5rem; font-weight:900; color:var(--text-muted);">VS</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.5rem;">${match.group ? 'Group '+match.group : match.stage}</div>
          </div>
          <div class="team" style="gap:0.75rem;">
            <div style="font-size:4rem;">${match.awayFlag}</div>
            <div style="font-size:1.1rem; font-weight:800;">${match.awayTeam}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">Away</div>
          </div>
        </div>
      </div>
      
      ${!isLocked ? `
      <form onsubmit="submitPrediction(event)">
        
        <!-- Score Prediction -->
        <div class="glass-card" style="padding:1.75rem; margin-bottom:1.25rem;">
          <h3 style="font-size:1rem; font-weight:700; margin-bottom:1.25rem; display:flex; align-items:center; gap:0.5rem;">
            ⚽ <span>Predict the Score</span>
            <span class="badge badge-gold" style="font-size:0.7rem;">+10 pts exact</span>
          </h3>
          <div class="score-input-box">
            <div style="flex:1; text-align:center;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.5rem;">${match.homeTeam} Goals</div>
              <input type="number" class="score-input" id="homeScore" min="0" max="20" value="0" required>
            </div>
            <div style="font-family:'Orbitron',monospace; font-size:2rem; font-weight:700; color:var(--text-muted); padding:0 1rem;">:</div>
            <div style="flex:1; text-align:center;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.5rem;">${match.awayTeam} Goals</div>
              <input type="number" class="score-input" id="awayScore" min="0" max="20" value="0" required>
            </div>
          </div>
          <div id="prediction-preview" style="text-align:center; margin-top:1rem; font-size:0.85rem; color:var(--text-muted);">
            Your prediction: <span id="pred-display" style="color:var(--gold); font-weight:700; font-family:'Orbitron',monospace;">0 - 0</span>
          </div>
        </div>
        
        <!-- Winner Selection -->
        <div class="glass-card" style="padding:1.75rem; margin-bottom:1.25rem;">
          <h3 style="font-size:1rem; font-weight:700; margin-bottom:1.25rem; display:flex; align-items:center; gap:0.5rem;">
            🏆 <span>Match Winner</span>
            <span class="badge badge-correct" style="font-size:0.7rem;">+3 pts</span>
          </h3>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:0.75rem;">
            ${[
              { val: 'home', flag: match.homeFlag, label: match.homeTeam },
              { val: 'draw', flag: '🤝', label: 'Draw' },
              { val: 'away', flag: match.awayFlag, label: match.awayTeam },
            ].map(w => `
            <label style="cursor:pointer;">
              <input type="radio" name="winner" value="${w.val}" style="display:none;" ${w.val === 'home' ? 'checked' : ''}>
              <div class="winner-option" data-val="${w.val}" onclick="selectWinner('${w.val}')" style="text-align:center; padding:1rem; background:rgba(255,255,255,0.05); border:2px solid rgba(255,255,255,0.1); border-radius:14px; cursor:pointer; transition:all 0.2s;" ${w.val === 'home' ? 'style="border-color:rgba(255,215,0,0.4);background:rgba(255,215,0,0.08);"' : ''}>
                <div style="font-size:1.8rem; margin-bottom:0.4rem;">${w.flag}</div>
                <div style="font-size:0.8rem; font-weight:600;">${w.label}</div>
              </div>
            </label>`).join('')}
          </div>
        </div>
        
        <!-- Bonus Predictions -->
        <div class="glass-card" style="padding:1.75rem; margin-bottom:1.25rem;">
          <h3 style="font-size:1rem; font-weight:700; margin-bottom:0.25rem; display:flex; align-items:center; gap:0.5rem;">
            ⭐ <span>Bonus Predictions</span>
            <span class="badge badge-gold" style="font-size:0.7rem;">Optional</span>
          </h3>
          <p style="color:var(--text-muted); font-size:0.8rem; margin-bottom:1.25rem;">Earn extra points with bonus predictions!</p>
          <div style="display:flex; flex-direction:column; gap:0.85rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
                <span>⚽ First Goal Scorer</span>
                <span class="badge badge-gold">+5 pts</span>
              </label>
              <input type="text" class="form-input" id="firstScorer" placeholder="e.g., Kylian Mbappé, Vinicius Jr...">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
                <span>🌟 Player of the Match</span>
                <span class="badge" style="background:rgba(167,139,250,0.15);color:#A78BFA;border:1px solid rgba(167,139,250,0.3);">+2 pts</span>
              </label>
              <input type="text" class="form-input" id="potm" placeholder="e.g., Erling Haaland...">
            </div>
            ${match.stage !== 'Group Stage' ? `
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
                <span>🥅 Penalty Winner (if needed)</span>
                <span class="badge badge-correct">+2 pts</span>
              </label>
              <select class="form-input" id="penaltyWinner">
                <option value="">No penalties expected</option>
                <option value="${match.homeTeam}">${match.homeTeam}</option>
                <option value="${match.awayTeam}">${match.awayTeam}</option>
              </select>
            </div>` : ''}
          </div>
        </div>
        
        <!-- Scoring Reference -->
        <div style="background:rgba(41,121,255,0.08); border:1px solid rgba(41,121,255,0.15); border-radius:14px; padding:1rem; margin-bottom:1.5rem;">
          <div style="font-size:0.8rem; color:var(--text-muted); font-weight:600; margin-bottom:0.5rem;">SCORING REFERENCE</div>
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:0.5rem; font-size:0.75rem; text-align:center;">
            <div><span style="color:#10B981; font-weight:700;">+10</span><div style="color:var(--text-muted);">Exact Score</div></div>
            <div><span style="color:#60A5FA; font-weight:700;">+3</span><div style="color:var(--text-muted);">Correct Winner</div></div>
            <div><span style="color:#EF4444; font-weight:700;">-2</span><div style="color:var(--text-muted);">Wrong</div></div>
          </div>
        </div>
        
        <button type="submit" class="btn btn-gold btn-full btn-lg">
          <i class="fas fa-check-circle"></i> Lock In My Prediction
        </button>
        <p style="text-align:center; font-size:0.75rem; color:var(--text-muted); margin-top:0.75rem;">
          <i class="fas fa-lock"></i> Predictions automatically lock at kickoff
        </p>
      </form>
      ` : `
      <div class="glass-card" style="padding:2rem; text-align:center; border-color:rgba(239,68,68,0.3);">
        <div style="font-size:3rem; margin-bottom:1rem;">🔒</div>
        <h3 style="font-size:1.2rem; font-weight:700; margin-bottom:0.5rem;">Predictions Locked</h3>
        <p style="color:var(--text-muted);">This match has already started. Predictions are locked.</p>
        ${match.homeScore !== null ? `
        <div style="margin-top:1.5rem; font-family:'Orbitron',monospace; font-size:2rem; font-weight:900; color:var(--gold);">
          ${match.homeScore} — ${match.awayScore}
        </div>
        <div style="color:var(--text-muted); margin-top:0.5rem;">${match.status === 'live' ? `LIVE ${match.minute}'` : 'Full Time'}</div>
        ` : ''}
        <a href="/matches" class="btn btn-primary" style="margin-top:1.5rem;">
          <i class="fas fa-arrow-left"></i> View All Matches
        </a>
      </div>
      `}
    </div>
  </div>
  
  <script>
  let selectedWinner = 'home';
  function selectWinner(val) {
    selectedWinner = val;
    document.querySelectorAll('.winner-option').forEach(el => {
      el.style.borderColor = 'rgba(255,255,255,0.1)';
      el.style.background = 'rgba(255,255,255,0.05)';
    });
    const sel = document.querySelector('[data-val="'+val+'"]');
    if(sel) { sel.style.borderColor = 'rgba(255,215,0,0.4)'; sel.style.background = 'rgba(255,215,0,0.08)'; }
  }
  selectWinner('home');
  
  function updatePredDisplay() {
    const h = document.getElementById('homeScore')?.value || '0';
    const a = document.getElementById('awayScore')?.value || '0';
    const el = document.getElementById('pred-display');
    if(el) el.textContent = h + ' — ' + a;
  }
  document.getElementById('homeScore')?.addEventListener('input', updatePredDisplay);
  document.getElementById('awayScore')?.addEventListener('input', updatePredDisplay);
  
  async function submitPrediction(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    const data = {
      matchId: '${match.id}',
      homeScore: parseInt(document.getElementById('homeScore').value),
      awayScore: parseInt(document.getElementById('awayScore').value),
      winner: selectedWinner,
      firstScorer: document.getElementById('firstScorer')?.value,
      potm: document.getElementById('potm')?.value,
    };
    try {
      const r = await fetch('/api/predict', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) });
      const d = await r.json();
      if(d.success) {
        showToast('Prediction locked! 🎯 Good luck!');
        setTimeout(()=>window.location.href='/dashboard', 1500);
      }
    } catch(err) { showToast('Error saving prediction', 'error'); }
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-check-circle"></i> Lock In My Prediction';
  }
  
  // Countdown
  function updateCountdown() {
    const el = document.getElementById('pred-countdown');
    if(!el) return;
    const target = new Date(el.dataset.time).getTime();
    const diff = target - Date.now();
    if(diff <= 0) { el.textContent = 'LOCKED'; el.style.color = 'var(--live)'; return; }
    const h = Math.floor(diff/3600000), m = Math.floor((diff%3600000)/60000), s = Math.floor((diff%60000)/1000);
    el.textContent = String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  }
  updateCountdown(); setInterval(updateCountdown, 1000);
  </script>
  `)
}

function profilePage(user: User, predictions: Prediction[]): string {
  const exactCount = predictions.filter(p => p.status === 'exact').length
  const correctCount = predictions.filter(p => p.status === 'correct').length
  const wrongCount = predictions.filter(p => p.status === 'wrong').length
  
  return baseHTML(`${user.name}'s Profile`, `
  ${navBar('/profile/1')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem;">
      
      <!-- Profile Header -->
      <div class="glass-card" style="padding:2rem; margin-bottom:2rem; position:relative; overflow:hidden;">
        <div style="position:absolute; inset:0; background:linear-gradient(135deg, rgba(10,61,143,0.3), rgba(255,215,0,0.05)); pointer-events:none;"></div>
        <div style="position:relative; display:flex; gap:2rem; flex-wrap:wrap; align-items:center;">
          <div style="text-align:center;">
            <div class="avatar" style="width:80px;height:80px;font-size:1.5rem;margin:0 auto 0.75rem;border-width:3px;">
              ${user.avatar}
            </div>
            <div style="font-family:'Orbitron',monospace; font-size:0.7rem; color:var(--gold);">RANK #${user.rank}</div>
          </div>
          <div style="flex:1;">
            <h1 style="font-size:1.75rem; font-weight:800; margin-bottom:0.25rem;">${user.name}</h1>
            <div style="color:var(--text-muted); font-size:0.875rem; margin-bottom:0.75rem;">${user.email}</div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              ${user.badges.map(b => `<span style="font-size:1.4rem;">${b}</span>`).join('')}
            </div>
            <div style="margin-top:0.75rem; color:var(--text-muted); font-size:0.8rem;">
              Joined ${new Date(user.joined).toLocaleDateString('en-US', {month:'long', year:'numeric'})}
            </div>
          </div>
          <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:0.75rem; text-align:center;">
            ${[
              { label: 'Points', value: user.points, color: 'var(--gold)' },
              { label: 'Accuracy', value: user.accuracy+'%', color: '#10B981' },
              { label: 'Exact Scores', value: user.correctScores, color: '#60A5FA' },
              { label: 'Streak', value: '🔥'+user.streak, color: '#F59E0B' },
            ].map(s => `
            <div style="background:rgba(255,255,255,0.05); border-radius:12px; padding:0.85rem;">
              <div style="font-family:'Orbitron',monospace; font-size:1.3rem; font-weight:900; color:${s.color};">${s.value}</div>
              <div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.2rem;">${s.label}</div>
            </div>`).join('')}
          </div>
        </div>
      </div>
      
      <div class="grid-2" style="gap:2rem;">
        <!-- Left: Stats -->
        <div>
          <!-- Prediction Breakdown -->
          <div style="margin-bottom:1.5rem;">
            <h2 class="section-title" style="margin-bottom:1rem;">📊 Prediction Breakdown</h2>
            <div class="glass-card" style="padding:1.5rem;">
              <div style="display:flex; flex-direction:column; gap:0.85rem;">
                ${[
                  { label: 'Exact Scores', count: exactCount, pts: exactCount * 10, color: '#10B981', pct: 84 },
                  { label: 'Correct Winners', count: correctCount, pts: correctCount * 3, color: '#60A5FA', pct: 65 },
                  { label: 'Wrong Predictions', count: wrongCount, pts: wrongCount * -2, color: '#EF4444', pct: 15 },
                  { label: 'Pending / Unresolved', count: 2, pts: 0, color: '#F59E0B', pct: 10 },
                ].map(r => `
                <div>
                  <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:0.4rem;">
                    <span style="color:${r.color}; font-weight:600;">${r.label}</span>
                    <span style="color:var(--text-muted);">${r.count} · <span style="color:${r.color}; font-weight:700;">${r.pts >= 0 ? '+' : ''}${r.pts} pts</span></span>
                  </div>
                  <div class="progress-bar"><div class="progress-fill" style="width:${r.pct}%; background:${r.color};"></div></div>
                </div>`).join('')}
              </div>
              
              <div style="margin-top:1.5rem; padding-top:1.25rem; border-top:1px solid rgba(255,255,255,0.08);">
                <canvas id="predChart" height="200"></canvas>
              </div>
            </div>
          </div>
          
          <!-- Badges & Trophies -->
          <div>
            <h2 class="section-title" style="margin-bottom:1rem;">🏅 Achievements</h2>
            <div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(140px,1fr)); gap:0.75rem;">
              ${[
                { icon: '🏆', name: 'Group Champion', earned: true },
                { icon: '🎯', name: 'Perfect Predictor', earned: true },
                { icon: '🔥', name: 'Hot Streak ×5', earned: true },
                { icon: '👑', name: 'King of Day', earned: true },
                { icon: '⚡', name: 'QF Legend', earned: false },
                { icon: '🌟', name: 'Tournament Hero', earned: false },
              ].map(b => `
              <div style="text-align:center; padding:1rem; background:${b.earned ? 'rgba(255,215,0,0.07)' : 'rgba(255,255,255,0.03)'}; border:1px solid ${b.earned ? 'rgba(255,215,0,0.25)' : 'rgba(255,255,255,0.06)'}; border-radius:12px; opacity:${b.earned ? '1' : '0.45'};">
                <div style="font-size:1.8rem; margin-bottom:0.4rem;">${b.icon}</div>
                <div style="font-size:0.75rem; font-weight:600; color:${b.earned ? 'var(--gold)' : 'var(--text-muted)'};">${b.name}</div>
                ${!b.earned ? '<div style="font-size:0.65rem; color:var(--text-muted); margin-top:0.2rem;">Locked</div>' : ''}
              </div>`).join('')}
            </div>
          </div>
        </div>
        
        <!-- Right: History -->
        <div>
          <h2 class="section-title" style="margin-bottom:1rem;">📋 Prediction History</h2>
          <div style="display:flex; flex-direction:column; gap:0.75rem;">
            ${mockMatches.filter(m => m.status !== 'upcoming').map(m => {
              const pred = predictions.find(p => p.matchId === m.id)
              return `
              <div style="background:rgba(13,21,40,0.9); border:1px solid rgba(255,255,255,0.07); border-radius:14px; padding:1rem; transition:all 0.2s;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
                  <span style="font-size:0.75rem; color:var(--text-muted);">${m.stage}</span>
                  <span class="badge ${m.status === 'live' ? 'badge-live' : 'badge-completed'}">${m.status === 'live' ? 'LIVE' : 'Final'}</span>
                </div>
                <div style="display:flex; align-items:center; gap:0.5rem; justify-content:space-between;">
                  <div style="display:flex; align-items:center; gap:0.5rem; flex:1;">
                    <span>${m.homeFlag}</span>
                    <span style="font-weight:600; font-size:0.85rem;">${m.homeTeam}</span>
                  </div>
                  <div style="text-align:center; padding:0.25rem 0.75rem; background:rgba(255,215,0,0.1); border-radius:8px; font-family:'Orbitron',monospace; font-weight:900; color:var(--gold); font-size:1rem;">
                    ${m.homeScore ?? '?'} — ${m.awayScore ?? '?'}
                  </div>
                  <div style="display:flex; align-items:center; gap:0.5rem; flex:1; justify-content:flex-end;">
                    <span style="font-weight:600; font-size:0.85rem;">${m.awayTeam}</span>
                    <span>${m.awayFlag}</span>
                  </div>
                </div>
                ${pred ? `
                <div style="margin-top:0.75rem; padding-top:0.75rem; border-top:1px solid rgba(255,255,255,0.07); display:flex; justify-content:space-between; align-items:center;">
                  <span style="font-size:0.8rem; color:var(--text-muted);">Your pick: <strong style="color:white;">${pred.homeScore}-${pred.awayScore}</strong></span>
                  <div style="display:flex; align-items:center; gap:0.5rem;">
                    <span class="badge ${pred.status === 'exact' ? 'badge-exact' : pred.status === 'correct' ? 'badge-correct' : pred.status === 'pending' ? 'badge-gold' : 'badge-wrong'}">
                      ${pred.status === 'exact' ? '🎯 Exact' : pred.status === 'correct' ? '✅ Winner' : pred.status === 'pending' ? '⏳ Pending' : '❌ Wrong'}
                    </span>
                    ${pred.points !== undefined ? `<span style="font-family:'Orbitron',monospace; font-size:0.85rem; font-weight:900; color:${pred.points > 0 ? '#10B981' : '#EF4444'};">${pred.points > 0 ? '+' : ''}${pred.points}</span>` : ''}
                  </div>
                </div>` : `
                <div style="margin-top:0.75rem; padding-top:0.75rem; border-top:1px solid rgba(255,255,255,0.07); font-size:0.8rem; color:var(--text-muted);">
                  No prediction submitted
                </div>`}
              </div>`
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  </div>
  
  <script>
  // Accuracy Doughnut Chart
  const ctx = document.getElementById('predChart')?.getContext('2d');
  if(ctx) {
    new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Exact Score', 'Correct Winner', 'Wrong'],
        datasets: [{ data: [${exactCount}, ${correctCount}, ${wrongCount}], backgroundColor: ['#10B981', '#3B82F6', '#EF4444'], borderWidth: 0, hoverOffset: 6 }]
      },
      options: {
        responsive: true, cutout: '72%',
        plugins: {
          legend: { position: 'bottom', labels: { color: '#94A3B8', font: { size: 11 }, padding: 16 } }
        }
      }
    });
  }
  </script>
  `)
}

function adminPage(users: User[], matches: Match[]): string {
  const totalPredictions = Object.values(mockPredictions).flat().length
  
  return baseHTML('Admin Panel', `
  ${navBar('/admin')}
  <div class="page-wrapper">
    <div class="container" style="padding-top:2rem; padding-bottom:2rem;">
      
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:2rem; flex-wrap:wrap; gap:1rem;">
        <div>
          <h1 class="orbitron" style="font-size:1.75rem; font-weight:900; color:var(--gold);">⚙️ Admin Panel</h1>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-top:0.25rem;">League management & tournament control</p>
        </div>
        <span class="badge badge-gold"><i class="fas fa-shield-alt"></i> Administrator</span>
      </div>
      
      <!-- Admin Stats -->
      <div class="grid-4" style="margin-bottom:2rem;">
        ${[
          { icon: '👥', label: 'Total Players', value: users.length, color: '#60A5FA' },
          { icon: '⚽', label: 'Total Matches', value: matches.length, color: 'var(--gold)' },
          { icon: '📊', label: 'Predictions Made', value: totalPredictions * 12, color: '#10B981' },
          { icon: '🔴', label: 'Live Matches', value: matches.filter(m=>m.status==='live').length, color: '#EF4444' },
        ].map(s => `
        <div class="admin-stat">
          <div style="font-size:1.75rem; margin-bottom:0.5rem;">${s.icon}</div>
          <div style="font-family:'Orbitron',monospace; font-size:2rem; font-weight:900; color:${s.color};">${s.value}</div>
          <div style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px; margin-top:0.25rem;">${s.label}</div>
        </div>`).join('')}
      </div>
      
      <div class="grid-2" style="gap:2rem;">
        <!-- Left Column -->
        <div>
          <!-- Quick Actions -->
          <div style="margin-bottom:1.5rem;">
            <h2 class="section-title" style="margin-bottom:1rem;">⚡ Quick Actions</h2>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
              ${[
                { icon: 'fa-sync-alt', label: 'Refresh Fixtures', color: '#60A5FA' },
                { icon: 'fa-calculator', label: 'Recalculate Pts', color: '#10B981' },
                { icon: 'fa-user-plus', label: 'Invite Player', color: 'var(--gold)' },
                { icon: 'fa-download', label: 'Export CSV', color: '#A78BFA' },
                { icon: 'fa-edit', label: 'Override Score', color: '#F59E0B' },
                { icon: 'fa-redo', label: 'Reset Stage', color: '#EF4444' },
              ].map(a => `
              <button onclick="showToast('${a.label} executed!')" class="btn btn-outline" style="justify-content:flex-start; gap:0.75rem;">
                <i class="fas ${a.icon}" style="color:${a.color}; width:16px;"></i> ${a.label}
              </button>`).join('')}
            </div>
          </div>
          
          <!-- Invite Codes -->
          <div style="margin-bottom:1.5rem;">
            <h2 class="section-title" style="margin-bottom:1rem;">🔑 Invite Codes</h2>
            <div class="glass-card" style="padding:1.25rem;">
              <div style="display:flex; flex-direction:column; gap:0.5rem;">
                ${['WORLD2026', 'FIFA2026', 'PREDICT26', 'GOALS2026'].map(code => `
                <div style="display:flex; align-items:center; justify-content:space-between; padding:0.65rem 1rem; background:rgba(255,215,0,0.06); border:1px solid rgba(255,215,0,0.2); border-radius:10px;">
                  <span style="font-family:'Orbitron',monospace; font-weight:700; color:var(--gold); letter-spacing:2px; font-size:0.9rem;">${code}</span>
                  <div style="display:flex; gap:0.4rem;">
                    <button onclick="navigator.clipboard.writeText('${code}');showToast('Code copied!')" class="btn btn-outline btn-sm"><i class="fas fa-copy"></i></button>
                    <button onclick="showToast('Code deactivated!')" class="btn btn-danger btn-sm"><i class="fas fa-times"></i></button>
                  </div>
                </div>`).join('')}
              </div>
              <button onclick="showToast('New code: GOAL'+Math.random().toString(36).substr(2,4).toUpperCase()+'26 generated!')" class="btn btn-primary btn-full" style="margin-top:1rem;">
                <i class="fas fa-plus"></i> Generate New Code
              </button>
            </div>
          </div>
          
          <!-- Scoring Rules -->
          <div>
            <h2 class="section-title" style="margin-bottom:1rem;">📋 Scoring Rules</h2>
            <div class="glass-card" style="padding:1.25rem;">
              <div style="display:flex; flex-direction:column; gap:0.65rem;">
                ${[
                  { label: 'Exact Score', pts: 10, color: '#10B981' },
                  { label: 'Correct Winner', pts: 3, color: '#60A5FA' },
                  { label: 'Wrong Prediction', pts: -2, color: '#EF4444' },
                  { label: 'First Scorer Bonus', pts: 5, color: '#F59E0B' },
                  { label: 'Penalty Winner Bonus', pts: 2, color: '#A78BFA' },
                  { label: 'Perfect Day Bonus', pts: 5, color: 'var(--gold)' },
                ].map(r => `
                <div style="display:flex; align-items:center; justify-content:space-between; padding:0.5rem 0.75rem; background:rgba(255,255,255,0.04); border-radius:8px;">
                  <span style="font-size:0.875rem;">${r.label}</span>
                  <div style="display:flex; align-items:center; gap:0.5rem;">
                    <input type="number" value="${r.pts}" style="width:60px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.1); border-radius:6px; padding:0.3rem 0.5rem; color:${r.color}; text-align:center; font-family:'Orbitron',monospace; font-weight:700; outline:none; font-size:0.9rem;">
                    <span style="font-size:0.75rem; color:var(--text-muted);">pts</span>
                  </div>
                </div>`).join('')}
              </div>
              <button onclick="showToast('Scoring rules saved! ✅')" class="btn btn-gold btn-full" style="margin-top:1rem;">
                <i class="fas fa-save"></i> Save Rules
              </button>
            </div>
          </div>
        </div>
        
        <!-- Right Column -->
        <div>
          <!-- Player Management -->
          <div style="margin-bottom:1.5rem;">
            <h2 class="section-title" style="margin-bottom:1rem;">👥 Player Management</h2>
            <div style="display:flex; flex-direction:column; gap:0.5rem;">
              ${users.map(u => `
              <div style="display:flex; align-items:center; gap:0.75rem; padding:0.75rem 1rem; background:rgba(13,21,40,0.9); border:1px solid rgba(255,255,255,0.07); border-radius:12px;">
                <div class="avatar" style="width:36px;height:36px;font-size:0.75rem;">${u.avatar}</div>
                <div style="flex:1;">
                  <div style="font-size:0.875rem; font-weight:600;">${u.name}</div>
                  <div style="font-size:0.7rem; color:var(--text-muted);">${u.email}</div>
                </div>
                <div style="font-family:'Orbitron',monospace; font-size:0.85rem; color:var(--gold); font-weight:700;">${u.points}pts</div>
                <div style="display:flex; gap:0.25rem;">
                  <button onclick="showToast('Viewing ${u.name} stats')" class="btn btn-outline btn-sm" style="padding:0.35rem 0.6rem;"><i class="fas fa-eye"></i></button>
                  <button onclick="showToast('${u.name} banned from league')" class="btn btn-danger btn-sm" style="padding:0.35rem 0.6rem;"><i class="fas fa-ban"></i></button>
                </div>
              </div>`).join('')}
            </div>
          </div>
          
          <!-- Match Override -->
          <div>
            <h2 class="section-title" style="margin-bottom:1rem;">⚽ Match Score Override</h2>
            <div class="glass-card" style="padding:1.5rem;">
              <div class="form-group">
                <label class="form-label">Select Match</label>
                <select class="form-input" id="overrideMatch">
                  ${matches.map(m => `<option value="${m.id}">${m.homeTeam} vs ${m.awayTeam} (${m.status})</option>`).join('')}
                </select>
              </div>
              <div style="display:grid; grid-template-columns:1fr auto 1fr; gap:0.75rem; align-items:end;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Home Score</label>
                  <input type="number" class="form-input" id="overrideHome" value="0" min="0" max="20" style="text-align:center; font-family:'Orbitron',monospace; font-size:1.2rem; font-weight:700;">
                </div>
                <div style="font-family:'Orbitron',monospace; font-size:1.5rem; color:var(--text-muted); padding-bottom:0.75rem; text-align:center;">—</div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Away Score</label>
                  <input type="number" class="form-input" id="overrideAway" value="0" min="0" max="20" style="text-align:center; font-family:'Orbitron',monospace; font-size:1.2rem; font-weight:700;">
                </div>
              </div>
              <button onclick="showToast('Score overridden and points recalculated! ✅')" class="btn btn-danger btn-full" style="margin-top:1rem;">
                <i class="fas fa-edit"></i> Override & Recalculate
              </button>
              <p style="font-size:0.7rem; color:var(--text-muted); margin-top:0.5rem; text-align:center;">
                ⚠️ This will instantly recalculate all player points
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  `)
}

function getBaseCSS(): string {
  return `
  :root { --gold:#FFD700; --gold-dark:#B8860B; --blue:#0A3D8F; --blue-light:#1565C0; --blue-bright:#2979FF; --cyan:#00E5FF; --dark:#060B18; --dark2:#0D1528; --dark3:#111827; --glass:rgba(255,255,255,0.05); --glass-border:rgba(255,255,255,0.1); --text:#E2E8F0; --text-muted:#94A3B8; --success:#10B981; --danger:#EF4444; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Inter',sans-serif; background:var(--dark); color:var(--text); min-height:100vh; }
  .orbitron { font-family:'Orbitron',monospace; }
  .glass-card { background:rgba(13,21,40,0.8); backdrop-filter:blur(20px); border:1px solid rgba(255,215,0,0.15); border-radius:16px; }
  .btn { display:inline-flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1.5rem; border-radius:10px; font-weight:600; font-size:0.9rem; cursor:pointer; border:none; text-decoration:none; transition:all 0.2s ease; font-family:'Inter',sans-serif; }
  .btn-gold { background:linear-gradient(135deg,#B8860B,#FFD700); color:#060B18; }
  .btn-primary { background:linear-gradient(135deg,#0A3D8F,#2979FF); color:white; }
  .btn-outline { background:transparent; border:1px solid rgba(255,255,255,0.1); color:var(--text); }
  .btn-danger { background:linear-gradient(135deg,#991B1B,#EF4444); color:white; }
  .btn-full { width:100%; }
  .btn-sm { padding:0.5rem 1rem; font-size:0.8rem; }
  .btn-lg { padding:1rem 2.5rem; font-size:1.05rem; }
  .form-group { margin-bottom:1.25rem; }
  .form-label { display:block; margin-bottom:0.5rem; font-size:0.85rem; font-weight:500; color:var(--text-muted); }
  .form-input { width:100%; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1); border-radius:10px; padding:0.75rem 1rem; color:var(--text); font-size:0.9rem; transition:all 0.2s; outline:none; font-family:'Inter',sans-serif; }
  .form-input:focus { border-color:var(--gold); }
  .form-input::placeholder { color:var(--text-muted); }
  .bg-effects { position:fixed; inset:0; pointer-events:none; z-index:0; overflow:hidden; }
  .bg-orb { position:absolute; border-radius:50%; filter:blur(120px); opacity:0.08; }
  .bg-orb-1 { width:600px; height:600px; background:#0A3D8F; top:-200px; left:-100px; }
  .bg-orb-2 { width:500px; height:500px; background:#FFD700; top:40%; right:-100px; }
  .auth-container { min-height:100vh; display:flex; align-items:center; justify-content:center; padding:2rem; background:radial-gradient(ellipse at 20% 50%, rgba(10,61,143,0.4) 0%, transparent 50%), linear-gradient(180deg,#060B18,#0D1528); }
  .auth-card { width:100%; max-width:420px; background:rgba(13,21,40,0.95); border:1px solid rgba(255,215,0,0.2); border-radius:24px; padding:2.5rem; }
  .auth-logo { text-align:center; margin-bottom:2rem; }
  .auth-title { font-family:'Orbitron',monospace; font-size:1.4rem; font-weight:900; color:var(--gold); }
  .toast { position:fixed; bottom:2rem; right:2rem; z-index:9999; background:rgba(16,185,129,0.95); border:1px solid rgba(255,255,255,0.2); border-radius:12px; padding:1rem 1.5rem; color:white; font-weight:600; backdrop-filter:blur(20px); transform:translateX(120%); transition:transform 0.3s ease; display:flex; align-items:center; gap:0.75rem; }
  .toast.show { transform:translateX(0); }
  .toast.error { background:rgba(239,68,68,0.95); }
  `
}

export default app
