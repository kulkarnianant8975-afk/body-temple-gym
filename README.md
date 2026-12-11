# Body Temple Gym – WhatsApp lead bot

**Website** (`/`): the gym's one-page site in the "Temple of Iron" look. A 3D dumbbell sheds its plates as you scroll, and the plates land as the price cards. Every button opens WhatsApp with a ready message, so visitors become leads. It shows only details filled in on the admin Gym details page; staff can preview it with sample content at `/admin/website`.

When someone messages the gym's WhatsApp number:

1. **Gemini replies** within seconds, in their language (English, Hindi, Marathi or Hinglish). It answers questions about fees, timings and the location, and picks up their name, goal, preferred batch and plan. It understands voice notes and photos too.
2. **The brochure PDF is sent automatically** after the first reply, and again if they ask.
3. **The lead is saved**: one row per person in an Excel file, a live Google Sheet and/or a CRM webhook. The row updates as the chat goes on (status: New → Contacted → Interested → Trial booked → Joined, or Not interested).
4. **The owner gets a WhatsApp alert** for each new lead, trial booking and "please call me".
5. **A person takes over** when needed. The bot hands over when someone asks for a person, wants a discount or complains. Staff can reply from the admin page.

Going live: **[SETUP.md](SETUP.md)**. In short: start the server with an admin password, then paste the WhatsApp and Gemini keys on `/admin/setup`. It connects everything itself.

## Try it locally (no keys needed)

```bash
npm install
npm test                                   # 41 end-to-end and unit tests
DRY_RUN=1 FAKE_AI=1 WHATSAPP_APP_SECRET=x WHATSAPP_VERIFY_TOKEN=x ADMIN_PASSWORD=pw npm start
# second terminal: chat with it as a lead
WHATSAPP_APP_SECRET=x npm run simulate -- 9876543210 "Rahul"
# lead desk: http://127.0.0.1:8791/admin  (log in: admin / pw)
```

With a real `GEMINI_API_KEY` in `.env`, drop `FAKE_AI=1` to see Gemini's actual replies. `DRY_RUN=1` still keeps WhatsApp from sending anything.

## Files

| Path | What |
|---|---|
| `config/gym.json` | The real gym details, taken from the gym's posters (prices, couple/PT/group plans, offers, rules, timings, contacts). `tests/fixtures/gym-template.json` is the empty sample used by the tests. Starting gym details: plans, prices, timings, facilities, FAQs. Edited later on the admin Gym details page. `TODO` samples are never shown to leads. |
| `brochure/` | The PDF that gets sent: the gym's own posters (`brochure/posters/`, winter offers + gym info) as one 2-page PDF. `npm run brochure` can instead build one from gym.json. |
| `src/prompt.js` | Gemini's instructions: tone, goals, handover rules |
| `src/bot.js` | Message flow: reply → brochure → lead row → alerts |
| `src/leads/columns.js` | Lead sheet columns (rename or reorder to match an existing CRM) |
| `src/app.js` | Webhook endpoint |
| `src/web/` | Public website (`site.js`), the shared 3D dumbbell (`dumbbell.js`), fonts and three.js file route (`assets.js`) |
| `src/admin/` | The lead desk: 3D login (three.js dumbbell, `login-page.js`), dashboard, chart, lead list, chat view, team replies, Setup and Gym details pages |
| `src/meta-connect.js` | Connects WhatsApp from the Setup page: checks the token, finds the account, registers the number, sets the webhook, creates the alert template |
| `src/settings.js` | Keys saved from the Setup page (data volume, private file) |
| `scripts/check-setup.mjs` | `npm run check`: tests every key against the real services |
| `compose.yaml`, `Dockerfile`, `deploy/` | VPS deployment next to the other apps, behind the existing Caddy |

## Safety built in

- Webhooks must carry Meta's signature, so forged "leads" are rejected.
- Without keys it starts in setup mode and the Setup page lists what's missing. Sample (`TODO`) prices are never shown to a lead, and a SAMPLE brochure is never sent.
- Saved keys are never shown again on any page.
- It only states facts from gym.json. It never invents prices or discounts and never gives medical advice.
- Quick bursts of messages get one reply, and Meta's retries are not answered twice.
- It respects "stop / not interested" and caps replies per person per hour (limits Gemini cost if someone spams).
- The admin page is password-protected, with protection against cross-site form posts.
