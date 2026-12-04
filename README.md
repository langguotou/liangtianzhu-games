# Backend API

Node.js backend for Liangtianzhu Games.

## Features

- User registration and JWT authentication
- Score submission and leaderboards per game
- Level progression save/load
- Global and per-game rankings

## Local development

```bash
npm install
cp .env.example .env   # then fill in MONGODB_URI and JWT_SECRET
npm run dev
```

Requires a MongoDB instance (local or MongoDB Atlas).

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | – | Create account |
| POST | `/api/auth/login` | – | Get JWT |
| GET | `/api/auth/me` | ✓ | Current user |
| POST | `/api/scores` | ✓ | Submit a score |
| GET | `/api/scores/leaderboard/:gameKey` | – | Top scores for a game |
| GET | `/api/scores/me` | ✓ | Your score history |
| PUT | `/api/progress/:gameKey` | ✓ | Save level progress |
| GET | `/api/progress/:gameKey` | ✓ | Load level progress |
| GET | `/api/progress` | ✓ | All progress |

## Deploy on Render

`render.yaml` in this folder defines the web service. On first deploy Render
will ask for `MONGODB_URI`, `JWT_SECRET` and `FRONTEND_URL`.
