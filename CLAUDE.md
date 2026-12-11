# Second Brain — notes for Claude Code

Personal single-user PWA (Next.js 16 App Router, React 19, TypeScript, plain CSS). Owner is a designer; keep UI calm, mobile-first, 5-tab bottom nav with a centre + button.

## Commands
- `npm run dev` — local dev on :3000, data in `data/db.json`
- `npm run build` — must pass before calling anything done
- `npm run vapid` — generate push keys

## Architecture
- Storage is ONE JSON document (`DB` in `lib/types.ts`). Read with `loadDb()`, write only through `mutate(fn)` in `lib/db.ts`. Supabase backend when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set.
- Dates are `YYYY-MM-DD` strings in `APP_TIMEZONE` (default Asia/Kolkata). Use helpers in `lib/dates.ts`, never `new Date().toISOString().slice(0,10)` for "today".
- Mutations from the UI are server actions in `app/actions.ts`; every one ends with `refresh()`.
- Person notes are markdown in `person.notesMd`. Never let AI rewrite the file: AI/rules only classify into `NOTE_CATEGORIES`, `lib/personmd.ts` inserts the bullet. Keep the canonical section order and the Quick read regeneration.
- Quick-add parsing: `lib/ai.ts` (Claude, optional) falls back to `lib/parse.ts` (rules). Both return `ParsedItem[]`; `applyItems()` in `lib/logic.ts` saves them.
- Auth: `proxy.ts` (Next 16's renamed middleware) guards pages with a cookie when `APP_PASSWORD` is set; API routes call `apiAuthorized()` (cookie or `Authorization: Bearer API_TOKEN`).
- Icons: Tabler webfont, `<i className="ti ti-NAME" />` or `<Icon name="NAME" />`.

## Conventions
- Sentence case for all UI text. No exclamation marks. Short labels.
- Prefer server components + `<form action={serverAction}>`; client components only where state is needed (`components/QuickAdd.tsx`, `PersonNote.tsx`, `GiftPlanner.tsx`, `AskBrain.tsx`, `PushManager.tsx`).
- Page `params`/`searchParams` are Promises in Next 16: `const { id } = await params`.
