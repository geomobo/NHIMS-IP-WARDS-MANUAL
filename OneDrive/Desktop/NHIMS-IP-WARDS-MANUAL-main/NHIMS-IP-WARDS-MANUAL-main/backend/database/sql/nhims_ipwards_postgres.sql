-- =============================================================================
-- NHIMS IP/Wards - PostgreSQL database script (schema + demo data)
--
-- Same tables, columns, constraints and index names that
-- `php artisan migrate` creates on PostgreSQL (migrations 000000 to 000014),
-- plus the demo data from DatabaseSeeder. The `migrations` table is filled in
-- too, so Laravel treats this database as already migrated.
--
-- HOW TO USE (DBeaver)
--   1. Connect to your server's "postgres" database as a superuser and run
--      once (change the password):
--
--        CREATE ROLE ipwards LOGIN PASSWORD 'change-me';
--        CREATE DATABASE nhims_ipwards OWNER ipwards ENCODING 'UTF8';
--
--   2. Make a new DBeaver connection:
--        Host 127.0.0.1 | Port 5432 | Database nhims_ipwards
--        Username ipwards | Password (the one above)
--
--   3. Open this file in that connection's SQL editor and run it as a script
--      (Alt+X / "Execute SQL Script"). Then refresh the connection: the tables
--      are under nhims_ipwards > Schemas > public > Tables.
--
--   Demo login for the app: WARD001 or WARD002, password ward-demo-2026.
--
--   The script runs in one transaction: if anything fails, nothing is kept.
--   To run it again on the same database, run the RESET block below first.
-- =============================================================================

-- RESET (deletes every table and all its data; uncomment only to start over)
-- DROP TABLE IF EXISTS
--     nursing_advices, order_drafts, admission_transfers, admission_requests, discharge_records,
--     order_items, orders, catalog_item_stocks, catalog_items, admission_events, beds, admissions,
--     admission_types, discharge_types, physicians, patients, sessions,
--     user_wards, wards, users, migrations
-- CASCADE;

BEGIN;

-- -----------------------------------------------------------------------------
-- Staff, wards and sessions
-- -----------------------------------------------------------------------------

CREATE TABLE users (
    id             bigserial                   NOT NULL,
    employee_id    varchar(36)                 NOT NULL,
    name           varchar(120)                NOT NULL,
    password       varchar(255)                NOT NULL,
    remember_token varchar(100)                NULL,
    created_at     timestamp(0) with time zone NULL,
    updated_at     timestamp(0) with time zone NULL,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_employee_id_unique UNIQUE (employee_id)
);

CREATE TABLE wards (
    id   bigserial    NOT NULL,
    code varchar(24)  NOT NULL,
    name varchar(120) NOT NULL,
    CONSTRAINT wards_pkey PRIMARY KEY (id),
    CONSTRAINT wards_code_unique UNIQUE (code)
);

-- Which wards each staff member may work in.
CREATE TABLE user_wards (
    user_id bigint NOT NULL,
    ward_id bigint NOT NULL,
    CONSTRAINT user_wards_pkey PRIMARY KEY (user_id, ward_id),
    CONSTRAINT user_wards_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT user_wards_ward_id_foreign FOREIGN KEY (ward_id) REFERENCES wards (id) ON DELETE CASCADE
);

-- Laravel login sessions (SESSION_DRIVER=database).
CREATE TABLE sessions (
    id            varchar(255) NOT NULL,
    user_id       bigint       NULL,
    ip_address    varchar(45)  NULL,
    user_agent    text         NULL,
    payload       text         NOT NULL,
    last_activity integer      NOT NULL,
    CONSTRAINT sessions_pkey PRIMARY KEY (id),
    CONSTRAINT sessions_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX sessions_last_activity_index ON sessions (last_activity);

-- -----------------------------------------------------------------------------
-- Reference tables
-- -----------------------------------------------------------------------------

CREATE TABLE patients (
    id             bigserial    NOT NULL,
    patient_number varchar(40)  NOT NULL,
    name           varchar(160) NOT NULL,
    -- Registration details for the order entry banner (Sex, Age, Phone, Religion, Occupation).
    sex            varchar(10)  NULL,
    birth_date     date         NULL,
    phone          varchar(30)  NULL,
    religion       varchar(60)  NULL,
    occupation     varchar(100) NULL,
    CONSTRAINT patients_pkey PRIMARY KEY (id),
    CONSTRAINT patients_patient_number_unique UNIQUE (patient_number)
);

CREATE TABLE physicians (
    id   bigserial    NOT NULL,
    code varchar(40)  NOT NULL,
    name varchar(160) NOT NULL,
    CONSTRAINT physicians_pkey PRIMARY KEY (id),
    CONSTRAINT physicians_code_unique UNIQUE (code)
);

CREATE TABLE discharge_types (
    id   bigserial    NOT NULL,
    code varchar(40)  NOT NULL,
    name varchar(120) NOT NULL,
    CONSTRAINT discharge_types_pkey PRIMARY KEY (id),
    CONSTRAINT discharge_types_code_unique UNIQUE (code)
);

CREATE TABLE admission_types (
    id   bigserial    NOT NULL,
    code varchar(40)  NOT NULL,
    name varchar(120) NOT NULL,
    CONSTRAINT admission_types_pkey PRIMARY KEY (id),
    CONSTRAINT admission_types_code_unique UNIQUE (code)
);

CREATE TABLE beds (
    id      bigserial   NOT NULL,
    ward_id bigint      NOT NULL,
    code    varchar(40) NOT NULL,
    CONSTRAINT beds_pkey PRIMARY KEY (id),
    CONSTRAINT beds_ward_id_foreign FOREIGN KEY (ward_id) REFERENCES wards (id) ON DELETE RESTRICT,
    CONSTRAINT beds_ward_id_code_unique UNIQUE (ward_id, code)
);

-- -----------------------------------------------------------------------------
-- Admissions
-- -----------------------------------------------------------------------------

CREATE TABLE admissions (
    id               bigserial                   NOT NULL,
    patient_id       bigint                      NOT NULL,
    ward_id          bigint                      NOT NULL,
    admission_number varchar(40)                 NOT NULL,
    bed              varchar(40)                 NULL,
    admitted_at      timestamp(0) with time zone NOT NULL,
    status           varchar(255)                NOT NULL DEFAULT 'ready_for_admission',
    created_at       timestamp(0) with time zone NULL,
    updated_at       timestamp(0) with time zone NULL,
    sponsor          varchar(60)                 NOT NULL DEFAULT 'Cash', -- Patient List "Sponsor"
    balance_amount   decimal(12, 2)              NOT NULL DEFAULT 0,      -- Patient List "Bal. Amt"
    -- Order entry banner: AdmittingDoctor, Patient Condition, Weight, Patient Category,
    -- Patient Classification (PAY or SERVICE) and Waiver Flag Applicable.
    admitting_doctor_id    bigint       NULL,
    patient_condition      varchar(100) NULL,
    weight_kg              decimal(5, 2) NULL,
    patient_category       varchar(60)  NULL,
    patient_classification varchar(20)  NULL,
    waiver_flag            boolean      NOT NULL DEFAULT false,
    CONSTRAINT admissions_pkey PRIMARY KEY (id),
    CONSTRAINT admissions_status_check CHECK (status IN ('ready_for_admission', 'under_ip_care', 'discharged')),
    CONSTRAINT admissions_patient_id_foreign FOREIGN KEY (patient_id) REFERENCES patients (id) ON DELETE RESTRICT,
    CONSTRAINT admissions_ward_id_foreign FOREIGN KEY (ward_id) REFERENCES wards (id) ON DELETE RESTRICT,
    CONSTRAINT admissions_admitting_doctor_id_foreign FOREIGN KEY (admitting_doctor_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT admissions_admission_number_unique UNIQUE (admission_number)
);
CREATE INDEX admissions_ward_id_status_index ON admissions (ward_id, status);

-- Receipt in the ward and other one-time events of an admission.
CREATE TABLE admission_events (
    id            bigserial                   NOT NULL,
    admission_id  bigint                      NOT NULL,
    event         varchar(40)                 NOT NULL,
    staff_id      bigint                      NOT NULL,
    occurred_at   timestamp(0) with time zone NOT NULL,
    payment_type  varchar(32)                 NULL,
    received_date timestamp(0) with time zone NULL,
    billing_type  varchar(32)                 NULL,
    CONSTRAINT admission_events_pkey PRIMARY KEY (id),
    CONSTRAINT admission_events_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT admission_events_staff_id_foreign FOREIGN KEY (staff_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT admission_events_admission_id_event_unique UNIQUE (admission_id, event)
);

CREATE TABLE admission_requests (
    id                  bigserial                   NOT NULL,
    request_number      varchar(40)                 NOT NULL,
    patient_id          bigint                      NOT NULL,
    ward_id             bigint                      NOT NULL,
    physician_id        bigint                      NOT NULL,
    admission_type_id   bigint                      NOT NULL,
    reason              varchar(500)                NOT NULL,
    remarks             varchar(1000)               NULL,
    status              varchar(255)                NOT NULL DEFAULT 'pending',
    request_key         varchar(100)                NOT NULL,
    request_fingerprint char(64)                    NOT NULL,
    requested_by        bigint                      NOT NULL,
    requested_at        timestamp(0) with time zone NOT NULL,
    admission_id        bigint                      NULL,
    cancelled_by        bigint                      NULL,
    cancelled_at        timestamp(0) with time zone NULL,
    cancel_reason       varchar(500)                NULL,
    CONSTRAINT admission_requests_pkey PRIMARY KEY (id),
    CONSTRAINT admission_requests_status_check CHECK (status IN ('pending', 'admitted', 'cancelled')),
    CONSTRAINT admission_requests_patient_id_foreign FOREIGN KEY (patient_id) REFERENCES patients (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_ward_id_foreign FOREIGN KEY (ward_id) REFERENCES wards (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_physician_id_foreign FOREIGN KEY (physician_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_admission_type_id_foreign FOREIGN KEY (admission_type_id) REFERENCES admission_types (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_requested_by_foreign FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_cancelled_by_foreign FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT admission_requests_requested_by_request_key_unique UNIQUE (requested_by, request_key),
    CONSTRAINT admission_requests_request_number_unique UNIQUE (request_number),
    CONSTRAINT admission_requests_admission_id_unique UNIQUE (admission_id)
);
CREATE INDEX admission_requests_ward_id_status_index ON admission_requests (ward_id, status);
CREATE INDEX admission_requests_patient_id_status_index ON admission_requests (patient_id, status);

CREATE TABLE admission_transfers (
    id           bigserial                   NOT NULL,
    admission_id bigint                      NOT NULL,
    from_ward_id bigint                      NOT NULL,
    from_bed     varchar(40)                 NULL,
    to_ward_id   bigint                      NOT NULL,
    to_bed       varchar(40)                 NULL,
    reason       varchar(500)                NOT NULL,
    status       varchar(255)                NOT NULL DEFAULT 'pending',
    requested_by bigint                      NOT NULL,
    requested_at timestamp(0) with time zone NOT NULL,
    completed_by bigint                      NULL,
    completed_at timestamp(0) with time zone NULL,
    cancelled_by bigint                      NULL,
    cancelled_at timestamp(0) with time zone NULL,
    CONSTRAINT admission_transfers_pkey PRIMARY KEY (id),
    CONSTRAINT admission_transfers_status_check CHECK (status IN ('pending', 'completed', 'cancelled')),
    CONSTRAINT admission_transfers_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT admission_transfers_from_ward_id_foreign FOREIGN KEY (from_ward_id) REFERENCES wards (id) ON DELETE RESTRICT,
    CONSTRAINT admission_transfers_to_ward_id_foreign FOREIGN KEY (to_ward_id) REFERENCES wards (id) ON DELETE RESTRICT,
    CONSTRAINT admission_transfers_requested_by_foreign FOREIGN KEY (requested_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT admission_transfers_completed_by_foreign FOREIGN KEY (completed_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT admission_transfers_cancelled_by_foreign FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE RESTRICT
);
CREATE INDEX admission_transfers_admission_id_status_index ON admission_transfers (admission_id, status);
CREATE INDEX admission_transfers_from_ward_id_status_index ON admission_transfers (from_ward_id, status);
CREATE INDEX admission_transfers_to_ward_id_status_index ON admission_transfers (to_ward_id, status);

-- -----------------------------------------------------------------------------
-- Clinical orders (diagnostics, drugs, supplies)
-- -----------------------------------------------------------------------------

CREATE TABLE catalog_items (
    id             bigserial    NOT NULL,
    type           varchar(255) NOT NULL,
    code           varchar(40)  NOT NULL,
    name           varchar(160) NOT NULL,
    unit           varchar(40)  NOT NULL,
    active         boolean      NOT NULL DEFAULT true,
    department     varchar(100) NULL,
    service_center varchar(100) NULL,
    item_name      varchar(160) NULL, -- Pharmacy "Item Name" of a generic drug
    -- A drug item's dosage form and strength (shown under the generic name) and usual route.
    dosage_form    varchar(40)  NULL,
    strength       varchar(60)  NULL,
    default_route  varchar(40)  NULL,
    CONSTRAINT catalog_items_pkey PRIMARY KEY (id),
    CONSTRAINT catalog_items_type_check CHECK (type IN ('diagnostic', 'drug', 'supply')),
    CONSTRAINT catalog_items_code_unique UNIQUE (code)
);
CREATE INDEX catalog_items_type_active_index ON catalog_items (type, active);

-- Stock on hand of each drug item per store, shown in the Pharmacy "Trade" list. IP/Wards only reads it.
CREATE TABLE catalog_item_stocks (
    id              bigserial      NOT NULL,
    catalog_item_id bigint         NOT NULL,
    store           varchar(100)   NOT NULL,
    quantity        decimal(12, 2) NOT NULL DEFAULT 0,
    CONSTRAINT catalog_item_stocks_pkey PRIMARY KEY (id),
    CONSTRAINT catalog_item_stocks_catalog_item_id_foreign FOREIGN KEY (catalog_item_id) REFERENCES catalog_items (id) ON DELETE RESTRICT,
    CONSTRAINT catalog_item_stocks_catalog_item_id_store_unique UNIQUE (catalog_item_id, store)
);

CREATE TABLE orders (
    id                   bigserial                   NOT NULL,
    admission_id         bigint                      NOT NULL,
    type                 varchar(255)                NOT NULL,
    request_key          varchar(100)                NOT NULL,
    request_fingerprint  char(64)                    NOT NULL,
    created_by           bigint                      NOT NULL,
    created_at           timestamp(0) with time zone NOT NULL,
    consulting_doctor_id bigint                      NULL,
    remarks              varchar(500)                NULL,
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_type_check CHECK (type IN ('diagnostic', 'drug', 'supply')),
    CONSTRAINT orders_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT orders_created_by_foreign FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT orders_consulting_doctor_id_foreign FOREIGN KEY (consulting_doctor_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT orders_admission_id_request_key_unique UNIQUE (admission_id, request_key)
);

CREATE TABLE order_items (
    id                   bigserial                   NOT NULL,
    order_id             bigint                      NOT NULL,
    catalog_item_id      bigint                      NOT NULL,
    name                 varchar(160)                NOT NULL,
    code                 varchar(40)                 NOT NULL,
    unit                 varchar(40)                 NOT NULL,
    quantity             integer                     NOT NULL,
    frequency            varchar(100)                NULL,
    instructions         varchar(500)                NULL,
    dose                 varchar(100)                NULL,
    intake_quantity      decimal(8, 2)               NULL,
    start_at             timestamp(0) with time zone NULL,
    days                 smallint                    NULL,
    priority             varchar(20)                 NULL,
    store                varchar(100)                NULL,
    remarks              varchar(500)                NULL,
    discharge_medication boolean                     NOT NULL DEFAULT false,
    route                varchar(40)                 NULL, -- drug lines: Oral, IV, IM, ...
    CONSTRAINT order_items_pkey PRIMARY KEY (id),
    CONSTRAINT order_items_order_id_foreign FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    CONSTRAINT order_items_catalog_item_id_foreign FOREIGN KEY (catalog_item_id) REFERENCES catalog_items (id) ON DELETE RESTRICT,
    CONSTRAINT order_items_order_id_catalog_item_id_unique UNIQUE (order_id, catalog_item_id)
);

-- "Save As Draft" on the order entry screen: one draft per staff member and admission.
CREATE TABLE order_drafts (
    id           bigserial                   NOT NULL,
    admission_id bigint                      NOT NULL,
    user_id      bigint                      NOT NULL,
    payload      json                        NOT NULL,
    updated_at   timestamp(0) with time zone NOT NULL,
    CONSTRAINT order_drafts_pkey PRIMARY KEY (id),
    CONSTRAINT order_drafts_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE CASCADE,
    CONSTRAINT order_drafts_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT order_drafts_admission_id_user_id_unique UNIQUE (admission_id, user_id)
);

-- -----------------------------------------------------------------------------
-- Nursing advice (Patient List "Nursing Advice" column): a doctor's
-- instructions to the ward nurses for one admission.
-- -----------------------------------------------------------------------------

CREATE TABLE nursing_advices (
    id                  bigserial                   NOT NULL,
    admission_id        bigint                      NOT NULL,
    physician_id        bigint                      NOT NULL,
    advice              varchar(1000)               NOT NULL,
    request_key         varchar(100)                NOT NULL,
    request_fingerprint char(64)                    NOT NULL,
    created_by          bigint                      NOT NULL,
    created_at          timestamp(0) with time zone NOT NULL,
    CONSTRAINT nursing_advices_pkey PRIMARY KEY (id),
    CONSTRAINT nursing_advices_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT nursing_advices_physician_id_foreign FOREIGN KEY (physician_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT nursing_advices_created_by_foreign FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT nursing_advices_admission_id_request_key_unique UNIQUE (admission_id, request_key)
);

-- -----------------------------------------------------------------------------
-- Discharge (advice, mark for discharge, final discharge)
-- -----------------------------------------------------------------------------

CREATE TABLE discharge_records (
    admission_id            bigint                      NOT NULL,
    advised_at              timestamp(0) with time zone NOT NULL,
    advised_by              bigint                      NOT NULL,
    marked_at               timestamp(0) with time zone NULL,
    marked_by               bigint                      NULL,
    consulting_doctor_id    bigint                      NULL,
    discharge_type_id       bigint                      NULL,
    advice_consultant_id    bigint                      NULL,
    observation             text                        NULL,
    discharge_date          timestamp(0) with time zone NULL,
    discharged_at           timestamp(0) with time zone NULL,
    discharged_by           bigint                      NULL,
    expected_discharge_date timestamp(0) with time zone NULL,
    philhealth_confirmed    boolean                     NOT NULL DEFAULT false,
    CONSTRAINT discharge_records_pkey PRIMARY KEY (admission_id),
    CONSTRAINT discharge_records_admission_id_foreign FOREIGN KEY (admission_id) REFERENCES admissions (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_advised_by_foreign FOREIGN KEY (advised_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_marked_by_foreign FOREIGN KEY (marked_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_consulting_doctor_id_foreign FOREIGN KEY (consulting_doctor_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_discharge_type_id_foreign FOREIGN KEY (discharge_type_id) REFERENCES discharge_types (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_advice_consultant_id_foreign FOREIGN KEY (advice_consultant_id) REFERENCES physicians (id) ON DELETE RESTRICT,
    CONSTRAINT discharge_records_discharged_by_foreign FOREIGN KEY (discharged_by) REFERENCES users (id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- Laravel's migration log: marks migrations 000000 to 000014 as already run.
-- -----------------------------------------------------------------------------

CREATE TABLE migrations (
    id        serial       NOT NULL,
    migration varchar(255) NOT NULL,
    batch     integer      NOT NULL,
    CONSTRAINT migrations_pkey PRIMARY KEY (id)
);

INSERT INTO migrations (migration, batch) VALUES
    ('2026_12_02_000000_create_ward_access_tables', 1),
    ('2026_12_02_000001_create_admission_tables', 1),
    ('2026_12_02_000002_create_order_tables', 1),
    ('2026_12_02_000003_add_catalog_service_categories', 1),
    ('2026_12_02_000004_create_discharge_tables', 1),
    ('2026_12_02_000005_add_receipt_details_to_admission_events', 1),
    ('2026_12_02_000006_add_discharge_advice_details', 1),
    ('2026_12_02_000007_create_admission_request_tables', 1),
    ('2026_12_02_000008_create_admission_transfers_table', 1),
    ('2026_12_02_000009_add_final_discharge_details', 1),
    ('2026_12_02_000010_add_order_entry_and_discharge_planning_details', 1),
    ('2026_12_02_000011_create_order_drafts_table', 1),
    ('2026_12_03_000012_add_patient_list_billing_and_nursing_advice', 1),
    ('2026_12_03_000013_add_order_entry_patient_details', 1),
    ('2026_12_03_000014_add_pharmacy_items_stock_and_route', 1);

-- =============================================================================
-- DEMO DATA (same as `php artisan db:seed`; all names are fictional)
-- =============================================================================

INSERT INTO wards (code, name) VALUES
    ('MED', 'Medical Ward'),
    ('SURG', 'Surgical Ward');

-- Password for both: ward-demo-2026 (bcrypt, cost 12)
INSERT INTO users (employee_id, name, password, created_at, updated_at) VALUES
    ('WARD001', 'Ana Reyes', '$2y$12$9Tc1bG3aNtgiRXb.uOOhtOIRizkl6UP1JgffISGerEAW.vM37beKq', now(), now()),
    ('WARD002', 'Paolo Cruz', '$2y$12$9Tc1bG3aNtgiRXb.uOOhtOIRizkl6UP1JgffISGerEAW.vM37beKq', now(), now());

INSERT INTO user_wards (user_id, ward_id)
SELECT u.id, w.id
FROM (VALUES ('WARD001', 'MED'), ('WARD002', 'SURG')) AS v (employee_id, ward_code)
JOIN users u ON u.employee_id = v.employee_id
JOIN wards w ON w.code = v.ward_code;

INSERT INTO physicians (code, name) VALUES
    ('DEMO-PHYS-01', 'Dr. Amelia Cruz'),
    ('DEMO-PHYS-02', 'Dr. Lucas Mendoza'),
    ('DEMO-PHYS-03', 'Dr. Teresa Villanueva');

INSERT INTO discharge_types (code, name) VALUES
    ('REGULAR', 'Regular Discharge'),
    ('TRANSFER', 'Transfer to Another Facility'),
    ('AGAINST_ADVICE', 'Against Medical Advice');

INSERT INTO admission_types (code, name) VALUES
    ('ER-GENERAL', 'Emergency Room - General'),
    ('DIRECT-WALKIN', 'Direct Admission - Walk-in'),
    ('DIRECT-SCHEDULED', 'Direct Admission - Scheduled');

-- Beds M-01..M-08 (Medical Ward) and S-01..S-08 (Surgical Ward)
INSERT INTO beds (ward_id, code)
SELECT w.id, v.prefix || '-' || lpad(n::text, 2, '0')
FROM (VALUES ('MED', 'M'), ('SURG', 'S')) AS v (ward_code, prefix)
JOIN wards w ON w.code = v.ward_code
CROSS JOIN generate_series(1, 8) AS n
ORDER BY w.id, n;

-- PT-2600xx are admitted; PT-2601xx are registered without an admission.
INSERT INTO patients (patient_number, name, sex, birth_date, phone, religion, occupation) VALUES
    ('PT-260001', 'Isabel Santos',    'Female', '1994-03-14', '0917-000-0001', 'Roman Catholic',    'Teacher'),
    ('PT-260002', 'Gabriel Lim',      'Male',   '1971-08-02', '0917-000-0002', 'Christian',         'Civil Engineer'),
    ('PT-260003', 'Elena Bautista',   'Female', '1958-11-23', '0917-000-0003', 'Roman Catholic',    'Retired'),
    ('PT-260004', 'Miguel Flores',    'Male',   '1989-05-30', '0917-000-0004', 'Iglesia ni Cristo', 'Driver'),
    ('PT-260005', 'Lucia Mendoza',    'Female', '2001-01-09', '0917-000-0005', 'Roman Catholic',    'Student'),
    ('PT-260006', 'Rafael Aquino',    'Male',   '1966-09-17', '0917-000-0006', 'Islam',             'Farmer'),
    ('PT-260101', 'Carmen Villareal', 'Female', '1979-04-21', '0917-000-0101', 'Roman Catholic',    'Vendor'),
    ('PT-260102', 'Diego Ramos',      'Male',   '1998-12-05', '0917-000-0102', 'Christian',         'Call Center Agent'),
    ('PT-260103', 'Rosa Navarro',     'Female', '1962-07-11', '0917-000-0103', 'Roman Catholic',    'Housekeeper'),
    ('PT-260104', 'Antonio Garcia',   'Male',   '1985-02-27', '0917-000-0104', 'Roman Catholic',    'Mechanic'),
    ('PT-260105', 'Teresa Domingo',   'Female', '1990-10-03', '0917-000-0105', 'Christian',         'Nurse'),
    ('PT-260106', 'Jose Pascual',     'Male',   '1955-06-19', '0917-000-0106', 'Roman Catholic',    'Retired');

-- Admissions already received in the ward (under_ip_care) were updated 20 minutes after admission.
INSERT INTO admissions (patient_id, ward_id, admission_number, bed, admitted_at, status, created_at, updated_at, sponsor, balance_amount)
SELECT p.id, w.id, v.admission_number, v.bed, v.admitted_at, v.status, v.admitted_at,
       CASE WHEN v.status = 'under_ip_care' THEN v.admitted_at + interval '20 minutes' ELSE v.admitted_at END,
       v.sponsor, v.balance_amount
FROM (VALUES
    ('ADM-260001', 'PT-260001', 'MED',  'M-01', timestamptz '2026-12-02 01:20:00+00', 'ready_for_admission', 'Cash',       0.00),
    ('ADM-260002', 'PT-260002', 'MED',  'M-02', timestamptz '2026-12-02 00:45:00+00', 'under_ip_care',       'PhilHealth', 1250.00),
    ('ADM-260003', 'PT-260003', 'MED',  'M-03', timestamptz '2026-12-02 00:10:00+00', 'ready_for_admission', 'Cash',       0.00),
    ('ADM-260004', 'PT-260004', 'MED',  'M-04', timestamptz '2026-12-01 23:40:00+00', 'under_ip_care',       'Cash',       3480.50),
    ('ADM-260005', 'PT-260005', 'SURG', 'S-01', timestamptz '2026-12-02 01:10:00+00', 'ready_for_admission', 'PhilHealth', 0.00),
    ('ADM-260006', 'PT-260006', 'SURG', 'S-02', timestamptz '2026-12-02 00:25:00+00', 'under_ip_care',       'HMO',        860.00)
) AS v (admission_number, patient_number, ward_code, bed, admitted_at, status, sponsor, balance_amount)
JOIN patients p ON p.patient_number = v.patient_number
JOIN wards w ON w.code = v.ward_code
ORDER BY v.admission_number;

-- Order entry banner details of each admission.
UPDATE admissions a
SET admitting_doctor_id = ph.id, patient_condition = v.patient_condition, weight_kg = v.weight_kg,
    patient_category = v.patient_category, patient_classification = v.patient_classification, waiver_flag = v.waiver_flag
FROM (VALUES
    ('ADM-260001', 'DEMO-PHYS-02', 'Stable',          54.50::decimal, NULL,             'SERVICE', false),
    ('ADM-260002', 'DEMO-PHYS-02', 'Stable',          78.00,          NULL,             'PAY',     false),
    ('ADM-260003', 'DEMO-PHYS-01', 'Guarded',         61.20,          'Senior Citizen', 'SERVICE', true),
    ('ADM-260004', 'DEMO-PHYS-03', 'Guarded',         82.40,          NULL,             'PAY',     false),
    ('ADM-260005', 'DEMO-PHYS-01', 'Surgery Pending', 50.00,          NULL,             'SERVICE', false),
    ('ADM-260006', 'DEMO-PHYS-03', 'Surgery Pending', NULL,           'Senior Citizen', 'PAY',     false)
) AS v (admission_number, doctor_code, patient_condition, weight_kg, patient_category, patient_classification, waiver_flag)
JOIN physicians ph ON ph.code = v.doctor_code
WHERE a.admission_number = v.admission_number;

INSERT INTO admission_events (admission_id, event, staff_id, occurred_at)
SELECT a.id, 'received', u.id, a.admitted_at + interval '20 minutes'
FROM (VALUES
    ('ADM-260002', 'WARD001'),
    ('ADM-260004', 'WARD001'),
    ('ADM-260006', 'WARD002')
) AS v (admission_number, employee_id)
JOIN admissions a ON a.admission_number = v.admission_number
JOIN users u ON u.employee_id = v.employee_id
ORDER BY v.admission_number;

INSERT INTO catalog_items (type, code, name, unit, department, service_center) VALUES
    ('diagnostic', 'LAB-CBC',     'Complete Blood Count', 'test', 'Laboratory', 'Clinical Laboratory'),
    ('diagnostic', 'LAB-URINE',   'Urinalysis',           'test', 'Laboratory', 'Clinical Laboratory'),
    ('diagnostic', 'LAB-GLUCOSE', 'Blood Glucose',        'test', 'Laboratory', 'Clinical Laboratory'),
    ('diagnostic', 'RAD-CXR',     'Chest X-ray',          'exam', 'Radiology',  'X-ray'),
    ('diagnostic', 'RAD-ABD-XR',  'Abdominal X-ray',      'exam', 'Radiology',  'X-ray'),
    ('diagnostic', 'US-ABD',      'Abdominal Ultrasound', 'exam', 'Radiology',  'Ultrasound'),
    ('diagnostic', 'US-PELVIS',   'Pelvic Ultrasound',    'exam', 'Radiology',  'Ultrasound'),
    ('diagnostic', 'CT-HEAD',     'Head CT Scan',         'exam', 'Radiology',  'CT Scan');

-- Drugs: generic name, the stocked item (Pharmacy "Item Name"), dosage form, strength and usual route.
INSERT INTO catalog_items (type, code, name, item_name, unit, dosage_form, strength, default_route) VALUES
    ('drug', 'RX-PARA',      'Paracetamol',            'Paracetamol 500 mg Tablet',            'tablet',  'Tablet',  '500 mg',      'Oral'),
    ('drug', 'RX-PARA-SYR',  'Paracetamol',            'Paracetamol 250 mg/5 mL Syrup, 60 mL', 'bottle',  'Syrup',   '250 mg/5 mL', 'Oral'),
    ('drug', 'RX-PARA-AMP',  'Paracetamol',            'Paracetamol 150 mg/mL, 2 mL Ampule',   'ampule',  'Ampule',  '150 mg/mL',   'IV'),
    ('drug', 'RX-CET',       'Cetirizine',             'Cetirizine 10 mg Tablet',              'tablet',  'Tablet',  '10 mg',       'Oral'),
    ('drug', 'RX-ORS',       'Oral Rehydration Salts', 'Oral Rehydration Salts 20.5 g Sachet', 'sachet',  'Sachet',  '20.5 g',      'Oral'),
    ('drug', 'RX-LORA',      'Loratadine',             'Loratadine 10 mg Tablet',              'tablet',  'Tablet',  '10 mg',       'Oral'),
    ('drug', 'RX-CEFTRI',    'Ceftriaxone',            'Ceftriaxone 1 g Vial',                 'vial',    'Vial',    '1 g',         'IV'),
    ('drug', 'RX-OMEP-CAP',  'Omeprazole',             'Omeprazole 20 mg Capsule',             'capsule', 'Capsule', '20 mg',       'Oral'),
    ('drug', 'RX-OMEP-VIAL', 'Omeprazole',             'Omeprazole 40 mg Vial',                'vial',    'Vial',    '40 mg',       'IV');

INSERT INTO catalog_items (type, code, name, unit) VALUES
    ('supply', 'SUP-GZ',   'Sterile Gauze',      'pack'),
    ('supply', 'SUP-GL',   'Examination Gloves', 'pair'),
    ('supply', 'SUP-TAPE', 'Medical Tape',       'roll'),
    ('supply', 'SUP-ALC',  'Alcohol Swabs',      'pack');

-- Stock of each drug item in IP Pharmacy, Pharmacy Satellite and Central Supply (the Pharmacy "Trade" list).
INSERT INTO catalog_item_stocks (catalog_item_id, store, quantity)
SELECT c.id, s.store, CASE s.store WHEN 'IP Pharmacy' THEN v.ip_pharmacy WHEN 'Pharmacy Satellite' THEN v.satellite ELSE v.central END
FROM (VALUES
    ('RX-PARA',      4941, 1200, 14996),
    ('RX-PARA-SYR',    85,   20,   300),
    ('RX-PARA-AMP',   240,    0,  1500),
    ('RX-CET',        600,  150,  2000),
    ('RX-ORS',        310,    0,   900),
    ('RX-LORA',       420,   80,  1500),
    ('RX-CEFTRI',     180,   40,  1000),
    ('RX-OMEP-CAP',   900,  200,  3000),
    ('RX-OMEP-VIAL',    0,    0,   350)
) AS v (code, ip_pharmacy, satellite, central)
JOIN catalog_items c ON c.code = v.code
CROSS JOIN (VALUES (1, 'IP Pharmacy'), (2, 'Pharmacy Satellite'), (3, 'Central Supply')) AS s (position, store)
ORDER BY c.id, s.position;

-- Pending admission requests, waiting in the Admission Requests list.
INSERT INTO admission_requests
    (request_number, patient_id, ward_id, physician_id, admission_type_id, reason, status,
     request_key, request_fingerprint, requested_by, requested_at)
SELECT v.request_number, p.id, w.id, ph.id, t.id, v.reason, 'pending',
       'seed-' || lower(v.request_number), encode(sha256(convert_to(v.request_number, 'UTF8')), 'hex'),
       u.id, v.requested_at
FROM (VALUES
    ('AR-DEMO-01', 'PT-260101', 'MED',  'WARD001', 'DEMO-PHYS-02', 'ER-GENERAL',
     'Community-acquired pneumonia', timestamptz '2026-12-02 02:05:00+00'),
    ('AR-DEMO-02', 'PT-260104', 'SURG', 'WARD002', 'DEMO-PHYS-03', 'DIRECT-SCHEDULED',
     'Scheduled laparoscopic cholecystectomy', timestamptz '2026-12-02 01:40:00+00')
) AS v (request_number, patient_number, ward_code, employee_id, physician_code, type_code, reason, requested_at)
JOIN patients p ON p.patient_number = v.patient_number
JOIN wards w ON w.code = v.ward_code
JOIN users u ON u.employee_id = v.employee_id
JOIN physicians ph ON ph.code = v.physician_code
JOIN admission_types t ON t.code = v.type_code
ORDER BY v.request_number;

-- The admitted requests behind the demo admissions (consultant, reason and admission type
-- shown in the Patient List), requested 30 minutes before admission.
INSERT INTO admission_requests
    (request_number, patient_id, ward_id, physician_id, admission_type_id, reason, status,
     request_key, request_fingerprint, requested_by, requested_at, admission_id)
SELECT v.request_number, a.patient_id, a.ward_id, ph.id, t.id, v.reason, 'admitted',
       'seed-' || lower(v.request_number), encode(sha256(convert_to(v.request_number, 'UTF8')), 'hex'),
       u.id, a.admitted_at - interval '30 minutes', a.id
FROM (VALUES
    ('AR-SEED-01', 'ADM-260001', 'WARD001', 'DEMO-PHYS-01', 'ER-GENERAL',       'Acute gastroenteritis with moderate dehydration'),
    ('AR-SEED-02', 'ADM-260002', 'WARD001', 'DEMO-PHYS-02', 'DIRECT-WALKIN',    'Uncontrolled type 2 diabetes mellitus'),
    ('AR-SEED-03', 'ADM-260003', 'WARD001', 'DEMO-PHYS-03', 'ER-GENERAL',       'Urinary tract infection for IV antibiotics'),
    ('AR-SEED-04', 'ADM-260004', 'WARD001', 'DEMO-PHYS-01', 'ER-GENERAL',       'Hypertensive urgency'),
    ('AR-SEED-05', 'ADM-260005', 'WARD002', 'DEMO-PHYS-03', 'ER-GENERAL',       'Acute appendicitis for appendectomy'),
    ('AR-SEED-06', 'ADM-260006', 'WARD002', 'DEMO-PHYS-02', 'DIRECT-SCHEDULED', 'Scheduled inguinal hernia repair')
) AS v (request_number, admission_number, employee_id, physician_code, type_code, reason)
JOIN admissions a ON a.admission_number = v.admission_number
JOIN users u ON u.employee_id = v.employee_id
JOIN physicians ph ON ph.code = v.physician_code
JOIN admission_types t ON t.code = v.type_code
ORDER BY v.request_number;

-- Remarks on two admitted requests, opened from "Remarks" in the order entry banner.
UPDATE admission_requests r SET remarks = v.remarks
FROM (VALUES
    ('AR-SEED-02', 'Diabetic diet. The patient brought a personal glucometer.'),
    ('AR-SEED-05', 'For appendectomy once cleared by anesthesia.')
) AS v (request_number, remarks)
WHERE r.request_number = v.request_number;

-- Nursing advice for the admissions under IP care, entered 40 minutes after admission.
-- The fingerprint is the SHA-256 of the same JSON the app hashes when the advice is saved.
INSERT INTO nursing_advices
    (admission_id, physician_id, advice, request_key, request_fingerprint, created_by, created_at)
SELECT a.id, ph.id, v.advice, 'seed-' || lower(v.admission_number),
       encode(sha256(convert_to('{"physician_id":' || ph.id || ',"advice":"' || v.advice || '"}', 'UTF8')), 'hex'),
       u.id, a.admitted_at + interval '40 minutes'
FROM (VALUES
    ('ADM-260002', 'WARD001', 'DEMO-PHYS-02',
     'Check capillary blood glucose before meals and at bedtime. Notify the doctor of a reading below 70 or above 300.'),
    ('ADM-260004', 'WARD001', 'DEMO-PHYS-01',
     'Monitor blood pressure every hour. Notify the doctor if the systolic pressure is above 180 mmHg.'),
    ('ADM-260006', 'WARD002', 'DEMO-PHYS-02',
     'Keep the patient nothing by mouth after midnight before surgery. Record intake and output every shift.')
) AS v (admission_number, employee_id, physician_code, advice)
JOIN admissions a ON a.admission_number = v.admission_number
JOIN users u ON u.employee_id = v.employee_id
JOIN physicians ph ON ph.code = v.physician_code
ORDER BY v.admission_number;

COMMIT;
