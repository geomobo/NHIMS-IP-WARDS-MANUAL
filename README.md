# IP/Wards — Modules 01–13

An inpatient app for employee sign-in, admission requests, admissions, patient receipt, clinical orders, transfers, and discharge. Its screens and buttons follow the guide in the IP/WARDS manual:

- the login screen and **Home**;
- the **Inpatient** module tiles;
- the **Nursing WorkBench** Patient List with **Search Criteria**;
- the **Administrator** and **Clinical** menus on each patient;
- the **Computerized Physician Order Entry** screen.

The demo uses synthetic staff, patients, admissions, beds, catalogs, and discharge reference data.

The **Inpatient** screen has six module tiles: Admission Request, Admission, Discharge, Transfer, Nursing WorkBench, and Discharged Patients. Pointing at or selecting **Nursing WorkBench** shows Patient List and Ward List. The manual's screens also show menu items and buttons that IP/Wards does not provide. These stay visible but disabled, and pointing at one shows **Not available in IP/Wards**. See [Not in IP/Wards](#not-in-ipwards).

**Layout.** The look follows the dashboard references in `UI References`, in the IP/Wards colors. A navy menu on the left shows only **Inpatient** after login. Once Inpatient is open, it also lists the Nursing WorkBench lists and each Inpatient module. Select **IP/Wards** at the top of the menu to return Home. **Hide menu labels** narrows it to icons. On screens narrower than 1025 px it opens from the menu button at the top left. The white top bar shows the page title over its breadcrumbs, the **Ward** choice on module pages, the header links as round icons, and your name menu.

| Module | Implemented workflow |
| --- | --- |
| 01 Employee login and ward access | Log in with your employee ID and password. **Home** shows the **Inpatient** module. The name menu (your initials) at the top right lists your wards and has **Logout**. Every admission and order request checks the staff member’s ward assignment. |
| 02 Nursing WorkBench and Patient List | Point at or select the **Nursing WorkBench** tile, then choose **Patient List** or **Ward List**. Patient List opens with **Search Criteria** set to Patient Status **Under IP Care**, Active Patients **Active**, and every Service Center. The yellow **Search** button hides or shows it. Search by Patient Status, Active Patients, Service Center, Patient Name, Patient No, Admission No, Bed, or Consultant, and add rows with **+** or remove them with **−**. You can save a search by name and reopen it. **Quick search** filters the list on screen, and **PDF** and **Excel** export it. The list shows each admission’s **Sponsor** (`Cash` unless billing sets another) and **Bal. Amt**. The **Nursing Advice** icon (a notebook) lists the doctor’s instructions to the nurses, newest first. While the patient is under IP care, choose the consultant, enter the advice, and select **Save**. **Ward List** shows each assigned ward’s occupied and vacant beds and the number of patients under IP care. Select a count to open those patients. |
| 03 Receive Patient | **Administrator → Receive Patient** shows the payment type (`Default`), the received date in Philippine time, and the billing type (`Default ( Post-Billing )`). **Save** moves the admission to **Under IP Care** and records the staff member. **Visitor Pass**, **Print Admission Face Sheet**, and **Patient Wrist Band** print from the browser. |
| 04 Clinical Orders | **Clinical → Orders** opens **Computerized Physician Order Entry** for a patient under IP care. The patient banner follows the manual: MRNO, Name, Sex, Age, Phone, Religion; Location, Consultant, Admitting Doctor, Current Visit, Visit No; Admit On, Patient Condition, Occupation, Weight, Account Balance, Patient Category, Patient Classification (PAY or SERVICE), and **Remarks** (the admission request’s remarks); and Waiver Flag Applicable. Choose the **Consulting Doctor** and add items on the **Diagnostic Tests**, **Pharmacy**, and **Medical Supplies** tabs. **Save Order** saves every tab at once. The **Nursing Advice** tab lists the advice and has its own **Save Nursing Advice**, the same as the Patient List’s Nursing Advice icon. **Save As Draft** keeps unsaved lines on the server for you, and **Save as order set** keeps them for reuse on the **Orderset** tab. Saved orders appear under **Previous Orders**, **Clinical → Service and Drug Orders List**, and the **LAB** and **RAD** columns. Repeated submissions with the same request key and items return the original order. |
| 05 Diagnostic Test Orders | Select **New Orders**, narrow the list by **Department**, **Service Center**, or **Service Name**, and select **Search**. Checks stay across searches, and the line beside **Add Service** names every checked service. The **▼** and **▲** buttons show or hide the service list. **Add Service** adds the checked services to the grid. |
| 06 Pharmacy Orders | Type a generic name in **Generic**. Matching drugs appear as you type, so there is no need to press Enter. The green **Add** adds the generic’s main item, such as Paracetamol 500 mg Tablet. The yellow ▼ lists all of its items in **Trade**, with the stock in each store, and that row’s **Add** orders the item from that store. You can also type an item name in Trade. Each line shows the Generic Name with its form, strength, and **Route** (filled in from the item’s usual route), and an **Item Name** list to switch to another item of the same generic. Each line also has Frequency, Dose, Intake Qty, Start date, No.Days, Total Qty, Priority, Drug Instruction, Store, Remarks, and Discharge Medication. Total Qty is calculated from Intake Qty, doses per day, and No.Days. Enter it yourself for the **As needed**, **As per instruction**, and **Other** frequencies. |
| 07 Medical Supplies Orders | **Add Orders** opens **Material Order**. Choose the **Store**, type a material name, and select materials. Each line has Qty, Store, and Effective From. |
| 08 Discharge Advice and Marking | **Clinical → Advice Discharge** records the advice consultant and an observation, and **Mark for Discharge** then appears below it in the Clinical menu. Marking records the consulting doctor, discharge type, expected date of discharge, and PhilHealth confirmation. The popup shows the patient’s name and sex, and the pending service, pharmacy, pharmacy return, blood component, and OT requests in two columns. Both steps record separate staff names and timestamps. The Patient List details line shows **Advice Discharge** after the advice and **Marked for Discharge** after the marking. |
| 09 Admission Request | Find a registered patient by name or patient ID, then enter the ward, admission type, admitting physician, reason, and optional remarks. A patient who is admitted or already has a pending request cannot get another one. Filter requests by status, view their details, or cancel a pending request with an optional reason. |
| 10 Admission | Admit a pending request to a vacant bed in its ward and record the admission date. The new admission appears in the Patient List as **Ready For Admission**, ready for Receive Patient. A bed board shows which beds are vacant. |
| 11 Discharge | List the patients marked for discharge, review the advice and marking details, and confirm the discharge date. The admission becomes **Discharged**, leaves the Patient List, and releases its bed. A pending transfer must be cancelled first. |
| 12 Transfer | Request a transfer to another ward, or to another bed in the same ward, with a reason. The receiving ward receives the patient into a vacant bed or declines the transfer, and the sending ward can cancel it while it is pending. Patients marked for discharge cannot be transferred. |
| 13 Discharged Patients | Search discharged admissions by patient, admission ID, or bed, and open the full discharge record. The list shows the 200 most recent discharges; search finds older ones. |

**Status rules.** Order eligibility follows **Under IP Care** status, including after discharge marking. A discharged admission accepts no further orders, discharge changes, or transfers.

**Ward access.** Each action checks the staff member’s ward assignment:

- the request’s ward, for requests and admissions;
- the sending ward, to request or cancel a transfer;
- the receiving ward, to receive or decline a transfer;
- the admission’s ward, for orders, nursing advice, and discharge.

**Dates.** Admission, received, and discharge dates are entered in Philippine time. They cannot be in the future, and they cannot be earlier than the admission request or the admission. Order start dates and the expected date of discharge also cannot be earlier than the admission. The app stores times in UTC and sets the PostgreSQL session to UTC (`config/database.php`), so times are correct whatever time zone the database server uses.

**Repeated saves.** A repeated save of an admission request, admission, order, nursing advice, transfer, or discharge returns the saved record instead of creating a second one, for example a retry after a lost connection.

**Where entries are kept.** Drafts are saved on the server for each staff member and patient, and saving the order deletes the draft. Saved searches and order sets are kept in the browser for each employee ID. They do not follow staff to another computer and are removed when the browser’s site data is cleared.

The development plan leaves the ordering cutoff, staff permissions, employee provisioning, and reference data sources for ward and IT confirmation. Until then, any staff member assigned to a ward can request, admit, transfer, and discharge for that ward.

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

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Use the frontend URL for both sign-in and ward work. Vite proxies `/api` to Laravel so the browser can use one origin for the session and CSRF cookies. If the login screen shows **Retry connection**, start the Laravel API, then select it.

| Employee ID | Demo password | Home ward |
| --- | --- | --- |
| `WARD001` | `ward-demo-2026` | Medical Ward |
| `WARD002` | `ward-demo-2026` | Surgical Ward |
| `WARD003` | `ward-demo-2026` | Pediatric Ward |
| `WARD004` | `ward-demo-2026` | OB-Gyne Ward |
| `WARD005` | `ward-demo-2026` | Intensive Care Unit |
| `WARD006` | `ward-demo-2026` | Private Ward |

Every demo account is assigned every ward, including the 20 extra service centers below, so each one's **Ward List** shows all 26 wards. The home ward is where that account received its demo patients.

The seed also adds:

- two admissions in each ward, one **Ready For Admission** and one **Under IP Care** (`ADM-260001` to `ADM-260014`, with two more in Medical Ward);
- 20 more service centers, each with vacant beds coded from the ward code (for example `CARD-01`): Cardiology Ward, Coronary Care Unit, Neurology Ward, Stroke Unit, Orthopedic Ward, Oncology Ward, Nephrology Ward, Pulmonary Ward, Gastroenterology Ward, Urology Ward, ENT Ward, Ophthalmology Ward, Geriatric Ward, Psychiatry Ward, Isolation Ward, Burn Unit, Neonatal Intensive Care Unit, Pediatric Intensive Care Unit, Surgical Intensive Care Unit, and Step-Down Unit;
- six registered patients without an admission (`PT-260101` to `PT-260106`);
- beds in each ward:

    | Ward | Beds |
    | --- | --- |
    | Medical Ward | `M-01` to `M-08` |
    | Surgical Ward | `S-01` to `S-08` |
    | Pediatric Ward | `P-01` to `P-08` |
    | OB-Gyne Ward | `O-01` to `O-08` |
    | Intensive Care Unit | `I-01` to `I-06` |
    | Private Ward | `V-01` to `V-06` |

- one pending admission request each for Medical Ward and Surgical Ward (`AR-DEMO-01` and `AR-DEMO-02`).

To update an existing database, run `php artisan migrate`, then run `php artisan db:seed` again. The migrations add the order entry details, the expected discharge date and PhilHealth confirmation, order drafts, the Patient List’s Sponsor, Bal. Amt, and nursing advice, the order entry banner’s patient details and drug item names, and each drug’s form, strength, usual route, and stock per store, and the route on each ordered drug. The seeders do not duplicate records that already exist.

## Ward workflow

### Find and receive an admission

1. Log in with your employee ID and password. On **Home**, select **Inpatient**. Point at or select the **Nursing WorkBench** tile, then choose **Patient List**. To start from one ward, choose **Ward List** instead and select a count or **Patient List** on that ward’s row.
2. In **Search Criteria**, set **Patient Status** to **Ready For Admission**, and choose a **Service Center** if needed. Add rows with **+** to narrow by name, number, bed, or consultant, then select **Search**. **Clear** restores the default criteria: active patients under IP care in all your wards.
3. To reuse the criteria later, enter a name under **Save Search as** and select **Save**. Next time, choose it under **Saved Searches** and select **Go**, or select **Delete** to remove it.
4. Waiting patients show **Waiting** (not yet received) in the **Status** column. In the patient’s **Actions** column, next to **Nursing Advice**, select the **Administrator** icon, then **Receive Patient**. Check **Payment Type**, **Received Date** (Philippine time), and **Billing Type**, then select **Save**. The patient now shows **Admitted**. Select **Visitor Pass** to print a pass, or **Close**. Opening **Receive Patient** again shows the saved receipt.

### Place orders

1. On an **Under IP Care** patient, select the **Clinical** icon, then **Orders**. Check the patient header, then choose the **Consulting Doctor**.
2. On **Diagnostic Tests**, select **New Orders**. Narrow the services (laboratory, X-ray, ultrasound, CT, and so on) by **Department**, **Service Center**, or **Service Name**, and select **Search**. Check the services you need. You can search again and check more: earlier checks stay, and the line beside **Add Service** lists them all. Then select **Add Service**. Use **▲** to hide the service list and **▼** to show it again.
3. On **Pharmacy**, type the generic name (do not press Enter) and select the green **Add** next to the drug. To order a particular item from a particular store, select the yellow ▼ and then **Add** on that row in **Trade**. Check the **Route** and **Item Name**. Fill in **Frequency**, **Intake Qty**, **Start date**, and **No.Days**. For **As per instruction**, enter **Total Qty** and the **Drug Instruction** yourself. Set **Priority**, **Store**, **Remarks**, and **Discharge Medication** as needed.
4. On **Medical Supplies**, select **Add Orders**. In **Material Order**, choose the **Store**, type the **Material Name**, select each material, then select **Close**. Enter the **Qty** and **Effective From** on each line.
5. To give the nurses an instruction, open **Nursing Advice**, check the **Consultant**, enter the **Advice**, and select **Save Nursing Advice**. It is saved on its own, not with **Save Order**.
6. Enter any **Remarks** and select **Save Order**. Each tab with lines becomes its own order. If one tab cannot be saved, the message names the tabs that were saved and opens the one with the problem.
7. To finish later, select **Save As Draft**. The next time you open the patient’s orders, select **Load Draft** or **Delete Draft**. To reuse the lines for other patients, select **Save as order set**, then apply the set from the **Orderset** tab.
8. **Previous Orders** on each tab lists the saved orders of that type. **Back To Patient List** returns to the list with your last search. If lines are not saved yet, IP/Wards asks before you leave the screen.

### Advise and mark for discharge

1. On an **Under IP Care** patient, select **Clinical → Advice Discharge**. Choose a consultant under **Please Select Advice Discharge Consultant!**, enter an **Observation** if needed, and select **Advice Discharge**, then **Close**. The patient’s details line on the Patient List ends with **Advice Discharge**.
2. Open the **Clinical** menu again and select **Mark for Discharge**, which now appears below **Advice Discharge**. Choose the **Consulting Doctor** and **Discharge Type**, and set the **Expected Date of Discharge** in Philippine time.
3. Review the pending orders, check **Confirmed** under the PhilHealth notice, and select **Yes**. The Patient List shows **Marked for Discharge**, and the patient appears in the **Discharge** module.

### Request and admit a patient

1. On the **Inpatient** screen, open **Admission Request** and select **New Admission Request**.
2. Type at least two characters of the patient’s name or patient ID, then choose **Select** for the patient. Patients who are already admitted or have a pending request cannot be selected.
3. Choose the **Ward**, **Admission Type**, and **Admitting Physician**. Enter the **Reason for Admission** and any **Remarks**, then select **Save Request**. Use the **Pending**, **Admitted**, **Cancelled**, and **All** filters to follow requests. Select **Cancel** to withdraw a pending request.
4. Open **Admission**. On the pending request, select **Admit**. Choose a vacant **Bed**, verify the **Admission Date** in Philippine time, and select **Admit Patient**.
5. Select **Open Patient List** to see the new admission under **Ready For Admission**, then receive the patient as described above.

### Transfer a patient

1. Open **Transfer**. Under **Patients Under IP Care**, select **Transfer** for the patient. Choose the receiving ward, enter the reason, and select **Request Transfer**. To move the patient to another bed in the same ward, choose the current ward. Select **Cancel Transfer** to withdraw a pending request.
2. A staff member of the receiving ward opens **Transfer** and selects **Receive** under **Incoming Transfers**. They choose a vacant bed and select **Receive Patient**. **Decline** cancels the transfer, and the patient stays in the sending ward.
3. The admission, its orders, and its discharge workflow move to the receiving ward. **Recent Transfers** lists completed and cancelled transfers.

### Complete a discharge

1. Advise and mark the admission for discharge from the Patient List as described above.
2. Open **Discharge** from the **Inpatient** screen. Select **Discharge** for the patient, review the advice and marking details, and verify the **Discharge Date** in Philippine time.
3. Select **Yes**. The admission becomes **Discharged**, its bed becomes vacant, and the patient can get a new admission request.
4. Open **Discharged Patients** and select **Details** to review the full discharge record.

## Not in IP/Wards

These items appear on the manual’s screens and stay disabled here:

- **Header:** Tasks, Alerts, Quick Links, Settings, and Dashboard (the round icons in the top bar, or **More** in the menu on narrow screens).
- **Inpatient menu:** Reports, Mis, Masters, and Transactions.
- **Administrator menu:** Surgery Request, Ambulance Booking, Blood Request, Report Patient, Modify Admission, Bills List, Patient Demographics, and Patient Forms.
- **Clinical menu:** every item except Orders, Advice Discharge, Mark for Discharge, and Service and Drug Orders List.
- **Order entry:**
  - the Package, Direct, Diet Prescription, and HD Prescription tabs;
  - Tariff Group and External Patient;
  - Add External Drug;
  - All Materials and Package Inclusion Details.

**Orders** and **Advice Discharge** also stay disabled until the patient is received. Pointing at them explains why.

## Build

In `frontend`, run `npm run build` to create the frontend in `frontend/dist`. For a same-origin deployment, serve that directory and forward `/api` to the Laravel app.
