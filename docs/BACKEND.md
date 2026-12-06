# Daily Quester Go backend

This local backend uses SQLite through the pure-Go `modernc.org/sqlite` driver. The database file is `dailyquester.db` by default.

## Run it

```powershell
$env:GOCACHE = "$PWD/.gocache"
go mod tidy
go run .\backend
```

The API and frontend are served together at `http://localhost:8080`. The API listens under `/api/...`, while the static pages are available at `/`, `/groups.html`, `/quests.html`, `/leaderboard.html`, and `/profile.html`.

If port 8080 is already in use, start on another port:

```powershell
$env:PORT = "8081"
go run .
```

## Endpoints

- `GET /api/health`
- `POST /api/auth/register` with `{ "username": "alex", "password": "at-least-8-chars" }`
- `POST /api/auth/login` with the same fields
- `GET /api/profile` with `Authorization: Bearer <token>`
- `GET /api/admin/users` for the local read-only database viewer

Registration and login return a temporary in-memory session token. User records remain in SQLite, but sessions reset when the server restarts.

The `UserRepository` keeps SQLite-specific queries isolated so a future Supabase repository can replace it without rewriting the HTTP handlers.

Open `http://localhost:8080/database.html` to view the stored user profiles. This viewer is intentionally local-development-only and does not display password hashes.
