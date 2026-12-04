import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown, ArrowUp, ArrowUpDown, CircleMinus, CirclePlus, FileSpreadsheet, FileText, Hospital, HousePlus, LogOut, Microscope, NotebookPen, ScanLine,
  Search, UserCog, UserRound, UsersRound,
} from 'lucide-react'
import {
  AdmissionContext, ConfirmDialog, DISCHARGED, IN_CARE, LoadError, Loading, MARKED_FOR_DISCHARGE, Modal, NOT_AVAILABLE, READY, RecordDetails, TableFooter, downloadCsv,
  formatAmount, formatDateTime, printSheet, useResource, useStoredList, visitLabel, wardBed,
} from './ui.jsx'
import {
  AdviceDischargeDialog, MarkForDischargeDialog, NursingAdviceDialog, OrdersListDialog, ReceivePatientDialog, ServiceOrdersDialog,
  printFaceSheet, printWristBand, statusText,
} from './PatientDialogs.jsx'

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
  const rows = defaultCriteria(options)
  return { rows, applied: rows, showCriteria: false, sort: '', quick: '' }
}

function criteriaQuery(rows) {
  const params = new URLSearchParams()
  for (const { field, value } of rows) {
    if (value.trim()) params.set(field, value.trim())
  }
  return params.toString()
}

/** Keep Patient Status and Active Patients consistent: discharged admissions are the inactive ones. */
function withValue(rows, id, value) {
  const changed = rows.find((row) => row.id === id)
  let next = rows.map((row) => row.id === id ? { ...row, value } : row)
  if (changed?.field === 'status' && value) {
    const active = value === DISCHARGED ? 'inactive' : 'active'
    next = next.map((row) => row.field === 'active' && row.value && row.value !== active ? { ...row, value: active } : row)
  }
  if (changed?.field === 'active' && value) {
    next = next.map((row) => row.field === 'status' && row.value && (row.value === DISCHARGED) !== (value === 'inactive')
      ? { ...row, value: '' } : row)
  }
  return next
}

function CriteriaRow({ row, fields, wards, last, canRemove, canAdd, onField, onValue, onRemove, onAdd }) {
  const definition = criteriaFields[row.field]
  const listed = Boolean(definition.options)
  return <div className="criteria-row">
    <select className="field-control" aria-label="Search field" value={row.field} onChange={(event) => onField(event.target.value)}>
      {fields.map((field) => <option key={field} value={field}>{criteriaFields[field].label}</option>)}
    </select>
    <select className="field-control criteria-operator" aria-label={`Condition for ${definition.label}`} key={row.field}
      defaultValue={listed ? 'is' : 'contains'}>
      <option value={listed ? 'is' : 'contains'}>{listed ? 'Is' : 'Contains'}</option>
    </select>
    {listed
      ? <select className="field-control" aria-label={definition.label} value={row.value} onChange={(event) => onValue(event.target.value)}>
        <option value="">-- Select --</option>
        {definition.options(wards).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      : <input className="field-control" aria-label={definition.label} value={row.value} maxLength={100}
        onChange={(event) => onValue(event.target.value)} />}
    <span className="criteria-row-buttons">
      {canRemove && <button type="button" className="criteria-remove" aria-label={`Remove ${definition.label}`} title="Remove" onClick={onRemove}>
        <CircleMinus aria-hidden="true" />
      </button>}
      {last && <button type="button" className="criteria-add" aria-label="Add a search field" title="Add" disabled={!canAdd} onClick={onAdd}>
        <CirclePlus aria-hidden="true" />
      </button>}
    </span>
  </div>
}

/**
 * Search Criteria panel of the Patient List. fields limits the search fields offered;
 * the Saved Searches controls appear only when savedSearches is given.
 */
export function SearchCriteria({
  rows, fields = Object.keys(criteriaFields), wards, savedSearches, onSavedSearches, onRows, onSearch, onClear, onNotice,
}) {
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const unused = fields.filter((field) => !rows.some((row) => row.field === field))

  function changeField(id, field) {
    onRows(rows.map((row) => row.id === id ? { ...row, field, value: '' } : row))
  }

  function load() {
    const saved = savedSearches.find((entry) => entry.name === selected)
    if (!saved) return
    const wardIds = new Set(wards.map(({ id }) => String(id)))
    const loaded = saved.rows.filter(({ field }) => fields.includes(field))
      .map(({ field, value }) => criteriaRow(field, field === 'ward' && !wardIds.has(value) ? '' : String(value ?? '')))
    onSearch(loaded.length ? loaded : defaultCriteria())
  }

  function save(event) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError('Enter a name for this search.')
      return
    }
    const entry = { name: trimmed, rows: rows.map(({ field, value }) => ({ field, value })), savedAt: new Date().toISOString() }
    const exists = savedSearches.some((saved) => saved.name === trimmed)
    onSavedSearches(exists ? savedSearches.map((saved) => saved.name === trimmed ? entry : saved) : [...savedSearches, entry])
    setSelected(trimmed)
    setName('')
    setNameError('')
    onNotice(exists ? `Saved search “${trimmed}” updated.` : `Search saved as “${trimmed}”.`)
  }

  return <section className="criteria-panel" id="search-criteria" aria-labelledby="search-criteria-title">
    <h2 id="search-criteria-title">Search Criteria</h2>
    <div className="criteria-layout">
      <form className="criteria-form" onSubmit={(event) => { event.preventDefault(); onSearch() }}>
        <div className="criteria-rows">
          {/* As in NHIMS, every row but the last has − and the last row has +. */}
          {rows.map((row, index) => <CriteriaRow key={row.id} row={row} wards={wards}
            fields={fields.filter((field) => field === row.field || !rows.some((other) => other.field === field))}
            last={index === rows.length - 1} canRemove={index < rows.length - 1} canAdd={unused.length > 0}
            onField={(field) => changeField(row.id, field)} onValue={(value) => onRows(withValue(rows, row.id, value))}
            onRemove={() => onRows(rows.filter((other) => other.id !== row.id))}
            onAdd={() => onRows([...rows, criteriaRow(unused[0])])} />)}
        </div>
        <div className="criteria-buttons">
          <button className="btn btn-primary" type="submit">Search</button>
          <button className="btn btn-secondary" type="button" onClick={onClear}>Clear</button>
        </div>
      </form>
      {savedSearches && <>
        <div className="saved-searches">
          <label>Saved Searches
            <select className="field-control" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">-- Select --</option>
              {savedSearches.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
            </select>
          </label>
          <button className="btn btn-secondary" type="button" disabled={!selected} onClick={load}>Go</button>
          <button className="btn btn-secondary" type="button" disabled={!selected} onClick={() => setConfirmDelete(true)}>Delete</button>
        </div>
        <form className="save-search" onSubmit={save}>
          <label>Save Search as
            <input className="field-control" value={name} maxLength={60} aria-invalid={Boolean(nameError)}
              onChange={(event) => { setName(event.target.value); setNameError('') }} />
          </label>
          <button className="btn btn-secondary" type="submit">Save</button>
          {nameError && <span className="field-error" role="alert">{nameError}</span>}
        </form>
      </>}
    </div>
    {confirmDelete && <ConfirmDialog title="Delete Saved Search" message={`Delete the saved search “${selected}”?`}
      confirmLabel="Delete" busyLabel="Deleting…" cancelLabel="Cancel" onClose={() => setConfirmDelete(false)}
      onConfirm={async () => {
        onSavedSearches(savedSearches.filter((entry) => entry.name !== selected))
        onNotice(`Saved search “${selected}” deleted.`)
        setSelected('')
        setConfirmDelete(false)
      }} />}
  </section>
}

/** An icon in the Patient Details cell that opens a menu, like the Administrator and Clinical icons in NHIMS. */
function IconMenu({ label, icon: Icon, patientName, items }) {
  const [position, setPosition] = useState(null)
  const button = useRef(null)
  const menu = useRef(null)
  const open = position !== null

  function show() {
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
      {items.map((item) => <button key={item.label} type="button" role="menuitem" className="icon-menu-item" tabIndex={-1}
        aria-disabled={item.disabled || undefined} title={item.disabled ? item.reason ?? NOT_AVAILABLE : undefined}
        onClick={() => choose(item)}>{item.label}</button>)}
    </div>, document.body)}
  </>
}

const clinicalMenu = [
  'Vital signs', 'EWS', 'SBAR', 'Item Requisition', 'Orders', 'Direct Drug or Material Issue', 'Clinical Notes', 'Drug Administration',
  'Blood Transfusion', 'Nursing Notes', 'Nursing Care Plan', 'Nursing Care Plan Recording', 'Allergy Recording', 'Blood Sugar Recording',
  'Return Request', 'Advice Discharge', 'Discharge Summary', 'Service and Drug Orders List', 'Sample Collection', 'View Planned Services',
  'Speciality Forms', 'Fluid Balance Chart', 'Quick SOFA', 'SOFA', 'Nursing Assessment Form',
]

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

function clinicalItems(admission, open, onOpenOrders) {
  const ready = admission.status === READY
  const discharged = admission.status === DISCHARGED
  const notReceived = 'Receive the patient first. Orders need the status Under IP Care.'
  const actions = {
    Orders: ready ? { disabled: true, reason: notReceived } : discharged
      ? { disabled: true, reason: 'This patient has been discharged.' } : { onSelect: () => onOpenOrders(admission) },
    'Advice Discharge': ready ? { disabled: true, reason: notReceived } : discharged
      ? { disabled: true, reason: 'This patient has been discharged.' } : { onSelect: () => open('advice', admission) },
    'Mark for Discharge': { onSelect: () => open('mark', admission) },
    'Service and Drug Orders List': { onSelect: () => open('orders', admission) },
  }
  // After the discharge advice is saved, Mark for Discharge appears below Advice Discharge.
  const labels = admission.discharge_status
    ? clinicalMenu.flatMap((label) => label === 'Advice Discharge' ? [label, 'Mark for Discharge'] : [label]) : clinicalMenu
  return labels.map((label) => ({ label, ...(actions[label] ?? { disabled: true }) }))
}

function sortRows(rows, sort) {
  if (!sort) return rows
  const direction = sort === 'asc' ? 1 : -1
  return [...rows].sort((first, second) => direction * first.patient_name.localeCompare(second.patient_name, 'en', { sensitivity: 'base' }))
}

function quickMatch(admission, text) {
  const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const searchable = [
    admission.patient_name, admission.patient_number, admission.admission_number, admission.bed,
    admission.consultant, admission.ward_name, admission.sponsor, admission.reason_for_admission, admission.admission_type,
  ].filter(Boolean).join(' ').toLowerCase()
  return words.every((word) => searchable.includes(word))
}

function criteriaSummary(rows, wards) {
  return rows.filter(({ value }) => value.trim()).map(({ field, value }) => {
    const definition = criteriaFields[field]
    const label = definition.options ? definition.options(wards).find(([key]) => key === value)?.[1] ?? value : `contains “${value.trim()}”`
    return `${definition.label} ${definition.options ? 'is ' : ''}${label}`
  }).join(' · ') || 'All active admissions'
}

const exportColumns = ['Patient Name', 'Patient No', 'Admission No', 'Visit No', 'Status', 'Ward / Bed', 'Sponsor', 'Consultant',
  'Reason For Admission', 'Admission Date', 'Admission Type', 'Bal. Amt']
const exportRow = (admission) => [
  admission.patient_name, admission.patient_number, admission.admission_number, visitLabel(admission.visit_number), statusText(admission),
  wardBed(admission), admission.sponsor, admission.consultant, admission.reason_for_admission, formatDateTime(admission.admitted_at),
  admission.admission_type, formatAmount(admission.balance_amount),
]

/** Whether the patient is still waiting to be received on the ward or already admitted, with any discharge step beneath. */
function PatientStatus({ admission }) {
  const inCare = admission.status === IN_CARE
  const [label, tone, detail] = admission.status === READY ? ['Waiting', 'is-ready', 'Not yet received']
    : inCare && admission.discharge_status === 'marked' ? ['Admitted', 'is-marked', 'Marked for Discharge']
      : inCare && admission.discharge_status === 'advised' ? ['Admitted', 'is-advised', 'Advised to Discharge']
        : inCare ? ['Admitted', 'is-care', '']
          : admission.status === DISCHARGED ? ['Discharged', 'is-discharged', '']
            : [statusText(admission), '', '']
  return <span className="patient-status"><span className={`status-pill ${tone}`}>{label}</span>{detail && <small>{detail}</small>}</span>
}

function patientActionItems(admission, open, print, onOpenOrders) {
  const ready = admission.status === READY
  const discharged = admission.status === DISCHARGED
  const notReceived = 'Receive the patient first. Orders need the status Under IP Care.'
  return [
    { label: 'LAB', onSelect: () => open('lab', admission) },
    { label: 'RAD', onSelect: () => open('rad', admission) },
    { label: 'Nursing Advice', onSelect: () => open('nursing', admission) },
    {
      label: 'Orders',
      disabled: ready || discharged,
      reason: ready ? notReceived : discharged ? 'This patient has been discharged.' : undefined,
      onSelect: () => onOpenOrders(admission),
    },
    { label: 'Service and Drug Orders List', onSelect: () => open('orders', admission) },
    {
      label: admission.discharge_status ? 'Mark for Discharge' : 'Advice Discharge',
      disabled: ready || discharged,
      reason: ready ? notReceived : discharged ? 'This patient has been discharged.' : undefined,
      onSelect: () => open(admission.discharge_status ? 'mark' : 'advice', admission),
    },
    {
      label: 'Receive Patient',
      disabled: !ready,
      reason: ready ? undefined : 'Patient has already been received.',
      onSelect: () => open('receive', admission),
    },
    { label: 'Print Admission Face Sheet', onSelect: () => print(printFaceSheet, admission) },
    { label: 'Patient Wrist Band', onSelect: () => print(printWristBand, admission) },
  ]
}

function PatientRow({ admission, open, print, onOpenOrders }) {
  const name = admission.patient_name
  return <tr style={{ cursor: 'pointer' }} onClick={(event) => {
    if (event.target.closest('.actions-cell')) return
    open('info', admission)
  }}>
    <td className="photo-cell"><span className="patient-photo" aria-hidden="true"><UserRound /></span></td>
    <td className="details-cell">
      <strong className="details-name">{name}</strong>
      <span className="details-line"><b>{admission.patient_number}</b></span>
      <span className="details-admission">{admission.admission_number}</span>
      <span className="details-doctor">{[
        admission.consultant, statusText(admission), admission.patient_classification,
        admission.discharge_status === 'advised' && admission.status === IN_CARE && 'Advice Discharge',
      ].filter(Boolean).join(' | ')}</span>
      <span className="details-location">{wardBed(admission)}</span>
    </td>
    <td className="status-cell"><PatientStatus admission={admission} /></td>
    <td>{admission.sponsor ?? '—'}</td>
    <td>{admission.consultant ?? '—'}</td>
    <td className="reason-cell">{admission.reason_for_admission ?? '—'}</td>
    <td className="admission-cell"><span>{formatDateTime(admission.admitted_at)}</span><span className="admission-type">{admission.admission_type ?? '—'}</span></td>
    <td className="amount-cell">{formatAmount(admission.balance_amount)}</td>
    <td className="actions-cell"><span className="details-icons">
      <IconMenu label="Actions" icon={Hospital} patientName={name} items={patientActionItems(admission, open, print, onOpenOrders)} />
    </span></td>
  </tr>
}

/** Nursing WorkBench → Patient List ("Admitted Patients"). */
export default function PatientList({ session, state, onState, onOpenOrders, onNotice }) {
  const [dialog, setDialog] = useState(null)
  const [quickOpen, setQuickOpen] = useState(Boolean(state.quick))
  const [savedSearches, setSavedSearches] = useStoredList(`ipwards.${session.user.employee_id}.savedSearches`)
  const query = criteriaQuery(state.applied)
  const list = useResource(`/admissions${query ? `?${query}` : ''}`)
  const admissions = list.data?.admissions ?? []
  const visible = sortRows(state.quick.trim() ? admissions.filter((admission) => quickMatch(admission, state.quick)) : admissions, state.sort)
  const discharges = state.applied.some(({ field, value }) => (field === 'status' && value === DISCHARGED) || (field === 'active' && value === 'inactive'))

  function search(rows = state.rows) {
    if (criteriaQuery(rows) === query) list.reload()
    onState((current) => ({ ...current, rows, applied: rows }))
  }

  function clear() {
    search(defaultCriteria())
    onState((current) => ({ ...current, quick: '' }))
    setQuickOpen(false)
  }

  function open(kind, admission) {
    setDialog({ kind, admission })
  }

  function print(printer, admission) {
    if (!printer(admission, session.user.name)) onNotice('Allow pop-ups for IP/Wards to print.')
  }

  function changed(admission, message) {
    list.reload()
    if (message) onNotice(message)
  }

  function exportPdf() {
    const printed = printSheet({
      title: 'Admitted Patients',
      sections: [{ heading: criteriaSummary(state.applied, session.wards), table: { columns: exportColumns, rows: visible.map(exportRow) } }],
      footer: `${visible.length} ${visible.length === 1 ? 'patient' : 'patients'} · Printed ${formatDateTime(new Date())} by ${session.user.name}.`,
    })
    if (!printed) onNotice('Allow pop-ups for IP/Wards to save the list as PDF.')
  }

  function exportExcel() {
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`admitted-patients-${stamp}.csv`, exportColumns, visible.map(exportRow))
  }

  const sortLabel = state.sort === 'asc' ? 'ascending' : state.sort === 'desc' ? 'descending' : 'none'
  const SortIcon = state.sort === 'asc' ? ArrowUp : state.sort === 'desc' ? ArrowDown : ArrowUpDown

  return <>
    <h1 className="visually-hidden">Patient List</h1>
    <section className="list-panel" aria-labelledby="admitted-patients-title">
      <div className="list-bar">
        <h2 id="admitted-patients-title">Admitted Patients</h2>
        <div className="list-bar-tools">
          {quickOpen && <input id="admitted-search" className="quick-search" type="search" aria-label="Search admitted patients"
            placeholder="Name, number, bed, ward, or consultant"
            value={state.quick} maxLength={100} autoFocus onChange={(event) => onState((current) => ({ ...current, quick: event.target.value }))} />}
          <button type="button" className="list-bar-link" disabled={!visible.length} onClick={exportPdf}><FileText aria-hidden="true" /> PDF</button>
          <button type="button" className="list-bar-link" disabled={!visible.length} onClick={exportExcel}><FileSpreadsheet aria-hidden="true" /> Excel</button>
          <button type="button" className="search-toggle" aria-expanded={quickOpen} aria-controls="admitted-search"
            onClick={() => {
              if (quickOpen) onState((current) => ({ ...current, quick: '' }))
              setQuickOpen(!quickOpen)
            }}>
            <Search aria-hidden="true" /> Search
          </button>
        </div>
      </div>
      {!session.wards.length ? <div className="empty-state"><UsersRound aria-hidden="true" />
        <p>You have no ward assignment yet.</p>
      </div>
        : !list.data ? (list.error ? <LoadError message={list.error} onRetry={list.reload} /> : <Loading>Loading admitted patients…</Loading>)
        : !visible.length ? <div className="empty-state"><UsersRound aria-hidden="true" />
          <p>No admitted patients match the search criteria.</p>
          <p className="empty-criteria">{criteriaSummary(state.applied, session.wards)}{state.quick.trim() ? ` · Quick search “${state.quick.trim()}”` : ''}</p>
          {state.quick.trim() && <button type="button" className="btn btn-secondary"
            onClick={() => onState((current) => ({ ...current, quick: '' }))}>Clear Search</button>}
        </div>
          : <div className="table-wrap"><table className="nhims-table">
            <thead><tr>
              <th scope="col">Patient Photo</th>
              <th scope="col" aria-sort={sortLabel}>
                <button type="button" className="sort-button" onClick={() => onState((current) => ({ ...current, sort: current.sort === 'asc' ? 'desc' : 'asc' }))}>
                  Patient Details <SortIcon aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Status</th>
              <th scope="col">Sponsor</th>
              <th scope="col">Consultant</th>
              <th scope="col">Reason For Admission</th>
              <th scope="col">Admission</th>
              <th scope="col">Bal. Amt</th>
              <th scope="col">Actions</th>
            </tr></thead>
            <tbody>{visible.map((admission) => <PatientRow key={admission.id} admission={admission} open={open} print={print}
              onOpenOrders={onOpenOrders} />)}</tbody>
          </table></div>}
      {list.data && <TableFooter count={visible.length} noun="patient" plural="patients" limited={discharges && !state.quick.trim()} />}
    </section>
    {dialog?.kind === 'info' && <Modal title="Patient Information" onClose={() => setDialog(null)}>
      <div className="modal-body" style={{ padding: '16px 24px', display: 'grid', gap: '16px' }}>
        <AdmissionContext admission={dialog.admission} />
        <RecordDetails
          fields={[
            ['Patient No', dialog.admission.patient_number],
            ['Admission No', dialog.admission.admission_number],
            ['Visit No', visitLabel(dialog.admission.visit_number)],
            ['Status', statusText(dialog.admission)],
            ['Ward / Bed', wardBed(dialog.admission)],
            ['Sponsor', dialog.admission.sponsor ?? '—'],
            ['Consultant', dialog.admission.consultant ?? '—'],
            ['Classification', dialog.admission.patient_classification ?? '—'],
            ['Admission Type', dialog.admission.admission_type ?? '—'],
            ['Admission Date', formatDateTime(dialog.admission.admitted_at)],
            ['Balance Amount', formatAmount(dialog.admission.balance_amount)],
            ['Reason For Admission', dialog.admission.reason_for_admission ?? '—'],
          ]}
        />
      </div>
      <div className="modal-actions" style={{ padding: '12px 24px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
        <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>Close</button>
        <button type="button" className="btn btn-primary"
          disabled={dialog.admission.status !== READY}
          title={dialog.admission.status !== READY ? 'Patient has already been received' : undefined}
          onClick={() => open('receive', dialog.admission)}>
          {dialog.admission.status === READY ? 'Receive Patient' : 'Already Received'}
        </button>
      </div>
    </Modal>}
    {dialog?.kind === 'receive' && <ReceivePatientDialog admission={dialog.admission} staffName={session.user.name}
      onClose={() => setDialog(null)} onStale={list.reload} onPrintBlocked={() => onNotice('Allow pop-ups for IP/Wards to print.')}
      onReceived={(admission) => changed(admission, `${admission.patient_name} is now Under IP Care.`)} />}
    {dialog?.kind === 'advice' && <AdviceDischargeDialog admission={dialog.admission} onClose={() => setDialog(null)} onChanged={changed} />}
    {dialog?.kind === 'mark' && <MarkForDischargeDialog admission={dialog.admission} onClose={() => setDialog(null)} onChanged={changed} />}
    {dialog?.kind === 'orders' && <OrdersListDialog admission={dialog.admission} onClose={() => setDialog(null)} />}
    {(dialog?.kind === 'lab' || dialog?.kind === 'rad') && <ServiceOrdersDialog admission={dialog.admission}
      department={dialog.kind === 'lab' ? 'Laboratory' : 'Radiology'} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'nursing' && <NursingAdviceDialog admission={dialog.admission} onClose={() => setDialog(null)} />}
  </>
}
