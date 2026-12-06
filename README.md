# Daily Quester MVP

The bare-bones MVP is a static web app that runs locally without a build step or paid services.

## Run locally

From this folder, use any local static server. With Python installed:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

The app stores demo data in the browser's `localStorage`, so quests and points persist between refreshes on the same browser. Use the browser's site storage controls to reset the demo.

## MVP features

- View a friend group dashboard and leaderboard.
- Add quests with descriptions and point values.
- Choose an available quest randomly.
- Mark quests complete and award points to the demo user.
- Responsive desktop/mobile layout.

## Future Supabase/Vercel migration

This first version intentionally has no backend. The data objects in `app.js` map directly to the `User`, `Group`, `Quest`, and `PointTransaction` tables described in `SPECIFICATION.md`. A future implementation can replace the `localStorage` read/write calls with Supabase queries and deploy these static files through Vercel.
