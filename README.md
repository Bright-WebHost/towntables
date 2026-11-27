# Town Tables · Attavar
Use Node 24. Run `npm ci`, then `npm run dev` for local development. The public menu is at / and staff sign-in is at /dashboard. The local preview uses a random password stored under LOCAL_STAFF_PASSWORD in .env.local. Keep this file private. Data is saved in .local/town-tables.db. Keep local preview on loopback.

## Restaurant-owned Supabase
1. Create the project under the restaurant account. Execute supabase/01_schema.sql followed by supabase/02_menu.sql in its SQL editor.
2. Create a staff user in Authentication, then insert its actual UUID into public.staff. Only listed users can use the dashboard.
3. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY in the server environment. The service role is private. Restart the application. The database is seeded from Excel. Changes made in the local preview stay local.
4. Use HTTPS on the restaurant deployment. Before printing permanent QRs, open the staff dashboard on the final public origin. Each table QR points to the origin where it was generated.
5. Verify staff sign-in, a menu change and a table order in the restaurant project before launch. YCloud is deferred.

## Menu import
To regenerate the menu and seed SQL, run `python scripts/import_menu.py PATH_TO_EXCEL` with openpyxl installed. Existing rows in Supabase are preserved when the seed is rerun. The initial Excel menu has 187 dishes in 22 sections. The price columns are explicitly mapped to Regular, Quarter, Half and Full.
