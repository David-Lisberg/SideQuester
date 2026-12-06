# Deployment plan

The repository is organized into `frontend/`, `backend/`, `database/`, and `docs/`. Deployment configuration remains at the root: `Dockerfile`, `render.yaml`, and `vercel.json`.

## Important status

The current Go repository still uses SQLite for local development. The Supabase schema is prepared, but the Go data repository must be switched to a Postgres/Supabase implementation before deploying the backend with durable production data. Do not deploy the current SQLite backend as the final production database: container filesystems can be reset during redeploys.

## Supabase

1. Create a Supabase project.
2. Open SQL Editor.
3. Run [`supabase_schema.sql`](../database/supabase_schema.sql).
4. Open the project Connect panel and copy the Session pooler connection string. Use `sslmode=require`.

Supabase recommends SSL and provides connection strings from the Connect panel. See the official [Supabase Postgres connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Supabase Storage for quest images

1. In Supabase, open **Storage** and create a bucket named `quest-images`.
2. Make the bucket public so group members can view completion images through feed URLs.
3. Add these Render environment variables:

   - `SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co`
   - `SUPABASE_SECRET_KEY=YOUR_SERVER_ONLY_SECRET_KEY`
   - `SUPABASE_STORAGE_BUCKET=quest-images`

Never put `SUPABASE_SECRET_KEY` in the Vercel frontend. Local development stores images under `uploads/` instead when these variables are absent. Image submissions are limited to image files up to 5 MB.

## Render backend

1. Push this repository to GitHub.
2. In Render, choose **New → Web Service** and connect the repository.
3. Choose Docker. Render will use `Dockerfile`.
4. Set these environment variables:

   - `PORT=10000`
   - `FRONTEND_URL=https://YOUR-VERCEL-DOMAIN.vercel.app`
   - `DATABASE_URL=YOUR_SUPABASE_SESSION_POOLER_CONNECTION_STRING`

5. Set the health check path to `/api/health`.
6. Deploy and copy the resulting `https://...onrender.com` URL.

Render web services must bind to the `PORT` environment variable; the backend already does this. See [Render web services](https://render.com/docs/web-services) and [Render environment variables](https://render.com/docs/configure-environment-variables).

## Vercel frontend

1. Before deploying, set `API_BASE` in `app.js` to the Render URL, or expose the same value as `window.DAILY_QUESTER_API_URL` before `app.js` loads:

   ```js
   window.DAILY_QUESTER_API_URL = "https://YOUR-RENDER-SERVICE.onrender.com";
   ```

2. In Vercel, choose **Add New → Project** and import the GitHub repository.
3. Use the repository root as the project root.
4. Select **Other** or leave the framework preset blank. No build command is required.
5. Deploy and copy the Vercel URL.
6. Update Render's `FRONTEND_URL` with the Vercel URL and redeploy the Render service.

Vercel serves the static files from `frontend/` using the included `vercel.json`. Before a separate Vercel deployment, set `API_BASE` in `frontend/app.js` to the Render URL. See [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json).
