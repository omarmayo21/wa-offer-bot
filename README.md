# Offer bot (بوت العروض)

A personal WhatsApp assistant for one person. You talk to it like a person; it keeps a library of your projects (details + images), writes the client message in natural Egyptian Arabic, shows it to you, and sends only after you say yes.

It links to your WhatsApp as a linked device (like WhatsApp Web), so clients see your own number. You can link several numbers.

> Risk, in one line: automated sending is against WhatsApp's terms and can get a number restricted or banned, so keep the caps low and the delays random (both are built in).

## How you use it

The web dashboard is the only interface. There is no WhatsApp admin chat: the bot ignores every incoming WhatsApp message and never reads your chats. Do not look for commands in WhatsApp.

Open `https://<host>/?t=<QR_TOKEN>`, enter the dashboard password. The page has:
- **Chat** at the top. Type, for example: `from B&B send the Murooj offer to these numbers: 0101... 0102...` or `from My Business send the Murooj offer to 01012345678 name Sara`. The bot resolves the number by its name, finds the offer in the library, reads the phone numbers from the sentence, and shows a **confirmation card** (sending number, offer, number of recipients, first line, images). Nothing is sent until you press Confirm. Arabic or English.
- **Numbers**: each WhatsApp number with an editable name, its state (Connected, Needs pairing, Disconnected), a daily cap, and pairing by 8-digit code (phone only) or QR.
- **Offers**: the library. Edit the name, price, location, valid-until, details, an optional fixed message text (sent exactly, `{name}` is filled in) and upload or remove images. Images are attached automatically on every send of that offer.
- **Sent log**: which number, to whom, which offer, when, result.
- **Test mode** switch, always visible, ON by default. Stop queue button.

Bulk lists: several numbers in one request get one shared text without names (names are only asked for 1 to 3 recipients, and only when the text uses `{name}`). Each number has its own queue, a random 45-120 s delay between messages, and its own daily cap; a request larger than the remaining cap is refused on the card.

## What is AI and what is fixed

- AI (Groq by default, needs `GROQ_API_KEY`; Gemini `GEMINI_API_KEY` is the fallback; any OpenAI-compatible key also works): understands your free-form words, and writes the client message from the project details in your voice. Without a key, or if the AI is rate-limited or down, the bot still works with simple keyword understanding and a fixed Arabic template.
- Not AI, fixed in code: the number (taken from your message by pattern, never by the AI, and never shown to it), the project, the confirmed text and images, the caps and the delays. The AI draft is rejected and replaced by the template if it changes the price/location/deadline or adds a number you did not give.
- Your voice: put a few of your real messages in `data/voice.txt`. The bot also learns from the last 5 drafts you approved.
- Only client names and offer details go to the AI provider. Phone numbers do not.

## Safety built in

- Test mode (dry-run) is ON the first time. Turn it off with the switch on the dashboard.
- Only numbers you typed or pasted in the current request are ever messaged; at most `MAX_PER_REQUEST` (200) per request; no groups, no scraping, nothing sent without the Confirm button.
- Daily cap per number (`DAILY_CAP`, default 10; change it in `.env`), random 45-120 s between messages from the same number, typing indicator, and a check that the number is on WhatsApp.
- Logs: `data/logs/<account>.log` (readable), `data/logs/all.log`, `data/logs/sent.jsonl` (machine readable).

## Run it locally (to try it)

```bash
npm ci
cp .env.example .env        # edit ACCOUNTS, add LLM_API_KEY if you have one
node src/index.js
```

Dashboard: http://localhost:3000/?t=<QR_TOKEN> (set `QR_TOKEN` and `DASHBOARD_PASSWORD` in `.env`, or leave `QR_HOST` as 127.0.0.1 for local use and set a password). Pairing: WhatsApp > Settings > Linked devices > Link a device (QR or code). Each account in `ACCOUNTS` shows its own QR. Sessions are saved in `data/auth/<account>/`, so a restart does not ask for a QR again. Keep `data/` private and backed up. `data/auth/` holds your WhatsApp session credentials: anyone with a copy can act as your number, so never put `data/` in a public place or a shared repo. On every start the bot loads the saved sessions from `data/auth/`, so normal restarts and updates need no QR; you only re-pair if WhatsApp invalidates the session (the bot then reports `logged-out` and shows a fresh QR after you delete that account's folder).

Tests: `npm test` (30 tests, no network needed).

Going live on a server: see `DEPLOY.md`.
