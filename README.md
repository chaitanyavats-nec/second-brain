# Second Brain

A personal web app (PWA) for your iPhone: people and what they like, tasks, a calendar, habits, gift reminders and an idea parking lot. Built with Next.js.

**Tabs:** Home · People · **+** (quick add) · Plan (agenda, tasks, habits) · Brain (search, ask, ideas, weekly review)

---

## Run it on your Windows PC

You need **Node.js 20 or newer** (https://nodejs.org, LTS installer).

```powershell
cd D:\VSCode\second-brain
npm install
npm run dev
```

Open http://localhost:3000. Data saves to `data\db.json`. Tap **Load examples** on Home to look around with sample data.

To open it on your phone on the same Wi-Fi: run `npm run dev -- -H 0.0.0.0`, find your PC's IP with `ipconfig`, then open `http://<that-ip>:3000` in Safari. (Push notifications and Add to Home Screen need HTTPS, so for daily use put it online.)

---

## Put it online (free): Supabase + Vercel

1. **Supabase** (database): create a free project at https://supabase.com → SQL Editor → paste and run `supabase/schema.sql`. Then Project Settings → API: copy the **Project URL** and the **service_role** key.
2. **GitHub**: push this folder to a private repo.
3. **Vercel**: https://vercel.com → Add New Project → import the repo. Under **Environment Variables** add:

   | Name | Value |
   |---|---|
   | `APP_PASSWORD` | the password you'll type to unlock the app |
   | `API_TOKEN` | a long random string (for Shortcuts and the widget) |
   | `SUPABASE_URL` | from step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | from step 1 |
   | `APP_TIMEZONE` | `Asia/Kolkata` |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | run `npm run vapid` and copy both |
   | `VAPID_SUBJECT` | `mailto:your@email.com` |
   | `CRON_SECRET` | another random string |
   | `ANTHROPIC_API_KEY` | optional, see below |

   A quick way to make random strings in PowerShell: `[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')`

4. Deploy. On your iPhone open the URL in **Safari** → Share → **Add to Home Screen**.
5. Set up the triple-tap capture, daily sync and widget: **docs/SHORTCUTS.md**.

### Notifications

- **Morning digest:** `vercel.json` runs `/api/cron/nudges` once a day at 08:00 IST (Vercel's free plan allows daily cron jobs).
- **Habit nudges at their own times** need the check to run hourly. Use https://cron-job.org (free): call `https://YOUR-APP/api/cron/nudges` every hour with header `Authorization: Bearer <API_TOKEN>`.
- In the app: Brain → Settings → **Turn on notifications** (must be opened from the Home Screen icon on iPhone).

---

## AI (optional)

Without a key, a rule-based parser sorts quick-add text and person notes. It handles things like "Riya hates coriander, wants a film camera", "Arjun's bday 14 Mar, order a grinder", "gym 3x a week" and "call Mom every Sunday".

With `ANTHROPIC_API_KEY` set (https://console.anthropic.com), Claude handles messier sentences, suggests 3 specific gifts per person, and answers "Ask your brain" questions. The default model is Haiku, the cheapest; at your volume that costs a few rupees a month. If a call fails, the app falls back to the rules.

---

## How things work

| Feature | Where |
|---|---|
| One-file storage (local JSON or a Supabase row) | `lib/db.ts` |
| Person markdown files: sections, dedupe, contradiction → History, Quick read | `lib/personmd.ts` |
| Rule parser + date understanding | `lib/parse.ts`, `lib/dates.ts` |
| AI parser, gift ideas, Q&A | `lib/ai.ts` |
| Top 3, habits ("never miss twice"), agenda, gifts to order | `lib/logic.ts` |
| Every button and form | `app/actions.ts` |
| Shortcut / widget / cron endpoints | `app/api/*` |

### API (all need `Authorization: Bearer <API_TOKEN>` once a password is set)

| Endpoint | Use |
|---|---|
| `POST /api/capture` `{"text": "..."}` | Back Tap capture. Add `?auto=1` to file straight away |
| `POST /api/sync` | Calendar events and contacts from Shortcuts |
| `GET /api/today` | Summary for the Scriptable widget |
| `GET /api/cron/nudges` | Sends due notifications |
| `GET /api/export` | Download everything as JSON |
| `GET /api/people/:id/md` | Download one person's markdown file |

---

## Back up

Brain → Settings → **Export all data** downloads everything (including every person's markdown) as one JSON file. Locally, `data\db.json` is the whole database, so copying it is a full backup.
