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
| `GROQ_API_KEY` | key from console.groq.com (free, no card) - primary AI |
| `GROQ_MODELS` | optional, comma-separated Groq models (default `qwen/qwen3.8-27b,openai/gpt-oss-120b`) |
| `GEMINI_API_KEY` | key from Google AI Studio (free) - fallback AI, used only if Groq fails |
| `GEMINI_MODEL` | optional, default `gemini-3.8-flash`; `gemini-3.5-flash-lite` is a lighter option |
| `ACCOUNTS` | three internal labels, e.g. `main,bb,third` (names shown in the dashboard are editable there) |
| `DASHBOARD_PASSWORD` | the dashboard password (long, random) |
| `QR_TOKEN` | long random string; the dashboard login page only opens with `?t=<QR_TOKEN>` |
| `DATA_ENCRYPTION_KEY` | long random string; lose it and the backup is unreadable |
| `SYNC_GITHUB_TOKEN` | token from step 1 |
| `SYNC_GITHUB_REPO` | `owner/repo` of the private backup repo |
| `DRY_RUN_DEFAULT` | `true` until you have tested |

Optional: `DAILY_CAP`, `DELAY_MIN_S`, `DELAY_MAX_S`, `SYNC_INTERVAL_MIN` (default 5), `SYNC_REQUIRED=0` (start even if restore fails; leave unset normally).

## 3. Create the service
Render > New > Web Service > Public Git Repository > this repo > Runtime Docker > Instance type Free > add the variables > Deploy. Render sets `PORT` itself.

## 4. Pair WhatsApp
Open `https://<service>.onrender.com/?t=<QR_TOKEN>`, log in with the password. Under Numbers, for each number that says "Needs pairing":
- Phone only: type the phone number you are linking (country code, digits only), press "Get 8-digit code". On that phone: WhatsApp > Settings > Linked devices > Link a device > Link with phone number instead, type the code. The code lasts about 2 minutes; 3 requests per number per 10 minutes.
- With a second screen: open "Or scan a QR".
The session is saved to the encrypted backup within 5 minutes.

Backup alarms: if a backup fails or the GitHub token is rejected, an alert appears at the top of the dashboard (and in the log), plus a warning 14 days before the token expires and one status log line a day.

Login is limited to 5 wrong passwords per 10 minutes.

## 5. Keep it awake
Create a free monitor (for example cron-job.org or UptimeRobot) that requests `https://<service>.onrender.com/health` every 10 minutes.

## Secrets
Never put these in the repo or in chat: `GROQ_API_KEY`, `GEMINI_API_KEY`, `QR_TOKEN`, `DATA_ENCRYPTION_KEY`, `SYNC_GITHUB_TOKEN`. The backup holds WhatsApp credentials, so keep the data repo private.
