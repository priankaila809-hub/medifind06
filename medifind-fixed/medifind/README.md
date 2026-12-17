# MediFind (frontend demonstration)

## Run
Unzip, then either open `index.html` in a browser, or serve the folder:

    cd medifind
    python -m http.server 8000      # then open http://localhost:8000

No installation or build step is needed.

## Deploy
Drag this whole folder onto https://app.netlify.com/drop

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Customer | student@demo.test | demo123 |
| Admin | admin@demo.test | admin123 |
| Pharmacy owner (approved, test only) | seller@demo.test | seller123 |
| Sample applications (test only): pending / rejected / more info | pending@demo.test / rejected@demo.test / info@demo.test | seller123 |

The `seller…` accounts exist only in development (localhost, opening index.html from disk, or `devMode:true` in `js/config.js`). They are never created on the live site. See `VERIFICATION.md`.

## Files
- `js/data/sample.js`: all sample records
- `js/store.js`: data storage and shared helpers
- `js/services/`: `auth.js` (accounts and roles), `data.js` (orders, inventory, reminders)
- `js/public.js`, `js/account.js`, `js/dashboard.js`: public pages, cart and tracking, dashboards
- `js/services/verify.js`: pharmacy application workflow, Google Maps check, licence review, test data
- `js/pages/`: login screens, emergency page, reminders and inventory; `seller.js` (owner dashboard and application); `adminverify.js` (admin review)
- `supabase/`: database schema with security rules, and the Google Places server function (not run yet)
- `tests/e2e.js`: automated checks of the approval workflow
- `js/app.js`: router and actions
- `css/style.css`: design; `vendor/`: Bootstrap 5, icons, Poppins font

## Access
Without login: welcome, emergency, log in, sign up, password reset, about, contact. Everything else needs an account; `admin-*` pages need the admin role.

## Not real yet
- No server or database. Data stays in one browser. The planned connection is in `SUPABASE.md`.
- Login and roles are checked in the browser only, so they give no security. Do not enter real passwords or personal data.
- Password reset sends no email.
- Reminders appear only when MediFind is opened; there are no push, email or SMS alerts.
- Inventory and expiry entry is in the admin panel as a stand-in for the JavaFX desktop app.
- Pharmacies, prices, stock, batches, distances and phone numbers are sample values. Directions open a map search for a sample address.

## MediMate
The in-app assistant. It currently uses built-in rules; **no AI API is connected**.
- `js/medimate/loader.js`: provider setting; loads MediMate only when opened
- `js/medimate/tools.js`: the only source of medicine, price and stock facts
- `js/medimate/providers/`: `local.js` (in use) and `remote.js` (template for later)
- `js/medimate/ui.js`: chat panel

To connect Gemini, Claude or another provider later: build a server endpoint that holds the API key,
set `provider:'remote'` and `endpoint` in `loader.js`. Enforce the safety rules on the server as well.

Alternatives are matched only between records marked verified with the same ingredient, strength,
form and release type. The sample verification is **not** a pharmacist's check.

## Next stages
Test, GitHub, Netlify, Supabase, authentication and database, pharmacy inventory, AI provider, launch.
