# Connecting Supabase later (not done yet)

## 1. Create the project and tables
In the Supabase SQL editor create:

| Table | Main columns |
|---|---|
| profiles | id (= auth.users.id), name, phone, address, role (customer, pharmacy, admin), active |
| pharmacies | id, owner_id, name, address, phone, open_hour, close_hour, latitude, longitude, image, status |
| medicines | id, name, brand, generic, form, strength, release, verified |
| pharmacy_stock | pharmacy_id, medicine_id, price |
| stock_batches | id, pharmacy_id, medicine_id, batch_no, mfg_date, expiry_date, quantity |
| orders, order_items | customer, pharmacy, status, address, total; batch quantities used |
| medicine_requests, reviews, notifications, reminders, contact_messages | owner id and the fields shown in the app |

## 2. Turn on Row Level Security on every table
- Customers read and change only their own orders, requests, reminders and notifications.
- Everyone, including logged-out visitors, may read approved pharmacies, medicines and unexpired stock (the emergency page needs this).
- Pharmacy owners change only their own shop's stock and orders (the desktop app).
- Only admins approve pharmacies or edit medicines. Users must never be able to change their own `role` or `active`.

## 3. Move rules to the server
Placing and cancelling an order must be one database function, so two people cannot buy the same last item.
It must work out the price itself, skip expired batches and use the earliest expiry first.

## 4. Change the website
1. Add `js/config.js` with the project URL and **publishable (anon) key**. Never put the secret (service_role) key in the website.
2. Add the `@supabase/supabase-js` library.
3. `js/services/auth.js`: use `signUp`, `signInWithPassword`, `resetPasswordForEmail`, `signOut`. Add a "set new password" page for the emailed link.
4. `js/store.js`: replace the localStorage load with queries that fill `db`, then call `render()`. Keep the cart in the browser.
5. `js/services/data.js` and the actions in `js/app.js`: write each change to Supabase. Some admin actions are still in `app.js` and should move into services first. Show an error if a write fails.
6. `js/public.js`, `js/pages/`: the page code can mostly stay, since it reads the same `db` shape.
7. Delete `js/data/sample.js` and the demo logins shown on the login form.

## 5. Later
Scheduled function for expiry alerts when the app is closed; a server endpoint for MediMate's AI provider.
