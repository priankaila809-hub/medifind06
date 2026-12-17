# Pharmacy verification: how it works and what you must configure

## What runs today (browser demo)
Everything works in the existing demo store (data in one browser). Rules live in `js/services/verify.js`.
**Browser checks are not security.** Real protection is in `supabase/schema.sql`, which has not been connected yet.

Workflow: seller registers -> logs in -> `#/seller-application` (details, Google Maps listing or manual location, licence, pharmacist, documents) -> Submit -> limited dashboard `#/seller` (status only) -> admin reviews at `#/admin-approvals` -> approve / reject (reason required) / request more information -> seller is notified; approved sellers get inventory and orders, others are redirected. Rejected or "more info" applications can be edited and resubmitted.

Two separate statuses: **Location** (Google Maps check: Verified / Mismatch / Not Found / Pending) and **Licence** (admin checks DGDA records by hand). Approval needs the licence marked verified by an admin. A Maps result alone never approves anything. MediFind does not claim automatic DGDA verification.

## Test accounts (development only)
Appear automatically on localhost, when opening `index.html` from disk, or if you set `devMode:true` in `js/config.js` (do not do that on the live site). Use **Reset demo data** in the footer to restore them.

| Account | Email | Password | State |
|---|---|---|---|
| Test customer | student@demo.test | demo123 | |
| Test administrator | admin@demo.test | admin123 | |
| Test pharmacy owner | seller@demo.test | seller123 | approved, has stock |
| Sample seller | pending@demo.test | seller123 | application pending |
| Sample seller | rejected@demo.test | seller123 | rejected (reason shown, can resubmit) |
| Sample seller | info@demo.test | seller123 | additional information requested |

Note: `student@demo.test` and `admin@demo.test` come from the original demo seed and still exist on a deployed copy. Remove them before real launch (see SUPABASE.md, step 7).
Test Google listings ("Test Pharmacy", "Karim Pharmacy", "Green Cross Medico", a closed one, a mismatching one) are offered only in development mode.

## Google Maps: what you need
1. In Google Cloud, create a project with billing, enable **Places API (New)** only, and create an API key restricted to that API.
2. Deploy `supabase/functions/places-verify` and set secrets: `GOOGLE_MAPS_API_KEY` (the key), `ALLOWED_ORIGIN` (your site URL). Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` itself.
3. Put the function URL in `js/config.js` as `placesEndpoint`. Never put the key in the website.
Cost and data rules: the function caps lookups at 10 per user per day, requests only basic fields (phone numbers cost more, so are off), and the page caches search results and sends no search under 4 characters. Only the Place ID is stored long-term; name, address and coordinates are shown only for 30 days after the check, then hidden until re-checked. Google results are labelled "© Google". Check Google's current pricing and terms before launch.
Until the function exists, production sellers see "Google Maps search is not set up yet" and use the manual location box.

## Moving to Supabase
Run `supabase/schema.sql` in a development project first. It adds applications, documents, history and notifications tables; row-level security; a private `licence-docs` bucket (open files with short-lived signed URLs); and functions `submit_application`, `admin_decide`, `admin_set_licence` as the only way to change status. Make the first admin with SQL (`update profiles set role='admin' where id='<uuid>'`). Test accounts in a real project must be created in Supabase Auth by you, in a dev project only.

## Run the automated checks
    python -m http.server 8000      (in this folder)
    cd tests && npm i jsdom && node e2e.js
