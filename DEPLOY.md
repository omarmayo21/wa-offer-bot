# Deploy on Render (free web service, no card)

Render's free web service builds this repo's Dockerfile. The disk is wiped whenever the service sleeps or restarts, so the bot keeps its data (WhatsApp sessions, projects, images, logs) in an AES-256 encrypted file in a PRIVATE GitHub repo and restores it on every start.

Honest limits of the free tier:
- It sleeps after 15 minutes with no incoming web traffic. A free external pinger that opens `/health` every 10 minutes keeps it awake (about 720 of the 750 free hours each month).
- Render can restart it at any time. After a restart the bot restores its data and reconnects to WhatsApp, usually within a minute.
- Do not rely on it for anything where a few minutes of downtime matters.

## 1. Private backup repo
Create an empty PRIVATE GitHub repo (for example `wa-offer-bot-data`) and a token that can write to it only (fine-grained token, Contents: read and write, or a classic `repo` token).

## 2. Environment variables on Render
| Name | Value |
|---|---|
| `GEMINI_API_KEY` | key from Google AI Studio (free) |
| `GEMINI_MODEL` | optional, default `gemini-3.8-flash`; `gemini-3.5-flash-lite` is a lighter option |
| `ADMIN_NUMBERS` | your own number(s), digits only, comma separated |
| `ACCOUNTS` | account labels, e.g. `main,second` |
| `QR_TOKEN` | long random string; the pairing page only opens with `?t=<QR_TOKEN>` |
| `DATA_ENCRYPTION_KEY` | long random string; lose it and the backup is unreadable |
| `SYNC_GITHUB_TOKEN` | token from step 1 |
| `SYNC_GITHUB_REPO` | `owner/repo` of the private backup repo |
| `DRY_RUN_DEFAULT` | `true` until you have tested |

Optional: `DAILY_CAP`, `DELAY_MIN_S`, `DELAY_MAX_S`, `SYNC_INTERVAL_MIN` (default 5), `SYNC_REQUIRED=0` (start even if restore fails; leave unset normally).

## 3. Create the service
Render > New > Web Service > Public Git Repository > this repo > Runtime Docker > Instance type Free > add the variables > Deploy. Render sets `PORT` itself.

## 4. Pair WhatsApp
Open `https://<service>.onrender.com/?t=<QR_TOKEN>`.
- Phone only (no second screen): under the account, type the phone number you are linking (country code, digits only) and press "Get pairing code". On that phone: WhatsApp > Settings > Linked devices > Link a device > Link with phone number instead, then type the 8-character code. The code is valid about 2 minutes. At most 3 requests per account per 10 minutes.
- With a second screen: scan the QR shown under the account.
The session is saved to the encrypted backup within 5 minutes.

Backup alarms: if a backup fails or the GitHub token is rejected, the bot logs it and messages the admin number once; it also warns 14 days before the token expires and logs one status line a day.

Web chat fallback: `https://<service>.onrender.com/chat?t=<QR_TOKEN>` talks to the same bot without WhatsApp (text only, same token gate, in-memory transcript).

## 5. Keep it awake
Create a free monitor (for example cron-job.org or UptimeRobot) that requests `https://<service>.onrender.com/health` every 10 minutes.

## Secrets
Never put these in the repo or in chat: `GEMINI_API_KEY`, `QR_TOKEN`, `DATA_ENCRYPTION_KEY`, `SYNC_GITHUB_TOKEN`. The backup holds WhatsApp credentials, so keep the data repo private.
