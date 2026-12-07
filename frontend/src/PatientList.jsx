import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown, ArrowUp, ArrowUpDown, BedDouble, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, DoorOpen, EllipsisVertical,
  FileSpreadsheet, FileText, FlaskConical, FolderOpen, Search, ScanLine, Stethoscope, UserRound, UsersRound,
} from 'lucide-react'
import { api } from './api'
import {
  DISCHARGED, IN_CARE, LIST_LIMIT, LoadError, Loading, MARKED_FOR_DISCHARGE, Modal, NOT_AVAILABLE, READY, downloadCsv,
  formatAmount, formatDateTime, initials, manilaInput, printSheet, useAction, useResource, visitLabel, wardBed,
} from './ui.jsx'
import {
  AdviceDischargeDialog, MarkForDischargeDialog, NursingAdviceDialog, OrdersListDialog, PatientBanner, ReceivePatientDialog, ServiceOrdersDialog,
  printFaceSheet, printWristBand, statusText,
} from './PatientDialogs.jsx'
import { CompleteDischargeDialog } from './DischargeModules.jsx'

const statusOptions = [
  [IN_CARE, 'Under IP Care'], [MARKED_FOR_DISCHARGE, 'Marked for Discharge'], [READY, 'Ready For Admission'], [DISCHARGED, 'Discharged'],
]

/** Search Criteria fields. Fields with options are chosen from a list ("Is"); the others match part of the value ("Contains"). */
const criteriaFields = {
  status: { label: 'Patient Status', options: () => statusOptions },
  active: { label: 'Active Patients', options: () => [['active', 'Active'], ['inactive', 'Inactive']] },
  ward: { label: 'Service Center', options: (wards) => wards.map(({ id, name }) => [String(id), name]) },
  name: { label: 'Patient Name' },
  patient_number: { label: 'Patient No' },
  admission_number: { label: 'Admission No' },
  bed: { label: 'Bed' },
  consultant: { label: 'Consultant' },
}

let lastRowId = 0
/** Create a search-filter row with a unique ID so React can track it when rows are added or removed. */
function criteriaRow(field, value = '') {
  lastRowId += 1
  return { id: lastRowId, field, value }
}

/** The default Patient List criteria: Under IP Care, Active, and every Service Center. */
export function defaultCriteria({ status = IN_CARE, ward = '' } = {}) {
  return [criteriaRow('status', status), criteriaRow('active', status === DISCHARGED ? 'inactive' : 'active'), criteriaRow('ward', ward)]
}

/** Patient List state kept by the app, so the criteria survive a visit to the order entry screen. */
export function patientListState(options) {
  const tab = options?.status === READY ? 'pending' : options?.status === DISCHARGED ? 'discharged'
    : options?.status === IN_CARE ? 'admitted' : 'all'
  return { applied: defaultCriteria(options), sort: '', quick: '', tab, page: 1 }
}

/** Patients shown on one page of the Patient List. */
const PAGE_SIZE = 10

/** Page buttons to show: every page when there are few, otherwise the first, the last, and the pages around the current one. */
function pageNumbers(page, count) {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1)
  const from = Math.max(2, Math.min(page - 1, count - 4))
  const to = Math.min(count - 1, Math.max(page + 1, 5))
  const pages = [1]
  if (from === 3) pages.push(2)
  else if (from > 3) pages.push('gap-start')
  for (let number = from; number <= to; number += 1) pages.push(number)
  if (to === count - 2) pages.push(count - 1)
  else if (to < count - 2) pages.push('gap-end')
  pages.push(count)
  return pages
}

/** Footer under the patient cards: which patients are showing, and the page buttons. */
function PatientPager({ page, pageCount, first, last, total, limited, onPage }) {
  return <div className="table-footer patient-pager-bar">
    <span role="status">{total ? `Showing ${first}–${last} of ${total} ${total === 1 ? 'patient' : 'patients'}` : '0 patients'}
      {limited && total >= LIST_LIMIT && <> · Showing the {LIST_LIMIT} most recent. Search to find older records.</>}
    </span>
    {pageCount > 1 && <nav className="patient-pager" aria-label="Patient list pages">
      <button type="button" className="patient-pager-step" disabled={page === 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft aria-hidden="true" /> Previous
      </button>
      {pageNumbers(page, pageCount).map((number) => (typeof number === 'number'
        ? <button key={number} type="button" className="patient-pager-page" aria-label={`Page ${number}`}
          aria-current={number === page ? 'page' : undefined} onClick={() => onPage(number)}>{number}</button>
        : <span key={number} className="patient-pager-gap" aria-hidden="true">…</span>))}
      <button type="button" className="patient-pager-step" disabled={page === pageCount} onClick={() => onPage(page + 1)}>
        Next <ChevronRight aria-hidden="true" />
      </button>
    </nav>}
  </div>
}

function criteriaQuery(rows) {
  // Convert non-empty filters into the URL query string used by the admissions API.
  const params = new URLSearchParams()
  for (const { field, value } of rows) {
    if (value.trim()) params.set(field, value.trim())
  }
  return params.toString()
}

/** An icon in the Patient Details cell that opens a menu, like the Administrator and Clinical icons in NHIMS. */
function IconMenu({ label, icon: Icon, patientName, sections }) {
  // Manage the menu's screen position so it stays visible near the clicked patient row.
  const [position, setPosition] = useState(null)
  const button = useRef(null)
  const menu = useRef(null)
  const open = position !== null

  function show() {
    // Position the popup below the button unless there is more room above it.
    const rect = button.current.getBoundingClientRect()
    const below = window.innerHeight - rect.bottom - 12
    const above = rect.top - 12
    const upward = below < 280 && above > below
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 270)),
      top: upward ? undefined : rect.bottom + 4,
      bottom: upward ? window.innerHeight - rect.top + 4 : undefined,
      maxHeight: Math.max(160, upward ? above : below),
    })
  }

  useEffect(() => {
    // Focus the first menu item and close the popup when the user clicks away, scrolls, or resizes.
    if (!open) return undefined
    const close = () => setPosition(null)
    const outside = (event) => {
      if (!menu.current?.contains(event.target) && !button.current?.contains(event.target)) close()
    }
    const scrolled = (event) => {
      if (!menu.current?.contains(event.target)) close()
    }
    menu.current?.querySelector('[role="menuitem"]')?.focus()
    document.addEventListener('pointerdown', outside)
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  function keyDown(event) {
    // Support keyboard navigation through menu items and restore focus when Escape closes it.
    const entries = [...menu.current.querySelectorAll('[role="menuitem"]')]
    const index = entries.indexOf(document.activeElement)
    const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }
    if (event.key in moves) {
      event.preventDefault()
      entries[(moves[event.key] + entries.length) % entries.length].focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setPosition(null)
      button.current.focus()
    } else if (event.key === 'Tab') {
      setPosition(null)
    }
  }

  function choose(item) {
    // Ignore unavailable actions; otherwise close the menu before running the selected action.
    if (item.disabled) return
    setPosition(null)
    item.onSelect()
  }

  return <>
    <button ref={button} type="button" className="details-icon" aria-label={`${label} for ${patientName}`} title={label}
      aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? setPosition(null) : show())}>
      <Icon aria-hidden="true" />
    </button>
    {open && createPortal(<div ref={menu} className="icon-menu" role="menu" aria-label={`${label}: ${patientName}`}
      style={{ ...position, maxHeight: position.maxHeight }} onKeyDown={keyDown}>
      {sections.map((section) => <div key={section.label} className="icon-menu-section">
        <div className="icon-menu-heading">{section.label}</div>
        {section.items.map((item) => <button key={item.label} type="button" role="menuitem" className="icon-menu-item" tabIndex={-1}
          aria-disabled={item.disabled || undefined} title={item.disabled ? item.reason ?? NOT_AVAILABLE : undefined}
          onClick={() => choose(item)}>{item.label}</button>)}
      </div>)}
    </div>, document.body)}
  </>
}

const clinicalMenu = [
  'Vital signs', 'EWS', 'SBAR', 'Item Requisition', 'Orders', 'Direct Drug or Material Issue', 'Clinical Notes', 'Drug Administration',
  'Blood Transfusion', 'Nursing Notes', 'Nursing Care Plan', 'Nursing Care Plan Recording', 'Allergy Recording', 'Blood Sugar Recording',
  'Return Request', 'Advice Discharge', 'Discharge Summary', 'Service and Drug Orders List', 'Sample Collection', 'View Planned Services',
  'Speciality Forms', 'Fluid Balance Chart', 'Quick SOFA', 'SOFA', 'Nursing Assessment Form',
]

/** Build the Administrator menu actions for a patient; unsupported actions are shown disabled. */
function administratorItems(admission, open, print) {
  return [
    { label: 'Print Admission Face Sheet', onSelect: () => print(printFaceSheet, admission) },
    { label: 'Surgery Request', disabled: true },
    { label: 'Ambulance Booking', disabled: true },
    { label: 'Blood Request', disabled: true },
    { label: 'Receive Patient', onSelect: () => open('receive', admission) },
    { label: 'Report Patient', disabled: true },
    { label: 'Modify Admission', disabled: true },
    { label: 'Bills List', disabled: true },
    { label: 'Patient Demographics', disabled: true },
    { label: 'Patient Wrist Band', onSelect: () => print(printWristBand, admission) },
    { label: 'Patient Forms', disabled: true },
  ]
}

/** Build Clinical menu actions and disable actions that do not apply to the patient's status. */
function clinicalItems(admission, open, onOpenOrders) {
  const ready = admission.status === READY
  const discharged = admission.status === DISCHARGED
  const notReceived = 'Receive the patient first. Orders need the status Under IP Care.'
  const actions = {
    Orders: ready ? { disabled: true, reason: notReceived } : discharged
      ? { disabled: true, reason: 'This patient has been discharged.' } : { onSelect: () => onOpenOrders(admission) },
    'Advice Discharge': ready ? { disabled: true, reason: notReceived } : { onSelect: () => open('advice', admission) },
    'Mark for Discharge': { onSelect: () => open('mark', admission) },
    'Service and Drug Orders List': { onSelect: () => open('orders', admission) },
  }
  // After the discharge advice is saved, Mark for Discharge appears below Advice Discharge.
  const labels = admission.discharge_status
    ? clinicalMenu.flatMap((label) => label === 'Advice Discharge' ? [label, 'Mark for Discharge'] : [label]) : clinicalMenu
  return labels.map((label) => ({ label, ...(actions[label] ?? { disabled: true }) }))
}

function sortRows(rows, sort) {
  // Sort a copy by patient name so the API-provided array is not mutated.
  if (!sort) return rows
  const direction = sort === 'asc' ? 1 : -1
  return [...rows].sort((first, second) => direction * first.patient_name.localeCompare(second.patient_name, 'en', { sensitivity: 'base' }))
}

function quickMatch(admission, text) {
  // Match every typed word against the patient's searchable details, regardless of word order.
  const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const searchable = [admission.patient_name, admission.patient_number, admission.admission_number, admission.bed, admission.consultant]
    .filter(Boolean).join(' ').toLowerCase()
  return words.every((word) => searchable.includes(word))
}

function criteriaSummary(rows, wards) {
  // Turn active filter values into readable text for the empty state and exported reports.
  return rows.filter(({ value }) => value.trim()).map(({ field, value }) => {
    const definition = criteriaFields[field]
    const label = definition.options ? definition.options(wards).find(([key]) => key === value)?.[1] ?? value : `contains “${value.trim()}”`
    return `${definition.label} ${definition.options ? 'is ' : ''}${label}`
  }).join(' · ') || 'All active admissions'
}

const exportColumns = ['Patient Name', 'Patient No', 'Admission No', 'Visit No', 'Status', 'Ward / Bed', 'Sponsor', 'Consultant',
  'Reason For Admission', 'Admission Date', 'Admission Type']
/** Convert an admission record into the same column order used by PDF and CSV exports. */
const exportRow = (admission) => [
  admission.patient_name, admission.patient_number, admission.admission_number, visitLabel(admission.visit_number), statusText(admission),
  wardBed(admission), admission.sponsor, admission.consultant, admission.reason_for_admission, formatDateTime(admission.admitted_at),
  admission.admission_type,
]

/** Whether the patient is still waiting to be received on the ward or already admitted, with any discharge step beneath. */
function PatientStatus({ admission }) {
  // Translate admission and discharge workflow states into a main status and optional detail.
  const inCare = admission.status === IN_CARE
  const [label, tone, detail] = admission.status === READY ? ['Pending', 'is-ready', 'Not yet received']
    : inCare && admission.discharge_status === 'marked' ? ['Admitted', 'is-marked', 'Marked for Discharge']
      : inCare && admission.discharge_status === 'advised' ? ['Admitted', 'is-advised', 'Advised to Discharge']
        : inCare ? ['Admitted', 'is-care', '']
          : admission.status === DISCHARGED ? ['Discharged', 'is-discharged', '']
            : [statusText(admission), '', '']
  return <span className="patient-status"><span className={`status-pill ${tone}`}>{label}</span>{detail && <small>{detail}</small>}</span>
}

function PatientRow({ admission, open, sortLabel, SortIcon, onSort }) {
  // Show patient details in one row; clicking the card or patient name opens the details modal.
  const name = admission.patient_name
  function openDetailsFromRow(event) {
    if (event.target.closest('button, a, input, select, textarea, [role="menu"]')) return
    open('details', admission)
  }

  return <li className="patient-card" onClick={openDetailsFromRow}>
    <div className="patient-card-person">
      <span className="patient-photo" aria-hidden="true">{initials(name)}</span>
      <div className="patient-card-identity">
        <div className="patient-name-line">
          <button type="button" className="patient-name-open" aria-label={`View patient details for ${name}`}
            onClick={() => open('details', admission)}>{name}</button>
          <button type="button" className="patient-sort-button" aria-label={`Sort by patient name; currently ${sortLabel}`} onClick={onSort}>
            <SortIcon aria-hidden="true" />
          </button>
        </div>
        <span className="patient-card-identifiers">{admission.patient_number} · {admission.admission_number}</span>
        <span className="patient-card-location"><BedDouble aria-hidden="true" />{wardBed(admission)}</span>
      </div>
    </div>
    <div className="patient-card-field patient-card-consultant-field">
      <span className="patient-card-field-label"><Stethoscope aria-hidden="true" />Attending Consultant</span>
      <span className="patient-card-consultant">{admission.consultant ?? '—'}</span>
    </div>
    <div className="patient-card-field patient-card-date-field">
      <span className="patient-card-field-label"><CalendarDays aria-hidden="true" />Admission Date</span>
      <span className="patient-card-date">{formatDateTime(admission.admitted_at)}</span>
    </div>
    <div className="patient-card-status"><PatientStatus admission={admission} /></div>
  </li>
}

function PatientDetailField({ label, value, icon: Icon }) {
  return <div className="patient-detail-field">
    <dt>{Icon && <Icon aria-hidden="true" />}{label}</dt>
    <dd>{value || '—'}</dd>
  </div>
}

function admissionTypeDetails(value) {
  // Admission type reference names include a subtype, such as "Direct Admission - Walk-in".
  const separator = value?.lastIndexOf(' - ') ?? -1
  return separator < 0
    ? { type: value || '—', source: 'Not recorded' }
    : { type: value.slice(0, separator), source: value.slice(separator + 3) }
}

function AssignBedDialog({ admission, wards, onClose, onSaved, onStale }) {
  const [selectedWardId, setSelectedWardId] = useState(String(admission.ward_id))
  const [selectedBed, setSelectedBed] = useState(admission.bed ?? '')
  const [spotFilter, setSpotFilter] = useState('all')
  const [receivedDate, setReceivedDate] = useState(() => manilaInput())
  const { busy, error, setError, run } = useAction()
  const beds = useResource(`/wards/${selectedWardId}/beds`)
  const sameWard = Number(selectedWardId) === Number(admission.ward_id)
  const bedList = beds.data?.beds ?? []
  const spots = [...new Set(bedList.map((bed) => bed.spot).filter(Boolean))]
  const filteredBeds = spotFilter === 'all' ? bedList : bedList.filter((bed) => bed.spot === spotFilter)
  const availableCount = bedList.filter((bed) => !bed.occupied || (sameWard && bed.code === admission.bed)).length
  const selectedBedInfo = bedList.find((bed) => bed.code === selectedBed)

  function handleWardChange(nextWardId) {
    setSelectedWardId(nextWardId)
    setSelectedBed(Number(nextWardId) === Number(admission.ward_id) ? (admission.bed ?? '') : '')
    setSpotFilter('all')
    setError('')
  }

  async function assignAndReceive(event) {
    event.preventDefault()
    if (!selectedBed) {
      setError('Select an available bed first.')
      return
    }
    const result = await run(async () => {
      try {
        return await api(`/admissions/${admission.id}/receive`, {
          method: 'POST',
          body: {
            ward_id: Number(selectedWardId),
            bed: selectedBed,
            payment_type: 'default',
            received_date: receivedDate,
            billing_type: 'post_billing',
          },
        })
      } catch (failure) {
        if (failure.status === 409) onStale()
        else beds.reload()
        throw failure
      }
    })
    if (!result) return
    onSaved(result.admission, `${result.admission.patient_name} was assigned to ${wardBed(result.admission)} and is now Under IP Care.`)
  }

  return <Modal title="Assign Bed" titleIcon={BedDouble} onClose={onClose} busy={busy} className="dialog-nhims assign-bed-dialog">
    <form onSubmit={assignAndReceive}>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={admission} showVisit />
        <div className="receive-fields">
          <label className="form-field">Ward
            <select className="field-control" value={selectedWardId} disabled={busy}
              onChange={(event) => handleWardChange(event.target.value)}>
              {wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="form-field">Received Date
            <input className="field-control" type="datetime-local" value={receivedDate}
              min={manilaInput(admission.admitted_at)} required disabled={busy}
              onChange={(event) => setReceivedDate(event.target.value)} />
            <small>Philippine time (used when receiving patient)</small>
          </label>
        </div>

        <div className="assign-bed-section">
          <div className="assign-bed-head">
            <span className="assign-bed-label">Select Bed &amp; Spot {beds.data && <small>({availableCount} of {bedList.length} available)</small>}</span>
            <span className="assign-bed-legend">
              <span><i className="is-available" />Available</span>
              <span><i className="is-selected" />Selected</span>
              <span><i className="is-occupied" />Occupied</span>
            </span>
          </div>
          {spots.length > 1 && <div className="assign-spot-filters" role="group" aria-label="Filter beds by spot">
            <button type="button" className="assign-spot-pill" aria-pressed={spotFilter === 'all'}
              onClick={() => setSpotFilter('all')}>All Spots</button>
            {spots.map((spot) => <button key={spot} type="button" className="assign-spot-pill"
              aria-pressed={spotFilter === spot} onClick={() => setSpotFilter(spot)}>{spot}</button>)}
          </div>}
          {beds.error ? <LoadError message={beds.error} onRetry={beds.reload} />
            : !beds.data ? <Loading>Loading beds…</Loading>
              : !filteredBeds.length ? <p className="dialog-note">No beds match this spot.</p>
                : <div className="assign-bed-grid" role="radiogroup" aria-label="Ward beds">
                  {filteredBeds.map((bed) => {
                    const isCurrent = sameWard && bed.code === admission.bed
                    const takenByOther = bed.occupied && !isCurrent
                    const isSelected = selectedBed === bed.code
                    return <button key={bed.code} type="button" role="radio" aria-checked={isSelected}
                      disabled={busy || takenByOther}
                      className={`assign-bed-tile${isSelected ? ' is-selected' : ''}${takenByOther ? ' is-occupied' : ''}${isCurrent ? ' is-current' : ''}`}
                      onClick={() => { setSelectedBed(bed.code); setError('') }}>
                      <span className="assign-bed-tile-top">
                        <span className="assign-bed-code"><BedDouble aria-hidden="true" /><strong>{bed.code}</strong></span>
                        <span className="assign-bed-state">{takenByOther ? 'Occupied' : isCurrent ? 'Current' : 'Available'}</span>
                      </span>
                      <span className="assign-bed-spot">{bed.spot || 'Standard Spot'}</span>
                      <strong className="assign-bed-price">₱{formatAmount(bed.daily_rate)}<small>/day</small></strong>
                    </button>
                  })}
                </div>}
          {selectedBedInfo && <div className="assign-bed-summary" role="status">
            <div>
              <span className="assign-bed-summary-label">Selected Bed</span>
              <strong>{selectedBedInfo.code} · {selectedBedInfo.spot || 'Standard Spot'}</strong>
            </div>
            <div className="assign-bed-summary-rate">
              <span className="assign-bed-summary-label">Bed Rate</span>
              <strong>₱{formatAmount(selectedBedInfo.daily_rate)} / day</strong>
            </div>
          </div>}
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-quiet" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" type="submit" disabled={busy || !selectedBed}>
          {busy ? 'Assigning…' : 'Assign Bed & Receive'}
        </button>
      </div>
    </form>
  </Modal>
}

function PatientDetailsDialog({ admission, onClose, onOpenClinical, onDischarge, onAssignBed }) {
  const admissionDetails = admissionTypeDetails(admission.admission_type)
  const isPending = admission.status === READY
  const dischargeUnavailable = admission.status !== IN_CARE
  const dischargeStep = admission.discharge_status === 'marked' ? 'complete'
    : admission.discharge_status === 'advised' ? 'mark' : 'advice'
  const dischargeLabel = admission.status === DISCHARGED ? 'Already Discharged'
    : dischargeStep === 'complete' ? 'Complete Discharge'
      : dischargeStep === 'mark' ? 'Mark for Discharge' : 'Advice Discharge'
  const dischargeTitle = admission.status === DISCHARGED ? 'This patient is already discharged.' : undefined
  const clinicalRecords = [
    ['lab', 'LAB Results', FlaskConical],
    ['rad', 'Radiology', ScanLine],
    ['nursing', 'Nursing Advice', Stethoscope],
    ['orders', 'Orders', ClipboardList],
  ]
  return <Modal title="Patient Details" titleIcon={UserRound} onClose={onClose} className="dialog-nhims patient-details-dialog">
    <div className="patient-details-content">
      <section className="patient-details-profile" aria-label="Patient Profile">
        <span className="patient-details-avatar" aria-hidden="true">{initials(admission.patient_name)}</span>
        <div className="patient-details-name">
          <h3>{admission.patient_name}</h3>
          <p>{admission.patient_number} · {admission.admission_number}</p>
        </div>
        <PatientStatus admission={admission} />
      </section>
      <section className="patient-details-section" aria-label="Admission Overview">
        <dl className="patient-details-overview">
          <PatientDetailField label="Attending Consultant" value={admission.consultant} icon={Stethoscope} />
          <PatientDetailField label="Admission Date" value={formatDateTime(admission.admitted_at)} icon={CalendarDays} />
          <PatientDetailField label="Ward" value={wardBed(admission)} icon={BedDouble} />
        </dl>
      </section>
      <section className="patient-details-section" aria-labelledby="patient-admission-information">
        <h3 id="patient-admission-information"><ClipboardList aria-hidden="true" />Admission Information</h3>
        <dl className="patient-details-information">
          <PatientDetailField label="Sponsor" value={admission.sponsor} />
          <PatientDetailField label="Reason" value={admission.reason_for_admission} />
          <PatientDetailField label="Admission Type" value={admissionDetails.type} />
          <PatientDetailField label="Admission Source" value={admissionDetails.source} />
        </dl>
      </section>
      <section className="patient-details-section patient-clinical-section" aria-labelledby="patient-clinical-records">
        <h3 id="patient-clinical-records"><FolderOpen aria-hidden="true" />Clinical Records</h3>
        <div className="patient-clinical-links">
          {clinicalRecords.map(([kind, label, Icon]) => <button key={kind} type="button" className="patient-clinical-link"
            onClick={() => onOpenClinical(kind)}>
            <Icon aria-hidden="true" /><strong>{label}</strong><span>View <span aria-hidden="true">→</span></span>
          </button>)}
        </div>
      </section>
      <div className="patient-discharge-action">
        {isPending
          ? <button type="button" className="btn btn-primary" onClick={onAssignBed}>
            <BedDouble aria-hidden="true" />Assign Bed
          </button>
          : <button type="button" className="btn btn-primary" disabled={dischargeUnavailable} title={dischargeTitle}
            onClick={() => onDischarge(dischargeStep)}><DoorOpen aria-hidden="true" />{dischargeLabel}</button>}
      </div>
    </div>
  </Modal>
}

/** Nursing WorkBench → Patient List ("Admitted Patients"). */
export default function PatientList({ session, ward, state, onState, onOpenOrders, onNotice }) {
  // Keep page-only dialog and quick-search UI here while the parent owns list and sorting state.
  const [dialog, setDialog] = useState(null)
  const activeTab = state.tab ?? 'all'
  const query = criteriaQuery(state.applied.filter(({ field }) => !['status', 'active'].includes(field)))
  const makePath = (status) => {
    const params = new URLSearchParams(query)
    if (ward) params.set('ward', String(ward.id))
    else params.delete('ward')
    params.set('status', status)
    if (status === DISCHARGED) params.set('active', 'inactive')
    else params.set('active', 'active')
    return `/admissions?${params}`
  }
  const admittedList = useResource(makePath(IN_CARE))
  const pendingList = useResource(makePath(READY))
  const dischargedList = useResource(makePath(DISCHARGED))
  const lists = [admittedList, pendingList, dischargedList]
  const listError = lists.find(({ error }) => error)?.error ?? ''
  const dataReady = lists.every(({ data }) => data)
  const admitted = admittedList.data?.admissions ?? []
  const pending = pendingList.data?.admissions ?? []
  const discharged = dischargedList.data?.admissions ?? []
  const allAdmissions = [...admitted, ...pending, ...discharged]
  const admissions = activeTab === 'admitted' ? admitted : activeTab === 'pending' ? pending
    : activeTab === 'discharged' ? discharged : allAdmissions
  const list = {
    data: dataReady ? true : null,
    error: listError,
    reload: () => lists.forEach(({ reload }) => reload()),
  }
  const filtered = state.quick.trim() ? admissions.filter((admission) => quickMatch(admission, state.quick)) : admissions
  const visible = sortRows(filtered, state.sort)
  // Show PAGE_SIZE patients at a time; a page past the end (after a discharge or a reload) falls back to the last page.
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const page = Math.min(state.page ?? 1, pageCount)
  const pageStart = (page - 1) * PAGE_SIZE
  const pageRows = visible.slice(pageStart, pageStart + PAGE_SIZE)
  const panel = useRef(null)

  function goToPage(next) {
    onState((current) => ({ ...current, page: next }))
    panel.current?.scrollIntoView({ block: 'start' })
  }

  function open(kind, admission, returnToDetails = false) {
    // Select which patient dialog to display and keep its parent details view for a return path.
    setDialog({ kind, admission, returnToDetails })
  }

  function beginDischarge(nextStep) {
    open(nextStep, dialog.admission, true)
  }

  function closeDialog() {
    setDialog((current) => current?.returnToDetails ? { kind: 'details', admission: current.admission } : null)
  }

  function print(printer, admission) {
    // Run a print helper and explain when the browser blocks its popup window.
    if (!printer(admission, session.user.name)) onNotice('Allow pop-ups for IP/Wards to print.')
  }

  function changed(admission, message) {
    // Refresh patient data after a dialog saves a change, then show its optional confirmation.
    list.reload()
    setDialog((current) => current?.admission?.id === admission.id ? { ...current, admission } : current)
    if (message) onNotice(message)
  }

  function completedDischarge(admission) {
    list.reload()
    onState((current) => ({ ...current, tab: 'discharged', page: 1 }))
    setDialog({ kind: 'details', admission })
    onNotice(`${admission.patient_name} was discharged on ${formatDateTime(admission.discharge_date)}.${admission.bed ? ` Bed ${admission.bed} is now vacant.` : ''}`)
  }

  function exportPdf() {
    // Print the visible patient rows with the active criteria as a PDF-style report.
    const tabLabel = { all: 'All Patients', admitted: 'Admitted Patients', pending: 'Pending Patients', discharged: 'Discharged Patients' }[activeTab]
    const otherFilters = state.applied.filter(({ field }) => !['status', 'active'].includes(field))
    const summary = criteriaSummary(otherFilters, session.wards)
    const printed = printSheet({
      title: tabLabel,
      sections: [{ heading: summary === 'All active admissions' ? tabLabel : `${tabLabel} · ${summary}`, table: { columns: exportColumns, rows: visible.map(exportRow) } }],
      footer: `${visible.length} ${visible.length === 1 ? 'patient' : 'patients'} · Printed ${formatDateTime(new Date())} by ${session.user.name}.`,
    })
    if (!printed) onNotice('Allow pop-ups for IP/Wards to save the list as PDF.')
  }

  function exportExcel() {
    // Download the visible patient rows as a dated CSV file that spreadsheet apps can open.
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`admitted-patients-${stamp}.csv`, exportColumns, visible.map(exportRow))
  }

  const sortLabel = state.sort === 'asc' ? 'ascending' : state.sort === 'desc' ? 'descending' : 'none'
  const SortIcon = state.sort === 'asc' ? ArrowUp : state.sort === 'desc' ? ArrowDown : ArrowUpDown

  return <>
    <h1 className="visually-hidden">Patient List</h1>
    <section ref={panel} className="list-panel" aria-labelledby="admitted-patients-title">
      <div className="list-bar">
        <h2 id="admitted-patients-title"><BedDouble aria-hidden="true" />Admitted Patients
          {dataReady && <span className="list-count-badge">{allAdmissions.length} {allAdmissions.length === 1 ? 'Patient' : 'Patients'}</span>}
        </h2>
        <div className="list-bar-tools">
          <label className="patient-search"><Search aria-hidden="true" />
            <input type="search" aria-label="Search patients" placeholder="Search patients…" value={state.quick} maxLength={100}
              onChange={(event) => onState((current) => ({ ...current, quick: event.target.value, page: 1 }))} />
          </label>
          <button type="button" className="list-bar-link" disabled={!visible.length} onClick={exportPdf}><FileText aria-hidden="true" /> PDF</button>
          <button type="button" className="list-bar-link" disabled={!visible.length} onClick={exportExcel}><FileSpreadsheet aria-hidden="true" /> Excel</button>
        </div>
      </div>
      <div className="patient-tabs" role="group" aria-label="Patient status">
        {[
          ['all', 'All', allAdmissions.length],
          ['admitted', 'Admitted', admitted.length],
          ['pending', 'Pending', pending.length],
          ['discharged', 'Discharged', discharged.length],
        ].map(([key, label, count]) => <button key={key} type="button" className="patient-tab"
          aria-pressed={activeTab === key} onClick={() => onState((current) => ({ ...current, tab: key, page: 1 }))}>
          {label} <span>{dataReady ? count : '—'}</span>
        </button>)}
      </div>
      {!list.data ? (list.error ? <LoadError message={list.error} onRetry={list.reload} /> : <Loading>Loading patients…</Loading>)
        : !visible.length ? <div className="empty-state"><UsersRound aria-hidden="true" />
          <p>No patients match this view.</p>
          {state.quick.trim() && <p className="empty-criteria">Quick search “{state.quick.trim()}”</p>}
        </div>
          : <ul className="patient-card-list" aria-label="Patients">{pageRows.map((admission) =>
            <PatientRow key={admission.id} admission={admission} open={open} print={print} onOpenOrders={onOpenOrders}
              sortLabel={sortLabel} SortIcon={SortIcon}
              onSort={() => onState((current) => ({ ...current, sort: current.sort === 'asc' ? 'desc' : 'asc', page: 1 }))} />)}</ul>}
      {list.data && <PatientPager page={page} pageCount={pageCount} first={pageStart + 1} last={pageStart + pageRows.length}
        total={visible.length} limited={activeTab === 'discharged' && !state.quick.trim()} onPage={goToPage} />}
    </section>
    {dialog?.kind === 'details' && <PatientDetailsDialog admission={dialog.admission} onClose={closeDialog}
      onOpenClinical={(kind) => open(kind, dialog.admission, true)} onDischarge={beginDischarge}
      onAssignBed={() => open('assign-bed', dialog.admission, true)} />}
    {dialog?.kind === 'assign-bed' && <AssignBedDialog admission={dialog.admission} wards={session.wards}
      onClose={closeDialog} onStale={list.reload}
      onSaved={(admission, message) => {
        list.reload()
        setDialog({ kind: 'details', admission })
        if (message) onNotice(message)
      }} />}
    {dialog?.kind === 'receive' && <ReceivePatientDialog admission={dialog.admission} staffName={session.user.name}
      onClose={closeDialog} onStale={list.reload} onPrintBlocked={() => onNotice('Allow pop-ups for IP/Wards to print.')}
      onReceived={(admission) => changed(admission, `${admission.patient_name} is now Under IP Care.`)} />}
    {dialog?.kind === 'advice' && <AdviceDischargeDialog admission={dialog.admission} onClose={closeDialog} onChanged={changed} />}
    {dialog?.kind === 'mark' && <MarkForDischargeDialog admission={dialog.admission} onClose={closeDialog} onChanged={changed} />}
    {dialog?.kind === 'orders' && <OrdersListDialog admission={dialog.admission} onClose={closeDialog} />}
    {(dialog?.kind === 'lab' || dialog?.kind === 'rad') && <ServiceOrdersDialog admission={dialog.admission}
      department={dialog.kind === 'lab' ? 'Laboratory' : 'Radiology'} onClose={closeDialog} />}
    {dialog?.kind === 'nursing' && <NursingAdviceDialog admission={dialog.admission} onClose={closeDialog} />}
    {dialog?.kind === 'complete' && <CompleteDischargeDialog admission={dialog.admission} onClose={closeDialog}
      onDischarged={completedDischarge} />}
  </>
}
