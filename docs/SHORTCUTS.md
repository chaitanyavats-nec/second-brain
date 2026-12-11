# iPhone setup: Back Tap capture, daily sync and widget

You need the app online first (see README, "Put it online"). Have these two values ready:

- **Your app URL**, for example `https://second-brain-chai.vercel.app`
- **Your API token**: the `API_TOKEN` value from your environment variables

---

## 1. Triple-tap quick capture (about 3 seconds per note)

Opening a link from Shortcuts always lands in Safari, not the home-screen app, so this shortcut sends your note straight to the app without opening anything.

**Build the shortcut** (Shortcuts app → + → name it "Brain capture"):

| # | Action | Settings |
|---|---|---|
| 1 | **Dictate Text** | Stop listening: After Pause. (Use **Ask for Input** instead if you'd rather type.) |
| 2 | **Get Contents of URL** | URL: `https://YOUR-APP/api/capture` · Method: **POST** · Headers: `Authorization` = `Bearer YOUR_API_TOKEN` · Request Body: **JSON**, key `text` = *Dictated Text* |
| 3 | **Get Dictionary Value** | Get **Value** for key `summary` in *Contents of URL* |
| 4 | **Show Notification** | *Dictionary Value* |

Notes go to the **Inbox** on Home, already sorted, so you can confirm them. To save them straight away, use `https://YOUR-APP/api/capture?auto=1` in step 2.

**Link it to Back Tap:** Settings → Accessibility → Touch → Back Tap → **Triple Tap** → Brain capture.

Also works from the Action Button, Siri ("Hey Siri, Brain capture") and a Home Screen icon.

---

## 2. Daily calendar and contacts sync

This copies the next 14 days of calendar events into the Plan tab, and fills in birthdays and phone numbers for people already in your app.

**Build the shortcut** (name it "Brain sync"):

| # | Action | Settings |
|---|---|---|
| 1 | **Find Calendar Events** | Filter: Start Date *is in the next* 14 days · Sort by Start Date |
| 2 | **Repeat with Each** | (over *Calendar Events*) |
| 3 | ↳ **Text** | `Repeat Item.Title` `|` `Repeat Item.Start Date` `|` `Repeat Item.End Date` `|` `Repeat Item.Calendar` `|` `Repeat Item.Is All Day`. For both dates, tap the variable → Date Format **ISO 8601**, Include ISO 8601 Time on |
| 4 | **End Repeat** | |
| 5 | **Combine Text** | *Repeat Results* with **New Lines** → rename the variable to `EventsText` |
| 6 | **Find Contacts** | Filter: *Group is* Favourites (or any group you keep for close people) |
| 7 | **Repeat with Each** | (over *Contacts*) |
| 8 | ↳ **Text** | `Repeat Item.Name` `|` `Repeat Item.Birthday` `|` `Repeat Item.Phone Number` |
| 9 | **End Repeat** | |
| 10 | **Combine Text** | *Repeat Results* with **New Lines** → rename to `ContactsText` |
| 11 | **Get Contents of URL** | URL: `https://YOUR-APP/api/sync` · POST · Header `Authorization` = `Bearer YOUR_API_TOKEN` · JSON body: `eventsText` = *EventsText*, `contactsText` = *ContactsText* |

Contacts only update people who already exist in the app. To create new people from that group too, add a JSON key `createPeople` (Boolean) = **true**.

**Run it every morning:** Shortcuts → Automation → + → **Time of Day** 7:00 AM, Daily → **Run Immediately** → Brain sync.

### What can't be synced

iOS doesn't let any app or shortcut read **call history**, WhatsApp or iMessage. Log contact instead with **Talked today** on a person's page, or triple-tap and say "talked to Riya, she got the job".

---

## 3. Home Screen and Lock Screen widget (Scriptable)

1. Install **Scriptable** from the App Store.
2. Open the file `scriptable/second-brain-widget.js` from this project, copy everything.
3. Scriptable → + → paste → set `BASE_URL` and `TOKEN` at the top → rename the script **Second Brain**.
4. Home Screen → long-press → + → Scriptable → small or medium → add it → long-press it → **Edit Widget** → Script: **Second Brain**.
5. Lock Screen: customise → add a Scriptable **rectangular** widget → same script.

Tapping the widget opens the app in Safari. iOS decides how often widgets refresh (roughly every 15 to 30 minutes).

---

## 4. Install the app itself

Open your app URL in **Safari** → Share → **Add to Home Screen**. Open it from the Home Screen icon, go to **Brain → Settings → Turn on notifications**.
