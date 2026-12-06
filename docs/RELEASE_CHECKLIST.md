# Release checklist

## Local verification

- Run `gofmt -w backend/server.go`.
- Run `go test ./...`.
- Run `node --check frontend/app.js`.
- Start locally with `go run .\backend`.
- Test account creation and login in two separate browser tabs.
- Test group creation, search, joining, approval, and leaving.
- Test Admin and Member permissions.
- Test quest completion by two different users.
- Test required-image quests, preview, upload, and feed display.
- Test removing a feed submission and removing a user completion.

## Supabase production

- Run `database/supabase_schema.sql`.
- Create the public `quest-images` Storage bucket.
- Set `DATABASE_URL` with `sslmode=require`.
- Set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `SUPABASE_STORAGE_BUCKET` on Render.
- Never expose `SUPABASE_SECRET_KEY` to Vercel or the browser.

## Render and Vercel

- Confirm Render uses the root `Dockerfile`.
- Confirm Render health check is `/api/health`.
- Set `FRONTEND_URL` to the deployed frontend origin.
- Set the frontend API base URL to the Render service URL when deploying separately to Vercel.
- Test the deployed health endpoint after every backend release.
