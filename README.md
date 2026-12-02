# IP/Wards — Modules 01–08

A Nursing Workbench for employee sign-in, ward admissions, patient receipt, clinical orders, and discharge advice and marking. The workflows follow the development plan and pages 2–12 of the IP/WARDS manual. The demo uses synthetic staff, admissions, catalogs, and discharge reference data.

| Module | Implemented workflow |
| --- | --- |
| 01 Employee login and ward access | Laravel session sign-in and sign-out. Every admission and order request checks the staff member’s ward assignment. |
| 02 Nursing Workbench and Patient List | Select an assigned ward and search by patient name, patient number, admission number, or bed. Filter by admission status. |
| 03 Receive Patient | Confirm receipt to move an admission from **Ready for Admission** to **Under IP Care**. The same transaction records the staff member and timestamp. |
| 04 Clinical Orders | Open Diagnostic Test, Pharmacy, and Medical Supplies forms for an admission under care. Save catalog items to that admission and reopen saved orders. Repeated submissions with the same request key and items return the original order. |
| 05 Diagnostic Test Orders | Search services by name, code, department, or service center. Keep checks across searches, select **Add Service**, then save the services together. |
| 06 Pharmacy Orders | Search by generic drug name, add medication, and enter frequency and quantity. Instructions are optional. |
| 07 Medical Supplies Orders | Search for a supply, select it from the dropdown, and enter a positive quantity. The form and order history show the unit. |
| 08 Discharge Advice and Marking | Save discharge advice to unlock **Mark for Discharge**. Select a consulting doctor and discharge type, then confirm. Both steps record separate staff names and timestamps, and the Patient List shows the discharge stage. |

The discharge workflow ends at **Marked for Discharge**. Order eligibility follows **Under IP Care** status, including after discharge marking. The development plan leaves the ordering cutoff, staff permissions, employee provisioning, and reference data sources for ward and IT confirmation.

## Run locally

Use Node.js `^20.19.0` or `>=22.12.0`, npm, PHP 8.4.1 or later, and Composer. Use PostgreSQL with `pdo_pgsql` for the planned configuration or SQLite with `pdo_sqlite` for a local demo.

Use PowerShell from the project folder.

```powershell
cd backend
composer install
Copy-Item .env.example .env  # first-time setup
php artisan key:generate
```

For **PostgreSQL**, create an empty database for this app and set `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `backend/.env`.

For **SQLite**, set `DB_CONNECTION=sqlite` and set `DB_DATABASE` to the absolute path of `backend/database/database.sqlite`. Use forward slashes and quote the path if it contains spaces. Create the file in PowerShell for a fresh demo.

```powershell
New-Item database/database.sqlite -ItemType File
```

Then prepare and start the Laravel API. `db:seed` inserts demo records in an environment with `APP_ENV=local` or `testing`.

```powershell
php artisan migrate
php artisan db:seed
php artisan serve --host=127.0.0.1 --port=8000
```

Open a second terminal in the project folder.

```powershell
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Use the frontend URL for both sign-in and ward work. Vite proxies `/api` to Laravel so the browser can use one origin for the session and CSRF cookies.

| Employee ID | Demo password | Assigned ward |
| --- | --- | --- |
| `WARD001` | `ward-demo-2026` | Medical Ward |
| `WARD002` | `ward-demo-2026` | Surgical Ward |

## Try the full workflow

1. Sign in as `WARD001`, filter to **Ready for Admission**, and receive an admission.
2. Switch to **Under IP Care** and open **Orders**. In **Diagnostic Test**, check a laboratory service, search for ultrasound, and check a second service. Select **Add Service** and **Save Order**.
3. Save a **Pharmacy** order with its frequency and quantity, then save a **Medical Supplies** order with its quantity. Reopen the admission to review the entries under **Saved Orders**.
4. Open **Discharge** for the same admission. Choose **Advice Discharge**, save the advice, then open **Mark for Discharge**. Select a consulting doctor and discharge type and confirm. Refresh the Patient List to see **Marked for Discharge**.

## Verify and build

- In `backend`, run `composer test` for the API feature tests.
- In `frontend`, run `npm run build` to create the frontend in `frontend/dist`. For a same-origin deployment, serve that directory and forward `/api` to the Laravel app.
