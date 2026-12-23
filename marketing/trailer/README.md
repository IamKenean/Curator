# Curator trailer

Storyboard: `../TRAILER-STORYBOARD.md`. Finished video: `../curator-trailer-v2.mp4`.
Needs Docker Desktop, Chrome, Node, and Python with numpy. Nothing here touches the live database.

```powershell
npm install
npm --prefix ../../Curator run db:local:start
node capture/seed.mjs        # adds the cast (@trailer.test) to the local database; re-run before every full reshoot
# release web build of the app, pointed at the local database (values from: npx supabase@3.7.0 status -o env)
$env:LOCAL_SUPABASE_URL="..."; $env:LOCAL_SUPABASE_ANON_KEY="..."
npx expo export --platform web --output-dir ../marketing/trailer/out/web   # run this one from Curator/
node capture/shoot.mjs       # or: node capture/shoot.mjs send vote. The lines are reel1, reel2, reel3
python score.py              # writes public/score.wav
npm run studio               # preview and edit
npm run render               # writes out/curator-trailer.mp4
```

- Timing lives in `src/timeline.json` (18 frames = one beat). `score.py` and the edit both read it; change a tap there and in `capture/shoot.mjs`.
- Words and camera moves: `src/Trailer.tsx`.
- Remove the cast: `Get-Content capture/unseed.sql | docker exec -i supabase_db_curator psql -U postgres -d postgres`
