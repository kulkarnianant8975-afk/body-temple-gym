# Going live: step by step

The server runs with only an admin password. Everything else is pasted into the **Setup page** (`https://<domain>/admin/setup`), which checks each key on the spot and says exactly what is wrong if something fails. Nothing needs editing on the server after step 1.

---

## Step 1: Put it on the server (once)

On the VPS (187.127.190.28), next to the other apps:

```bash
# from your Mac
rsync -av --exclude node_modules --exclude data --exclude .env ~/bodytemple-whatsapp-bot/ root@187.127.190.28:/opt/bodytemple-bot/
ssh root@187.127.190.28
cd /opt/bodytemple-bot
printf 'ADMIN_PASSWORD=%s\nPUBLIC_URL=https://<domain>\n' "$(openssl rand -base64 18)" > .env && chmod 600 .env
docker compose up -d --build
docker compose logs bodytemple-bot     # "listening" and "Setup not finished (3 steps left)" is expected
```

**HTTPS address.** Meta only delivers messages to `https://` addresses.
1. Pick a domain, e.g. `bot.bodytemplegym.in`, or a subdomain of a domain you already have.
2. Add a DNS **A record** pointing it to `187.127.190.28`.
3. Add the block from `deploy/Caddyfile.snippet` (with your domain) to the Caddy proxy's Caddyfile on the VPS, then reload Caddy.
4. `https://<domain>/healthz` should show `{"ok":true,…}`.

Then open `https://<domain>/admin/setup` and log in (user `admin`, the password from `.env`).

## Step 2: Connect WhatsApp (Setup page, step 1)

**Which number?** It must *not* be logged in to the WhatsApp or WhatsApp Business app.
- **Simplest:** a new SIM. It only needs to receive one OTP.
- **The existing gym number:** remove it from the app first. (Meta offers "coexistence" for some Business-app numbers; check when adding the number.)

Get these four values, paste them in, press **Connect & check**:

| Field | Where |
|---|---|
| App ID, App secret | [developers.facebook.com/apps](https://developers.facebook.com/apps) → Create app → "Connect with customers through WhatsApp" (type *Business*), linked to the gym's business portfolio → App settings → Basic |
| Phone number ID | WhatsApp → API Setup → Add phone number (display name "Body Temple Gym", verify with the OTP) → copy the **Phone number ID**, not the number |
| Access token | [business.facebook.com](https://business.facebook.com) → Settings → **System users** → Add (Admin) → Assign assets: the app and the WhatsApp account, full control → **Generate token**, expiry **Never**, permissions `whatsapp_business_messaging` + `whatsapp_business_management` |

The bot then does the rest itself and shows a tick, warning or cross for each:
- checks the token (valid, right app, both permissions, never expires);
- reads the number and finds its WhatsApp Business Account;
- registers the number for the Cloud API if needed (it asks for a 6-digit PIN);
- subscribes the app to the account's messages;
- points the app's webhook at `https://<domain>/webhook` (no copy-pasting in Meta);
- creates the owner-alert template `lead_desk_alert` and sends it for approval.

Also, in WhatsApp Manager → Payment settings, **add a card** (needed for owner alerts), and do **Business verification** in Security Center when you can (raises limits, approves the display name).

If the webhook step fails, the Setup page shows the Callback URL and Verify token to paste by hand in Meta → your app → WhatsApp → Configuration (subscribe to `messages`).

## Step 3: Gemini key (Setup page, step 2)

[aistudio.google.com/apikey](https://aistudio.google.com/apikey) → Create API key → paste → **Save & test**. If the default model isn't offered to the key, it switches to `gemini-flash-latest` by itself. The free tier is enough to start; with hundreds of leads a day, enable billing on that Google Cloud project.

## Step 4: Gym details (Setup page, step 3 → Edit gym details)

Prices, timings, address, batches, facilities, offers and common questions. Grey text is a sample: the bot never uses it. Saved changes are used at once. (`config/gym.json` holds the starting values; edits from the page are kept in the data volume.)

## Step 5: Brochure (Setup page, step 4)

Upload the gym's PDF (up to 15 MB). It goes to every new lead after the first reply. Upload a new one when prices change.
No designed brochure? Fill in `config/gym.json` on a Mac and run `npm run brochure`, then upload `brochure/body-temple-brochure.pdf`. A brochure built while sample values remain carries a SAMPLE watermark and is never sent to leads.

## Step 6: Owner alerts (Setup page, step 5)

Add the owner's and manager's WhatsApp numbers. They get a message for each new lead, each "lead needs a call" and each trial booking.
Until Meta approves the `lead_desk_alert` template (usually minutes), alerts only arrive if that owner messaged the bot number in the last 24 hours. Press **Connect & check** again later to see the approval.

**Owner commands.** Send these to the bot number from an owner number:

| Command | What it does |
|---|---|
| `#today` | Today's leads |
| `#lead 98765xxxxx` | One lead's details |
| `#pause 98765xxxxx` | Bot stops replying to that person (you're handling them) |
| `#resume 98765xxxxx` | Bot replies to them again |

## Try it

When all red steps are green, the Setup page says **The bot is live** and shows a **Message the bot** button. Send "Hi, what are the fees?" from a phone that is not an owner number: you should get a reply, the brochure, an owner alert and a new lead on the dashboard.

From the server you can also run every check against the real services:

```bash
docker compose exec bodytemple-bot node scripts/check-setup.mjs
docker compose exec bodytemple-bot node scripts/check-setup.mjs --send 98765xxxxx   # send "hi" from that phone first
```

## The website

`https://<domain>/` is the gym's public page. It fills itself from the Gym details page and hides anything not filled in, so nothing fake is ever shown. Its WhatsApp buttons use the connected bot number (or the "WhatsApp number for website buttons" field). Preview it with sample content at `/admin/website`. For ads, set `SITE_META_PIXEL_ID` in `.env`.

## Where leads go

- **Excel (always on).** Download any time from the dashboard or `https://<domain>/admin/leads.xlsx`.
- **Google Sheet (live).**
  1. [console.cloud.google.com](https://console.cloud.google.com): pick or create a project → *APIs & Services* → enable **Google Sheets API**.
  2. *IAM & Admin → Service accounts* → Create → *Keys* → Add key → JSON. Save it on the server as `/opt/bodytemple-bot/secrets/google-service-account.json`.
  3. Share the Google Sheet with the service account's email (`…@….iam.gserviceaccount.com`) as **Editor**.
  4. Add `GOOGLE_SHEET_ID=<id from the sheet URL>` and `GOOGLE_SERVICE_ACCOUNT_FILE=secrets/google-service-account.json` to `.env`, then `docker compose up -d`.
     The bot creates a "Leads" tab and keeps one row per lead up to date. Staff can add their own columns after "Last Updated".
- **To match the gym's existing sheet:** reorder or rename columns in `src/leads/columns.js` (keep Lead ID first).
- **Another CRM:** set `CRM_WEBHOOK_URL`; each new or updated lead is POSTed as JSON. Not pdma-crm's public leads endpoint: that starts the CRM's own WhatsApp outreach and people would be messaged twice.

## Day to day

- **Dashboard** `https://<domain>/admin`: all leads, each chat, replies from the gym number (pauses the bot for that chat), status, notes and Excel.
- **Handover.** When someone asks for a person, wants a discount or complains, the bot says a team member will contact them, alerts the owner and stays quiet in that chat for 24 hours (`HANDOVER_HOURS`).
- **Changing prices.** Gym details page, then upload a new brochure.
- **Keys.** Saved keys live in the data volume (`settings.json`, readable only by the app) and override `.env`. To replace one, paste the new value on the Setup page.
- **Backups.** Leads, settings and gym details live in the Docker volume `bodytemple-data`, and leads also in the Google Sheet if connected.
