# Offer bot (بوت العروض)

A personal WhatsApp assistant for one person. You talk to it like a person; it keeps a library of your projects (details + images), writes the client message in natural Egyptian Arabic, shows it to you, and sends only after you say yes.

It links to your WhatsApp as a linked device (like WhatsApp Web), so clients see your own number. You can link several numbers.

> Risk, in one line: automated sending is against WhatsApp's terms and can get a number restricted or banned, so keep the caps low and the delays random (both are built in).

## How you use it

Open your own "message yourself" chat on a paired number (or message the bot from a number listed in `ADMIN_NUMBERS`). Everything else is ignored.

| You say | What happens |
|---|---|
| `ابعت عرض كومباوند النخيل لـ 01012345678 اسمه أحمد` | Bot shows what it already knows about the project, asks only for what is missing, shows the exact message |
| `كومباوند النخيل` (just the name) | Bot recaps the project and asks who to send to |
| `تمام` / `ok` | Sends it (after a random delay). Dry-run mode shows what would be sent without sending |
| `السعر 3 مليون` / `خليها أقصر` / `النص: ...` | Edit the price, reword with AI, or dictate your own text; the draft is re-shown |
| `من رقم 2` / `from second` | Send from that number (one number per send) |
| send photos with the project name as caption | Stored with the project; every later send for it attaches them automatically |
| `المشاريع`, `تفاصيل X`, `احفظ مشروع X: السعر.. الموقع.. الموعد..`, `امسح مشروع X`, `امسح صور X` | Project library |
| `ثبت الصياغة X: يا {name}، عرض ...` | Pin your own wording for a project (used verbatim, `{name} {price} {location} {deadline}` filled in) |
| `افتراضي رقم 2`, `بالتناوب`, `الارقام` | Which number sends by default / rotate between numbers / list numbers |
| `سجل` or `سجل second` | What went out, when, to whom, exact text |
| `حالة`, `اقفل وضع التجربة`, `شغل وضع التجربة`, `وقف`, `مساعدة` | Status, dry-run off/on, cancel queued messages, help |

English works too (`send project Palm to 0101... name Sara`, `log`, `dry run off`).

## What is AI and what is fixed

- AI (Gemini, needs `GEMINI_API_KEY`; or any OpenAI-compatible key): understands your free-form words, and writes the client message from the project details in your voice. Without a key, or if the AI is rate-limited or down, the bot still works with simple keyword understanding and a fixed Arabic template.
- Not AI, fixed in code: the number (taken from your message by pattern, never by the AI, and never shown to it), the project, the confirmed text and images, the caps and the delays. The AI draft is rejected and replaced by the template if it changes the price/location/deadline or adds a number you did not give.
- Your voice: put a few of your real messages in `data/voice.txt`. The bot also learns from the last 5 drafts you approved.
- Only client names and offer details go to the AI provider. Phone numbers do not.

## Safety built in

- Dry-run is ON the first time. Turn it off in chat (`اقفل وضع التجربة`).
- Only numbers you typed in the current request are ever messaged; max `MAX_PER_REQUEST` (5) per request; no groups, no lists.
- Daily cap per number (`DAILY_CAP`, default 10; change it in `.env`), random 45-120 s between messages from the same number, typing indicator, and a check that the number is on WhatsApp.
- Logs: `data/logs/<account>.log` (readable), `data/logs/all.log`, `data/logs/sent.jsonl` (machine readable).

## Run it locally (to try it)

```bash
npm ci
cp .env.example .env        # edit ACCOUNTS, add LLM_API_KEY if you have one
node src/index.js
```

Pairing: open http://localhost:3000 (or scan the QR printed in the terminal): WhatsApp > Settings > Linked devices > Link a device. Each account in `ACCOUNTS` shows its own QR. Sessions are saved in `data/auth/<account>/`, so a restart does not ask for a QR again. Keep `data/` private and backed up. `data/auth/` holds your WhatsApp session credentials: anyone with a copy can act as your number, so never put `data/` in a public place or a shared repo. On every start the bot loads the saved sessions from `data/auth/`, so normal restarts and updates need no QR; you only re-pair if WhatsApp invalidates the session (the bot then reports `logged-out` and shows a fresh QR after you delete that account's folder).

Tests: `npm test` (18 tests, no network needed).

Going live on a server: see `DEPLOY.md`.
