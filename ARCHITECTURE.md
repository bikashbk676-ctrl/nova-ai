# Architecture

```
Browser / PWA ──HTTPS──> Node + Express ──> SQLite
                              │  └──────────> AI provider (key only here)
Companion (laptop/phone) ──polls every 4 s──┘
```

## Security model
- Passwords: scrypt with a random salt. Sessions: random token, stored hashed, in an HttpOnly SameSite=Strict cookie.
- Every record query is limited to the signed-in user.
- AI output is shown as plain text and cannot trigger device actions or change data. Memories are saved only after approval.
- Devices: single-use 5-minute pairing code, per-device token stored hashed, allowlist declared by the device,
  per-action switches in the app, confirmation for sensitive actions, re-check on the device, no shell command action.
- The desktop agent refuses to open programs and scripts from shared folders, and asks in its own window before trashing a file.
- A request not collected within 2 minutes expires.
- Alarm commands are built from stored alarms; only a numeric id reaches the scheduled task's command line.
  The companion reports what Task Scheduler holds, and the app calls an alarm active only when that matches.

## Device protocol (Bearer device token)
| Endpoint | Body | Purpose |
|---|---|---|
| `POST /api/agent/pair` | `code, name, platform` | returns `token` |
| `POST /api/agent/poll` | `info, capabilities, date` | returns confirmed `commands`, and `schedule` if shared |
| `POST /api/agent/result` | `id, ok, message, files?` | reports the outcome |
| `POST /api/agent/unpair` | | removes the device |

## Native Android companion (design only, not built)
A Kotlin app can use the same protocol:
- Store the token with Android Keystore.
- Run a foreground service with a permanent visible notification.
- Open apps only from a list the user picks (launch intents, declared package visibility).
- Access files only in folders granted through the Storage Access Framework.
- Show a notification with Allow / Deny for actions Android will not start from the background.
- Do not use Accessibility Services for remote control.
