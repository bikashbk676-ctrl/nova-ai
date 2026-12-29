# NOVA AI – Your Personal Intelligence
*Your Personal AI. Your Smarter Future.*

## Setup (Windows, macOS or Linux)
1. Install **Node.js 22.13 or newer** from nodejs.org.
2. In the `nova-ai` folder, open a terminal:
   ```
   cd web
   npm install
   npm run build
   cd ../server
   npm install
   copy .env.example .env        (macOS/Linux: cp .env.example .env)
   ```
3. Open `server/.env` and set `AI_API_KEY` (from your AI provider; API use is normally billed separately from chat app plans).
4. `npm start`, then open http://localhost:8787 and create an account.

Without a key, everything except AI chat still works (built-in lessons, quizzes, template plans).
An `ExperimentalWarning` about SQLite on some Node versions is expected.

### Environment variables (`server/.env`)
| Name | Purpose |
|---|---|
| `AI_PROVIDER` | `anthropic` (default) or `openai` for any OpenAI-compatible service |
| `AI_API_KEY` | Secret key. Stays on the server |
| `AI_MODEL` | Optional for Anthropic, required for `openai` |
| `AI_BASE_URL` | Only for another compatible service |
| `PORT`, `DB_PATH` | Server port and database file |
| `TRUST_PROXY` | `1` behind an HTTPS proxy or tunnel |

### Development
Run `npm run dev` in `server` and in `web` (two terminals), then open http://localhost:5173.
Tests: `cd server && npm test`.

## Use it on a phone
Phones need **HTTPS** for the microphone, notifications and installation. Deploy the folder to a
Node host with a persistent disk, or use an HTTPS tunnel to port 8787, and set `TRUST_PROXY=1`.
Anyone who knows the address can register, so keep a tunnel address private.

- Android (Chrome): menu → *Install app*.
- iPhone (Safari): Share → *Add to Home Screen*.
- Phone companion: open `/companion` on the phone and enter the code from **Devices**.

## Laptop companion
In **Devices**, press *Get pairing code*. Then on the laptop:
```
cd companion/windows
node agent.js pair http://localhost:8787 YOURCODE
node agent.js
```
Edit `companion/windows/config.json` (created on first run) to choose apps, actions and shared folders.
Create `Documents\NOVA` first (or change `folders`); folders that do not exist are not shared.
Voice or chat: "open notepad" or "क्याल्कुलेटर खोल", then press Confirm.

## Lifestyle system
Open **My Day** → *Set up my routine*. It builds your timetable from wake-up, college and bedtime.
Every entry can be edited in **Timetable**; edited and deleted entries survive regeneration.

| Screen | What it does |
|---|---|
| My Day | Today's plan, done / skip / tomorrow, catch up on missed study, meals, evening report |
| Morning | Greeting in Nepali or English, date, weather (opt-in), plan, fact and challenge |
| English Teacher | 5 words a day, roleplay voice practice with corrections (needs the AI key), weekly progress |
| Movement | Short optional routines with animated demonstrations and rest days |
| Gaming | Play timer, break and time-up alerts, weekly plan |
| Sleep | Bedtime plan, sleep log, 7-night view |
| Alarms | In-app alarms, custom sound, Windows alarms, notification permissions |

### Alarms and notifications: what each one can do
| Method | Works when NOVA is closed? | Notes |
|---|---|---|
| Windows alarm (companion) | Yes | Task Scheduler. Shown as active only after Windows confirms it. You must be signed in to Windows; waking from sleep needs wake timers enabled. A shut-down PC cannot ring |
| In-app alarm | No | Page must stay open and awake; tap the page once so sound is allowed |
| Background notifications (web push) | Yes | Needs the built app, HTTPS or localhost, and internet. Not an alarm; can be late |
| Android Clock alarm | Set it yourself | A web app cannot create or check it |

**Windows alarms:** if you already have `companion/windows/config.json`, add `"set_alarm", "remove_alarm"` to its
`actions` list, restart `node agent.js`, then use **Alarms** → *Set on computer* and confirm.
For your own sound, set `alarmSound` in `config.json` to a `.wav` file.
**Laptop reminders:** turn on *Share today's schedule* for the device in **Devices**.

Background reminders are planned on the server, so it must be running.
Windows alarms stay on the PC if you unpair or delete the folder: remove them in NOVA first,
or delete the `NOVA` folder in Task Scheduler.

## Known limits
- **No native Android app.** The phone companion is a web page: status, messages and links you tap, only while open.
- The Windows alarm and notification scripts have been syntax-checked but not yet run on a real Windows PC.
- Background push delivery has not been tested against a real phone.
- Calendar integration is `.ics` import/export, not live Google or Outlook sync.
- Speech recognition depends on the browser (best in Chrome/Edge; iPhone support varies). Nepali voices are not installed on every device.
- The Nepali menu setting translates navigation and dashboard headings, not every screen. AI replies can be fully Nepali.
- No password-reset email or email verification.
- The database is not encrypted at rest. Protect the computer and back up `server/data/`.
- Run one server process (rate limits and open quizzes are held in memory).

## Folder structure
```
nova-ai/
  server/src/            config, db, auth, ai, content
  server/src/routes/     account, chat, planner, study, growth, devices
  server/test/           API and security tests
  web/src/pages/         one file per screen
  web/src/components/    reusable UI, chat, confirmation
  web/src/hooks/         voice, reminders
  web/public/            PWA manifest, service worker, icons
  companion/windows/     desktop agent
  ARCHITECTURE.md        security model and companion design
```
