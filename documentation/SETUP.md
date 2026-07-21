# MeetAlert AI — Setup

## 1. Create the Supabase project (you need to do this — requires your account)

1. Go to supabase.com, create a new project, wait for it to finish provisioning.
2. Open the SQL Editor and run the entire contents of `backend/schema.sql`.
3. Go to Project Settings -> API. Copy the **Project URL** and the **anon public** key
   (never the `service_role` key — that one must never appear in client code).

## 2. Configure the Chrome extension

Edit `chrome-extension/config.js` and replace the two placeholder values with
what you copied above:

```js
const MEETALERT_SUPABASE_URL = "https://YOUR-PROJECT-REF.supabase.co";
const MEETALERT_SUPABASE_ANON_KEY = "YOUR-ANON-PUBLIC-KEY";
```

Then load it into Chrome:

1. Open `chrome://extensions`.
2. Turn on "Developer mode" (top-right toggle).
3. Click "Load unpacked" and select the `chrome-extension` folder.
4. Reload the extension (circular arrow icon) any time you edit its files.

Join a real `meet.google.com/xxx-xxxx-xxx` call to test it. Open the popup and
the page's DevTools console (right-click the page -> Inspect) to see status logs.

## 3. Configure and run the dashboard

```
cd dashboard
cp .env.example .env
```

Edit `.env` with the same Supabase URL/anon key, then:

```
npm install
npm run dev
```

## 4. Deploy the dashboard (when you're ready)

The dashboard is a plain Vite + React app — Vercel auto-detects it, no config
file needed. In Vercel: import the `dashboard` folder as a project, and add
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` as Environment Variables in the
project settings (the `.env` file itself is gitignored and never uploaded).

## Known simplifications (documented on purpose, not bugs)

- **No teacher login yet.** The extension and dashboard both use the public
  Supabase `anon` key, so Row Level Security policies in `backend/schema.sql`
  are intentionally permissive. Adding Supabase Auth for teachers is the
  documented upgrade path — the `users.role` column already supports it.
- **Attentiveness % is a heuristic** (100 minus 5 points per logged alarm,
  floored at 0), not a true continuous-attention timeline, since the system
  only logs discrete alarm events rather than a second-by-second status feed.
- **One face per participant tab.** `numFaces: 1` in `chrome-extension/detector.js`
  — each browser only monitors the person using it, which matches how a Meet
  participant's own webcam works.
