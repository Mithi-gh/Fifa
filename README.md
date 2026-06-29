# ⚽ FIFA 2026 Prediction League

## Project Overview
**Private prediction league for FIFA World Cup 2026** — a premium, competitive platform where a group of friends predict match results and compete on a live leaderboard.

## 🌐 Live URL
**App**: https://3000-i5vm22zuzmsr4bac1ayv1-3844e1b6.sandbox.novita.ai

## 📄 All Pages

| Page | URL | Description |
|------|-----|-------------|
| Landing | `/` | Hero, features, scoring rules, CTA |
| Login | `/login` | Email + Google login |
| Register | `/register` | Invite code registration |
| Dashboard | `/dashboard` | Today's matches, live scores, leaderboard |
| Match Centre | `/matches` | All fixtures, live & completed |
| Predict Match | `/predict/:matchId` | Score/winner/bonus prediction form |
| Leaderboard | `/leaderboard` | Full rankings with podium & filters |
| User Profile | `/profile/:userId` | Stats, history, badges, chart |
| Admin Panel | `/admin` | Manage league, players, scores |

## 🔑 Demo Invite Codes
`WORLD2026` · `FIFA2026` · `PREDICT26` · `GOALS2026`

## 💡 Demo Login
Email: `mithilesh@example.com` (any from the mock list)

## 🏆 Scoring System
| Prediction | Points |
|-----------|--------|
| Exact Score | +10 |
| Correct Winner | +3 |
| Wrong Prediction | -2 |
| First Goal Scorer Bonus | +5 |
| Penalty Winner Bonus | +2 |
| Perfect Day Bonus | +5 |

## 🎨 Design Features
- **Dark theme** with blue & gold accents
- **Glassmorphism** cards with backdrop blur
- **Animated** hero, floating trophy, particle background
- **Live countdown** timers per match
- **Live dot** indicators for in-progress matches
- **Podium visualization** on leaderboard
- **Doughnut chart** for prediction accuracy on profile
- **Responsive** with mobile bottom navigation

## 🚀 Tech Stack
- **Backend**: Hono (Cloudflare Workers edge runtime)
- **Build**: Vite + TypeScript
- **Deployment**: Cloudflare Pages
- **UI**: Pure HTML/CSS with CDN libraries (Chart.js, FontAwesome)
- **Fonts**: Inter + Orbitron (Google Fonts)

## 📊 Data Architecture
- **Users**: id, name, points, correctScores, rank, streak, badges, accuracy
- **Matches**: id, teams, kickoff, status (upcoming/live/completed), scores, scorers
- **Predictions**: matchId, userId, homeScore, awayScore, winner, bonuses, status, points
- **Mock data**: 8 players, 8 matches (mix of upcoming/live/completed)

## 🔧 API Endpoints
- `GET /api/matches` — All matches
- `GET /api/leaderboard?filter=overall` — Ranked users
- `GET /api/user/:id` — User details
- `GET /api/predictions/:userId` — User's predictions
- `POST /api/login` — Authenticate user
- `POST /api/register` — Register with invite code
- `POST /api/predict` — Submit prediction

## 🔮 Production Roadmap
1. **Supabase** integration for real auth + database
2. **API-Football** (api-football.com) for live fixture data
3. **Cloudflare D1** for persistent predictions & scores
4. **Cloudflare KV** for session management
5. **Cron jobs** via Cloudflare Workers to refresh scores every 5 minutes
6. **WebSocket** or polling for real-time leaderboard updates

## Deployment Status
- **Platform**: Cloudflare Pages (Edge Runtime)
- **Status**: ✅ Running in sandbox
- **Last Updated**: 2026-06-29
