# iOS widget

The widget runs in Scriptable (free, App Store), because a web app can't add widgets of its own.
One script, `scripts/widget.js`, draws every size: small, medium, large and the three lock screen shapes.

## Setup

1. Install Scriptable from the App Store.
2. In Scriptable, tap +, paste the whole of `scripts/widget.js` (raw file on GitHub), and name it "Second Brain".
3. Tap ▶. Enter your app address (the Vercel URL) and the `API_TOKEN` from Vercel. They stay in the iPhone keychain.
4. Use "Preview small / medium / large" to check it.
5. Home Screen: long press, +, Scriptable, pick a size, add it, then long press it, Edit widget, Script: Second Brain.
6. Lock screen: long press the lock screen, Customize, Lock Screen, add Scriptable, tap it, pick Second Brain.

To change the address or token later, run the script in Scriptable and pick "Change address or token".

## What it shows

- Small: rings for tasks (outer) and habits (inner), and the next timed item.
- Medium: today's top 3 on the left, habits and next item on the right.
- Large: greeting, rings, top 3 with labels, a late gift, the next trip, and mood faces.
- Lock screen: habit ring (circle), tasks and next item (rectangle), next item (inline).

Each part opens the matching screen in the app. iOS refreshes widgets roughly every 15 minutes or more.
If the app can't be reached, the widget shows the last copy it saved.

The data comes from `GET /api/today` (the `widget` field), with `Authorization: Bearer API_TOKEN`.
