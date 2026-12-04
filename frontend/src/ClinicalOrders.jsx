import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check, ChevronDown, ChevronLeft, ChevronsDown, ChevronsRight, ChevronsUp, Droplets, FileStack, FlaskConical, MessageSquareText, NotebookPen, Package, Pill, Plus, Search, Syringe, UserRound, Utensils, X,
} from 'lucide-react'
import { api } from './api'
import {
  ConfirmDialog, IN_CARE, LoadError, Loading, Modal, NOT_AVAILABLE, ageText, daysSince, formatAmount, formatDateTime, manilaInput,
  newRequestKey, useResource, useStoredList, visitLabel, wardBed,
} from './ui.jsx'
import { NursingAdvicePanel, OrdersListDialog, orderTypeLabels, statusText } from './PatientDialogs.jsx'

const ORDER_TYPES = ['diagnostic', 'drug', 'supply']
/** The order tabs of the NHIMS order entry screen. Tabs that IP/Wards does not provide are shown but unavailable. */
const tabs = [
  { key: 'diagnostic', label: 'Diagnostic Tests', icon: FlaskConical },
  { key: 'drug', label: 'Pharmacy', icon: Pill },
  { key: 'package', label: 'Package', icon: Package, unavailable: true },
  { key: 'direct', label: 'Direct', icon: ChevronsRight, unavailable: true },
  { key: 'orderset', label: 'Orderset', icon: FileStack },
  { key: 'diet', label: 'Diet Prescription', icon: Utensils, unavailable: true },
  { key: 'supply', label: 'Medical Supplies', icon: Syringe },
  { key: 'nursing', label: 'Nursing Advice', icon: NotebookPen },
  { key: 'hd', label: 'HD Prescription', icon: Droplets, unavailable: true },
]
const MAX_LINES = 50
const OTHER = '__other__'
const timesPerDay = { Daily: 1, 'Twice daily': 2, 'Three times daily': 3, 'Four times daily': 4 }
const drugInstructions = ['Before meals', 'After meals', 'With meals', 'At bedtime', 'On an empty stomach']
const noLines = () => ({ diagnostic: [], drug: [], supply: [] })

function matches(item, text) {
  const searchable = [item.name, item.item_name, item.code, item.department, item.service_center].filter(Boolean).join(' ').toLowerCase()
  return text.toLowerCase().trim().split(/\s+/).every((word) => searchable.includes(word))
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort()
}

function frequencyOf(line) {
  return line.frequency === OTHER ? line.customFrequency.trim() : line.frequency
}

/** Total Qty from Intake Qty, Frequency, and No.Days. Null when the frequency has no fixed number of doses. */
function computedTotal(line) {
  const intake = Number(line.intake)
  if (!(intake > 0)) return null
  if (line.frequency === 'Once') return Math.ceil(intake - 1e-9)
  const perDay = timesPerDay[line.frequency]
  const days = Number(line.days)
  if (!perDay || !Number.isInteger(days) || days < 1) return null
  return Math.ceil(intake * perDay * days - 1e-9)
}

function totalOf(line) {
  const computed = computedTotal(line)
  if (computed !== null) return computed
  return String(line.quantity).trim() === '' ? Number.NaN : Number(line.quantity)
}

function makeLine(type, item, defaults, settings = {}) {
  if (type === 'diagnostic') return { item }
  if (type === 'supply') return { item, quantity: '1', store: defaults.store, startDate: manilaInput(), ...settings }
  return {
    item, frequency: '', customFrequency: '', dose: '', intake: '1', startDate: manilaInput(), days: '1', quantity: '',
    priority: defaults.priority, instructions: '', store: defaults.store, remarks: '', dischargeMedication: false,
    route: item.default_route && defaults.routes.includes(item.default_route) ? item.default_route : '', ...settings,
  }
}

/** Line settings from a draft or order set, checked against today's reference lists. */
function savedSettings(type, entry, defaults) {
  if (type === 'diagnostic') return {}
  const text = (value) => (value === undefined || value === null ? '' : String(value))
  const settings = {
    store: defaults.stores.includes(entry.store) ? entry.store : defaults.store,
    startDate: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text(entry.start_date)) ? entry.start_date : manilaInput(),
  }
  if (type === 'supply') return { ...settings, quantity: text(entry.quantity) || '1' }
  const custom = text(entry.custom_frequency) || (entry.frequency && !defaults.frequencies.includes(entry.frequency) ? text(entry.frequency) : '')
  return {
    ...settings,
    frequency: custom ? OTHER : text(entry.frequency),
    customFrequency: custom,
    dose: text(entry.dose),
    intake: text(entry.intake) || '1',
    days: text(entry.days) || '1',
    quantity: text(entry.quantity),
    priority: defaults.priorities.includes(entry.priority) ? entry.priority : defaults.priority,
    instructions: text(entry.instructions),
    remarks: text(entry.remarks),
    dischargeMedication: entry.discharge_medication === true,
    // Without a saved route, the line keeps the item's usual one.
    ...(defaults.routes.includes(entry.route) ? { route: entry.route } : {}),
  }
}

/** Lines in the form kept by drafts and order sets. Order sets leave out start dates. */
function storedLines(lines, { withDates }) {
  const date = (line) => (withDates ? { start_date: line.startDate } : {})
  return {
    diagnostic: lines.diagnostic.map(({ item }) => ({ catalog_item_id: item.id })),
    drug: lines.drug.map((line) => ({
      catalog_item_id: line.item.id, frequency: line.frequency === OTHER ? '' : line.frequency,
      custom_frequency: line.frequency === OTHER ? line.customFrequency : '', dose: line.dose, intake: line.intake, days: line.days,
      quantity: line.quantity, priority: line.priority, instructions: line.instructions, store: line.store, remarks: line.remarks,
      discharge_medication: line.dischargeMedication, route: line.route, ...date(line),
    })),
    supply: lines.supply.map((line) => ({ catalog_item_id: line.item.id, quantity: line.quantity, store: line.store, ...date(line) })),
  }
}

/** API items for one order type, or the first problem to fix. */
function orderItems(type, typeLines, admittedInput) {
  if (type === 'diagnostic') return { items: typeLines.map(({ item }) => ({ catalog_item_id: item.id })) }
  const dateLabel = type === 'drug' ? 'the start date' : 'Effective From'
  for (const line of typeLines) {
    const name = line.item.name
    if (!line.startDate) return { error: `Enter ${dateLabel} for ${name}.`, line: line.item.id }
    if (admittedInput && line.startDate < admittedInput) {
      return { error: `${dateLabel[0].toUpperCase()}${dateLabel.slice(1)} for ${name} cannot be earlier than the admission date.`, line: line.item.id }
    }
    if (type === 'supply') {
      if (!/^\d+$/.test(String(line.quantity).trim()) || Number(line.quantity) < 1 || Number(line.quantity) > 100000) {
        return { error: `Enter a quantity from 1 to 100000 for ${name}.`, line: line.item.id }
      }
      continue
    }
    if (!frequencyOf(line)) return { error: `Select the frequency for ${name}.`, line: line.item.id }
    const intake = String(line.intake).trim()
    if (!/^\d+(\.\d{1,2})?$/.test(intake) || Number(intake) < 0.01 || Number(intake) > 10000) {
      return { error: `Enter an intake quantity from 0.01 to 10000 for ${name}.`, line: line.item.id }
    }
    const days = String(line.days).trim()
    if (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 365) {
      return { error: `Enter the number of days, from 1 to 365, for ${name}.`, line: line.item.id }
    }
    const total = totalOf(line)
    if (!Number.isInteger(total) || total < 1 || total > 100000) {
      return { error: `Enter the total quantity, from 1 to 100000, for ${name}.`, line: line.item.id }
    }
  }
  if (type === 'supply') {
    return {
      items: typeLines.map((line) => ({
        catalog_item_id: line.item.id, quantity: Number(line.quantity), store: line.store || null, start_date: line.startDate,
      })),
    }
  }
  return {
    items: typeLines.map((line) => ({
      catalog_item_id: line.item.id, quantity: totalOf(line), frequency: frequencyOf(line), dose: line.dose.trim() || null,
      intake_quantity: Number(line.intake), start_date: line.startDate, days: Number(line.days), priority: line.priority,
      instructions: line.instructions.trim() || null, store: line.store || null, remarks: line.remarks.trim() || null,
      discharge_medication: line.dischargeMedication, route: line.route || null,
    })),
  }
}

function countLabel(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

const shown = (value) => (value === null || value === undefined || value === '' ? '—' : value)

/**
 * The patient card of the order entry screen: who the patient is at the top, then every field of the NHIMS
 * banner as a label over its value.
 */
function CpoeHeader({ admission }) {
  const [remarksOpen, setRemarksOpen] = useState(false)
  const days = daysSince(admission.admitted_at)
  const field = (label, value, className) => <div className={className}><dt>{label}</dt><dd>{shown(value)}</dd></div>
  const age = admission.birth_date ? ageText(admission.birth_date) : null
  return <section className="cpoe-patient" aria-label="Patient">
    <div className="cpoe-patient-head">
      <span className="patient-photo is-large" aria-hidden="true"><UserRound /></span>
      <div className="cpoe-patient-id">
        <h2 className="cpoe-patient-name">{admission.patient_name}</h2>
        <dl className="cpoe-patient-meta">
          {field('MRNO', admission.patient_number)}
          {field('Sex', admission.sex)}
          {field('Age', age)}
        </dl>
        <p className="cpoe-patient-tags">
          <span className={`status-pill ${admission.status === 'ready_for_admission' ? 'is-ready' : admission.status === 'marked_for_discharge' ? 'is-marked' : admission.status === 'discharged' ? 'is-discharged' : 'is-care'}`}>{statusText(admission)}</span>
          <span className="cpoe-location">{wardBed(admission)}</span>
        </p>
      </div>
      <div className="cpoe-patient-actions">
        <button type="button" className="btn btn-secondary" aria-haspopup="dialog" aria-label="View remarks" onClick={() => setRemarksOpen(true)}>
          <MessageSquareText aria-hidden="true" /> Remarks
        </button>
        <label className="cpoe-external" title={NOT_AVAILABLE}><input type="checkbox" disabled /> External Patient</label>
      </div>
    </div>
    <dl className="cpoe-patient-grid">
      {field('Phone', admission.phone)}
      {field('Religion', admission.religion)}
      {field('Location', wardBed(admission))}
      {field('Consultant', admission.consultant)}
      {field('Admitting Doctor', admission.admitting_doctor)}
      {field('Current Visit', `In-Patient (${statusText(admission)})`)}
      {field('Visit No', visitLabel(admission.visit_number))}
      {field('Admit On', `${formatDateTime(admission.admitted_at)} (${countLabel(days, 'day')} in IP Care)`)}
      {field('Patient Condition', admission.patient_condition)}
      {field('Occupation', admission.occupation)}
      {field('Weight', admission.weight_kg ? `${Number(admission.weight_kg)} kg` : null)}
      {field('Account Balance', formatAmount(admission.balance_amount))}
      {field('Patient Category', admission.patient_category)}
      {field('Patient Classification', admission.patient_classification)}
      {field('Waiver Flag Applicable', admission.waiver_flag ? 'Yes' : 'No')}
      {field('Admission No', admission.admission_number)}
      {field('Admission Type', admission.admission_type, 'is-wide')}
      {field('Reason For Admission', admission.reason_for_admission, 'is-wide')}
    </dl>
    {remarksOpen && <Modal title="Remarks" onClose={() => setRemarksOpen(false)} className="dialog-nhims">
      <div className="dialog-body"><p className="remarks-text">{admission.admission_remarks || 'No remarks on this admission.'}</p></div>
      <div className="dialog-footer nhims-actions">
        <button className="btn btn-secondary" type="button" autoFocus onClick={() => setRemarksOpen(false)}>Close</button>
      </div>
    </Modal>}
  </section>
}

function RemoveButton({ name, disabled, onClick }) {
  return <button type="button" className="grid-remove" aria-label={`Remove ${name}`} title="Remove" disabled={disabled} onClick={onClick}>
    <X aria-hidden="true" />
  </button>
}

function ToolsRow({ children, actions }) {
  return <div className="cpoe-tools"><span className="cpoe-links">{children}</span>{actions && <span className="cpoe-tool-buttons">{actions}</span>}</div>
}

function DiagnosticTab({ catalog, lines, busy, onAdd, onRemove, onPrevious }) {
  const empty = { department: '', serviceCenter: '', serviceName: '' }
  const [open, setOpen] = useState(false)
  const [filters, setFilters] = useState(empty)
  const [applied, setApplied] = useState(empty)
  const [picked, setPicked] = useState([])
  // The ▼ and ▲ buttons beside Add Service show or hide the service list, for example to see the grid below.
  const [listShown, setListShown] = useState(true)
  const added = new Set(lines.map((line) => line.item.id))
  const departments = unique(catalog.map((item) => item.department))
  const centers = unique(catalog.filter((item) => !filters.department || item.department === filters.department).map((item) => item.service_center))
  const results = catalog.filter((item) => (!applied.department || item.department === applied.department)
    && (!applied.serviceCenter || item.service_center === applied.serviceCenter) && matches(item, applied.serviceName))
  // Checks stay across searches, so name every checked service, including those the current search hides.
  const pickedNames = catalog.filter((item) => picked.includes(item.id)).map((item) => item.name)
  const room = MAX_LINES - lines.length

  function newOrders() {
    setFilters(empty)
    setApplied(empty)
    setPicked([])
    setListShown(true)
    setOpen(true)
  }

  function search() {
    setApplied(filters)
    setListShown(true)
    setOpen(true)
  }

  function addService() {
    onAdd(catalog.filter((item) => picked.includes(item.id)))
    setPicked([])
  }

  return <>
    <ToolsRow actions={<>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={search}><Search aria-hidden="true" /> Search</button>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={newOrders}>New Orders</button>
    </>}>
      <button type="button" className="cpoe-link" onClick={onPrevious}>Previous Orders</button>
    </ToolsRow>
    {open && <div className="dx-order">
      <div className="dx-filters">
        <label className="form-field">Department
          <select className="field-control" value={filters.department}
            onChange={(event) => setFilters({ ...filters, department: event.target.value, serviceCenter: '' })}>
            <option value="">All</option>
            {departments.map((department) => <option key={department}>{department}</option>)}
          </select>
        </label>
        <label className="form-field">Service Center
          <select className="field-control" value={filters.serviceCenter} onChange={(event) => setFilters({ ...filters, serviceCenter: event.target.value })}>
            <option value="">All</option>
            {centers.map((center) => <option key={center}>{center}</option>)}
          </select>
        </label>
        <label className="form-field">Service Name
          <input className="field-control" type="search" value={filters.serviceName} maxLength={100}
            onChange={(event) => setFilters({ ...filters, serviceName: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                search()
              }
            }} />
        </label>
      </div>
      {!listShown ? null : results.length ? <ul className="dx-results" aria-label="Diagnostic services">
        {results.map((item) => {
          const inOrder = added.has(item.id)
          const checked = inOrder || picked.includes(item.id)
          return <li key={item.id}><label className={`dx-check ${checked ? 'is-checked' : ''}`}>
            <input type="checkbox" checked={checked} disabled={busy || inOrder || (!checked && picked.length >= room)}
              onChange={() => setPicked((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} />
            <span className="dx-name"><strong>{item.name}</strong><small>{[item.code, item.department, item.service_center].filter(Boolean).join(' · ')}</small></span>
            {inOrder && <em>Added</em>}
          </label></li>
        })}
      </ul> : <p className="cpoe-empty" role="status">No services match this search.</p>}
      <div className="dx-actions">
        <span className="dx-toggles">
          <button type="button" className="dx-toggle" aria-label="Show the service list" title="Show the service list"
            disabled={listShown} onClick={() => setListShown(true)}><ChevronsDown aria-hidden="true" /></button>
          <button type="button" className="dx-toggle" aria-label="Hide the service list" title="Hide the service list"
            disabled={!listShown} onClick={() => setListShown(false)}><ChevronsUp aria-hidden="true" /></button>
        </span>
        <button type="button" className="btn btn-primary" disabled={busy || !picked.length} onClick={addService}>
          <Plus aria-hidden="true" /> Add Service
        </button>
        <span className="dx-picked" role="status">{picked.length
          ? `${picked.length} checked: ${pickedNames.join(', ')}` : 'Check the services to add. Checks stay when you search again.'}</span>
      </div>
    </div>}
    <div className="table-wrap"><table className="cpoe-grid">
      <thead><tr><th scope="col">Service Name</th><th scope="col">Code</th><th scope="col">Department</th>
        <th scope="col">Service Center</th><th scope="col">Action</th></tr></thead>
      <tbody>{lines.length ? lines.map(({ item }) => <tr key={item.id}>
        <td><strong>{item.name}</strong></td><td>{item.code}</td><td>{item.department ?? '—'}</td><td>{item.service_center ?? '—'}</td>
        <td><RemoveButton name={item.name} disabled={busy} onClick={() => onRemove(item.id)} /></td>
      </tr>) : <tr><td colSpan={5} className="grid-empty">No services in this order. Select New Orders to add services.</td></tr>}</tbody>
    </table></div>
  </>
}

/** A drug item's form and strength, such as "Tablet · 500 mg". */
function formStrength(item) {
  return [item.dosage_form, item.strength].filter(Boolean).join(' · ')
}

const stockFormat = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 })

/**
 * Pharmacy tab. Generic: type the generic name (results appear as you type, without Enter) and select Add, or ▼ to
 * list that generic's items in Trade. Trade: each item's stock per store; Add orders that item from that store.
 */
function PharmacyTab({ catalog, lines, reference, admittedInput, busy, invalidLine, onAdd, onChange, onReplace, onRemove, onPrevious }) {
  const [searchOpen, setSearchOpen] = useState(true)
  const [generic, setGeneric] = useState('')
  const [trade, setTrade] = useState('')
  const [tradeGeneric, setTradeGeneric] = useState('')
  const added = new Set(lines.map((line) => line.item.id))
  const room = MAX_LINES - lines.length
  const itemsOf = (name) => catalog.filter((item) => item.name === name)
  // One row per generic name; a generic can have several items (tablet, syrup, ampule).
  const generics = generic.trim() ? unique(catalog.filter((item) => matches(item, generic)).map((item) => item.name)) : []
  const tradeItems = trade.trim() ? catalog.filter((item) => matches(item, trade)) : tradeGeneric ? itemsOf(tradeGeneric) : []
  const noEnter = (event) => { if (event.key === 'Enter') event.preventDefault() }

  function addGeneric(name) {
    // The generic's first item that is not in the order yet; choose another under Item Name.
    const item = itemsOf(name).find((entry) => !added.has(entry.id))
    if (item) onAdd([item])
    setTradeGeneric(name)
  }

  return <>
    <div className="rx-mode"><label><input type="radio" name="pharmacy-mode" defaultChecked /> Generic / Item</label></div>
    <ToolsRow actions={<button type="button" className="btn btn-secondary" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
      <Search aria-hidden="true" /> Search
    </button>}>
      <button type="button" className="cpoe-link" onClick={onPrevious}>Previous Orders</button>
    </ToolsRow>
    {searchOpen && <div className="rx-search">
      <div className="rx-box">
        <div className="rx-box-head">
          <label>Generic
            <input type="search" value={generic} maxLength={100} placeholder="Type the generic drug name"
              onChange={(event) => setGeneric(event.target.value)} onKeyDown={noEnter} />
          </label>
          <button type="button" className="cpoe-link" aria-disabled="true" title={NOT_AVAILABLE}>Add External Drug</button>
        </div>
        {generics.length ? <ul className="rx-results" aria-label="Generic drugs">
          {generics.map((name) => {
            const items = itemsOf(name)
            const allAdded = items.every((item) => added.has(item.id))
            return <li key={name} className={tradeGeneric === name && !trade.trim() ? 'is-selected' : ''}>
              <span className="dx-name"><strong>{name}</strong><small>{items.map(formStrength).filter(Boolean).join(', ')}</small></span>
              <span className="rx-actions">
                <button type="button" className="rx-items" aria-label={`Show the items of ${name} in Trade`} title="Show the items in Trade"
                  aria-pressed={tradeGeneric === name && !trade.trim()} onClick={() => { setTradeGeneric(name); setTrade('') }}>
                  <ChevronDown aria-hidden="true" />
                </button>
                {allAdded ? <span className="rx-added"><Check aria-hidden="true" /> Added</span>
                  : <button type="button" className="btn-add" aria-label={`Add ${name}`} disabled={busy || room <= 0} onClick={() => addGeneric(name)}>
                    <Plus aria-hidden="true" /> Add
                  </button>}
              </span>
            </li>
          })}
        </ul> : <p className="rx-hint" role="status">{generic.trim() ? 'No generic drugs match.'
          : 'Type the generic name. Matching drugs appear as you type, so there is no need to press Enter.'}</p>}
      </div>
      <div className="rx-box">
        <div className="rx-box-head">
          <label>Trade
            <input type="search" value={trade} maxLength={100} placeholder="Type an item name" onChange={(event) => setTrade(event.target.value)}
              onKeyDown={noEnter} />
          </label>
          {!trade.trim() && tradeGeneric && <span className="rx-trade-for">Items of {tradeGeneric}</span>}
        </div>
        {tradeItems.length ? <div className="rx-trade"><table className="cpoe-grid is-readonly">
          <thead><tr><th scope="col">Item Name</th><th scope="col">Stock</th><th scope="col">Store</th><th scope="col"><span className="visually-hidden">Add</span></th></tr></thead>
          <tbody>{tradeItems.flatMap((item) => (item.stocks ?? []).map(({ store, quantity }) => <tr key={`${item.id}-${store}`}>
            <td>{item.item_name || item.name}</td>
            <td className={`rx-stock ${quantity > 0 ? '' : 'is-empty'}`}>{stockFormat.format(quantity)}</td>
            <td>{store}</td>
            <td className="grid-center">{added.has(item.id) ? <span className="rx-added"><Check aria-hidden="true" /> Added</span>
              : <button type="button" className="btn-add" aria-label={`Add ${item.item_name || item.name} from ${store}`} disabled={busy || room <= 0}
                onClick={() => onAdd([item], () => ({ store }))}><Plus aria-hidden="true" /> Add</button>}</td>
          </tr>))}</tbody>
        </table></div> : <p className="rx-hint" role="status">{trade.trim() ? 'No items match.'
          : 'Select ▼ beside a generic name to see its items and stock, or type an item name.'}</p>}
      </div>
    </div>}
    <datalist id="drug-instructions">{drugInstructions.map((instruction) => <option key={instruction} value={instruction} />)}</datalist>
    <div className="table-wrap"><table className="cpoe-grid rx-grid">
      <thead><tr>
        <th scope="col">Generic Name</th><th scope="col">Item Name</th>
        <th scope="col">Frequency<span className="required-mark" aria-hidden="true">*</span></th>
        <th scope="col">Dose</th><th scope="col">Intake Qty<span className="required-mark" aria-hidden="true">*</span></th>
        <th scope="col">Start date<span className="required-mark" aria-hidden="true">*</span></th>
        <th scope="col">No.Days<span className="required-mark" aria-hidden="true">*</span></th><th scope="col">Total Qty</th>
        <th scope="col">Priority</th><th scope="col">Drug Instruction</th><th scope="col">Store</th><th scope="col">Remarks</th>
        <th scope="col">Discharge Medication</th><th scope="col">Action</th>
      </tr></thead>
      <tbody>{lines.length ? lines.map((line) => {
        const { item } = line
        // Labels name the item, since a generic can be ordered as more than one item.
        const label = item.item_name || item.name
        const change = (field) => (event) => onChange(item.id, field, event.target.type === 'checkbox' ? event.target.checked : event.target.value)
        const computed = computedTotal(line)
        return <tr key={item.id} className={invalidLine === item.id ? 'is-invalid' : ''}>
          <td className="rx-generic">
            <strong>{item.name}</strong>
            {formStrength(item) && <small className="grid-sub">{formStrength(item)}</small>}
            <select aria-label={`Route for ${label}`} value={line.route} disabled={busy} onChange={change('route')}>
              <option value="">-- Route --</option>
              {reference.routes.map((route) => <option key={route}>{route}</option>)}
            </select>
          </td>
          <td><select aria-label={`Item Name for ${label}`} title={label} value={item.id} disabled={busy}
            onChange={(event) => onReplace(item.id, catalog.find((entry) => entry.id === Number(event.target.value)))}>
            {itemsOf(item.name).map((entry) => <option key={entry.id} value={entry.id} disabled={entry.id !== item.id && added.has(entry.id)}>
              {entry.item_name || entry.name}
            </option>)}
          </select></td>
          <td>
            <select aria-label={`Frequency for ${label}`} value={line.frequency} disabled={busy} onChange={change('frequency')}>
              <option value="">-- Select --</option>
              {reference.frequencies.map((frequency) => <option key={frequency}>{frequency}</option>)}
              <option value={OTHER}>Other</option>
            </select>
            {line.frequency === OTHER && <input aria-label={`Other frequency for ${label}`} value={line.customFrequency} maxLength={100}
              placeholder="Frequency" disabled={busy} onChange={change('customFrequency')} />}
          </td>
          <td><input aria-label={`Dose for ${label}`} value={line.dose} maxLength={100} placeholder="500 mg" disabled={busy} onChange={change('dose')} /></td>
          <td><input className="grid-number" aria-label={`Intake Qty for ${label}`} type="number" inputMode="decimal" min="0.01" max="10000"
            step="0.01" value={line.intake} disabled={busy} onChange={change('intake')} /></td>
          <td><input aria-label={`Start date for ${label}`} type="datetime-local" min={admittedInput} value={line.startDate} disabled={busy}
            onChange={change('startDate')} /></td>
          <td><input className="grid-number" aria-label={`No.Days for ${label}`} type="number" inputMode="numeric" min="1" max="365" step="1"
            value={line.days} disabled={busy} onChange={change('days')} /></td>
          <td>{computed !== null
            ? <output aria-label={`Total Qty for ${label}`}>{computed}<small className="grid-sub"> {item.unit}</small></output>
            : <input className="grid-number" aria-label={`Total Qty for ${label}`} type="number" inputMode="numeric" min="1" max="100000"
              step="1" value={line.quantity} disabled={busy} onChange={change('quantity')} />}</td>
          <td><select aria-label={`Priority for ${label}`} value={line.priority} disabled={busy} onChange={change('priority')}>
            {reference.priorities.map((priority) => <option key={priority}>{priority}</option>)}
          </select></td>
          <td><input aria-label={`Drug Instruction for ${label}`} list="drug-instructions" value={line.instructions} maxLength={500}
            disabled={busy} onChange={change('instructions')} /></td>
          <td><select aria-label={`Store for ${label}`} value={line.store} disabled={busy} onChange={change('store')}>
            {reference.stores.map((store) => <option key={store}>{store}</option>)}
          </select></td>
          <td><textarea aria-label={`Remarks for ${label}`} rows={1} value={line.remarks} maxLength={500} disabled={busy} onChange={change('remarks')} /></td>
          <td className="grid-center"><input type="checkbox" aria-label={`Discharge Medication for ${label}`} checked={line.dischargeMedication}
            disabled={busy} onChange={change('dischargeMedication')} /></td>
          <td><RemoveButton name={label} disabled={busy} onClick={() => onRemove(item.id)} /></td>
        </tr>
      }) : <tr><td colSpan={14} className="grid-empty">No medication in this order. Search the generic name, then select Add.</td></tr>}</tbody>
    </table></div>
    {lines.some((line) => computedTotal(line) === null) && <p className="grid-note">Total Qty is calculated from Intake Qty, Frequency, and No.Days.
      Enter it yourself for As needed, As per instruction, and Other frequencies.</p>}
  </>
}

function MaterialOrderDialog({ catalog, stores, addedIds, room, onAdd, onClose }) {
  const [store, setStore] = useState(stores[0] ?? '')
  const [name, setName] = useState('')
  const results = catalog.filter((item) => matches(item, name))

  return <Modal title="Material Order" onClose={onClose} className="dialog-nhims dialog-wide">
    <div className="dialog-body dialog-stack">
      <div className="material-filters">
        <fieldset className="material-scope">
          <legend className="visually-hidden">Materials to list</legend>
          <label title="IP/Wards lists available materials only"><input type="radio" name="material-scope" disabled /> All Materials</label>
          <label><input type="radio" name="material-scope" defaultChecked /> Available Materials</label>
        </fieldset>
        <label className="form-field">Store
          <select className="field-control" value={store} onChange={(event) => setStore(event.target.value)}>
            {stores.map((entry) => <option key={entry}>{entry}</option>)}
          </select>
        </label>
        <label className="form-field">Material Name
          <span className="search-box"><Search aria-hidden="true" />
            <input type="search" value={name} maxLength={100} autoFocus placeholder="Type a material name"
              onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} />
          </span>
        </label>
      </div>
      {results.length ? <ul className="material-results" aria-label="Materials">
        {results.map((item) => <li key={item.id}>{addedIds.has(item.id)
          ? <span className="material-option is-added"><span className="dx-name"><strong>{item.name}</strong><small>{item.unit}</small></span>
            <span className="rx-added"><Check aria-hidden="true" /> Added</span></span>
          : <button type="button" className="material-option" disabled={room <= 0} onClick={() => onAdd(item, store)}>
            <span className="dx-name"><strong>{item.name}</strong><small>{item.unit} · {item.code}</small></span><Plus aria-hidden="true" />
          </button>}</li>)}
      </ul> : <p className="dialog-note" role="status">No materials match this name.</p>}
    </div>
    <div className="dialog-footer">
      <span className="dialog-footer-note" role="status">{countLabel(addedIds.size, 'material')} in this order</span>
      <button className="btn btn-primary" type="button" onClick={onClose}>Close</button>
    </div>
  </Modal>
}

function SuppliesTab({ lines, reference, admittedInput, busy, invalidLine, onOpenMaterial, onChange, onRemove, onPrevious }) {
  return <>
    <ToolsRow>
      <button type="button" className="cpoe-link" onClick={onPrevious}>Previous Orders</button>
      <button type="button" className="cpoe-link" disabled={busy} onClick={onOpenMaterial}>Add Orders</button>
    </ToolsRow>
    <div className="table-wrap"><table className="cpoe-grid">
      <thead><tr><th scope="col">Material Name</th><th scope="col">Qty</th><th scope="col">Store</th>
        <th scope="col">Effective From</th><th scope="col">Action</th></tr></thead>
      <tbody>{lines.length ? lines.map((line) => {
        const { item } = line
        const change = (field) => (event) => onChange(item.id, field, event.target.value)
        return <tr key={item.id} className={invalidLine === item.id ? 'is-invalid' : ''}>
          <td><strong>{item.name}</strong></td>
          <td><span className="grid-quantity"><input className="grid-number" aria-label={`Qty for ${item.name}`} type="number" inputMode="numeric"
            min="1" max="100000" step="1" value={line.quantity} disabled={busy} onChange={change('quantity')} /> {item.unit}</span></td>
          <td><select aria-label={`Store for ${item.name}`} value={line.store} disabled={busy} onChange={change('store')}>
            {reference.stores.map((store) => <option key={store}>{store}</option>)}
          </select></td>
          <td><input aria-label={`Effective From for ${item.name}`} type="datetime-local" min={admittedInput} value={line.startDate} disabled={busy}
            onChange={change('startDate')} /></td>
          <td><RemoveButton name={item.name} disabled={busy} onClick={() => onRemove(item.id)} /></td>
        </tr>
      }) : <tr><td colSpan={5} className="grid-empty">No materials in this order. Select Add Orders to choose materials.</td></tr>}</tbody>
    </table></div>
  </>
}

function OrdersetTab({ sets, catalogById, busy, onApply, onDelete }) {
  if (!sets.length) {
    return <p className="cpoe-empty">No order sets yet. Add items on the order tabs, then select Save as order set to reuse them for other patients.</p>
  }
  const names = (set) => ORDER_TYPES.flatMap((type) => (Array.isArray(set.lines?.[type]) ? set.lines[type] : [])
    .map((entry) => catalogById.get(Number(entry.catalog_item_id))?.name ?? 'Unavailable item')).join(', ') || '—'
  return <div className="table-wrap"><table className="cpoe-grid">
    <thead><tr><th scope="col">Order Set</th><th scope="col">Items</th><th scope="col">Saved</th><th scope="col">Action</th></tr></thead>
    <tbody>{sets.map((set) => <tr key={set.id}>
      <td><strong>{set.name}</strong></td><td>{names(set)}</td><td>{formatDateTime(set.savedAt)}</td>
      <td><span className="grid-actions">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => onApply(set)}>Apply</button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => onDelete(set)}>Delete</button>
      </span></td>
    </tr>)}</tbody>
  </table></div>
}

function OrderSetNameDialog({ onSave, onClose }) {
  const [name, setName] = useState('')
  return <Modal title="Save as order set" onClose={onClose} className="dialog-nhims">
    <form onSubmit={(event) => {
      event.preventDefault()
      if (name.trim()) onSave(name.trim())
    }}>
      <div className="dialog-body dialog-stack">
        <p>Save the items on the order tabs as a set you can apply to other patients. Start dates are not kept.</p>
        <label className="form-field">Order set name
          <input className="field-control" value={name} maxLength={60} required autoFocus onChange={(event) => setName(event.target.value)} />
        </label>
      </div>
      <div className="dialog-footer nhims-actions">
        <button className="btn btn-primary" type="submit">Save</button>
        <button className="btn btn-secondary" type="button" onClick={onClose}>Close</button>
      </div>
    </form>
  </Modal>
}

/** Clinical → Orders: the Computerized Physician Order Entry screen. */
export default function ClinicalOrders({ admission, session, onBack, onDirty }) {
  const resource = useResource(`/admissions/${admission.id}/orders`)
  const draftResource = useResource(`/admissions/${admission.id}/order-draft`)
  const [orderSets, setOrderSets] = useStoredList(`ipwards.${session.user.employee_id}.orderSets`)
  const [tab, setTab] = useState('diagnostic')
  const [lines, setLines] = useState(noLines)
  const [doctor, setDoctor] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [draftHandled, setDraftHandled] = useState('')
  const [draftInUse, setDraftInUse] = useState(false)
  const [draftSnapshot, setDraftSnapshot] = useState('')
  // Once opened, the Nursing Advice tab stays mounted (hidden) so advice being typed survives a switch to another tab.
  const [nursingOpened, setNursingOpened] = useState(false)
  const requestKeys = useRef(new Map())
  const pending = useRef(false)
  const tabList = useRef(null)

  const data = resource.data
  const catalog = data?.catalog
  const byType = useMemo(() => Object.fromEntries(ORDER_TYPES.map((type) => [type, (catalog ?? []).filter((item) => item.type === type)])), [catalog])
  const catalogById = useMemo(() => new Map((catalog ?? []).map((item) => [item.id, item])), [catalog])
  const reference = {
    frequencies: data?.frequency_options ?? [],
    routes: data?.routes ?? [],
    priorities: data?.priorities ?? [],
    stores: data?.stores ?? [],
    priority: data?.priorities?.[0] ?? '',
    store: data?.stores?.[0] ?? '',
  }
  const consultingDoctor = doctor ?? (data?.admission.consultant_id ? String(data.admission.consultant_id) : '')
  const admittedInput = data ? manilaInput(data.admission.admitted_at) : ''
  const pendingCount = ORDER_TYPES.reduce((total, type) => total + lines[type].length, 0)
  const signature = JSON.stringify(storedLines(lines, { withDates: true }))
  const unsaved = pendingCount > 0 && signature !== draftSnapshot
  const draft = draftResource.data?.draft
  const invalidLine = feedback?.tone === 'error' && feedback.type === tab ? feedback.line : null

  useEffect(() => { onDirty(unsaved ? pendingCount : 0) }, [unsaved, pendingCount, onDirty])
  useEffect(() => () => onDirty(0), [onDirty])
  useEffect(() => {
    if (!unsaved) return undefined
    const warn = (event) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  function addLines(type, items, settings = () => ({})) {
    setFeedback(null)
    setLines((current) => {
      const present = new Set(current[type].map((line) => line.item.id))
      const room = MAX_LINES - current[type].length
      const added = items.filter((item) => !present.has(item.id)).slice(0, room).map((item) => makeLine(type, item, reference, settings(item)))
      return { ...current, [type]: [...current[type], ...added] }
    })
  }

  function updateLine(type, id, field, value) {
    setLines((current) => ({ ...current, [type]: current[type].map((line) => line.item.id === id ? { ...line, [field]: value } : line) }))
  }

  /** Item Name on a pharmacy line: order another item of the same generic. A route left at the old item's usual one follows the new item. */
  function replaceItem(type, id, item) {
    if (!item) return
    setFeedback(null)
    setLines((current) => ({
      ...current,
      [type]: current[type].map((line) => (line.item.id !== id ? line : {
        ...line, item, route: !line.route || line.route === line.item.default_route ? (item.default_route ?? "") : line.route,
      })),
    }))
  }

  function removeLine(type, id) {
    setFeedback(null)
    setLines((current) => ({ ...current, [type]: current[type].filter((line) => line.item.id !== id) }))
  }

  /** Add the lines of a draft or order set, skipping items already in the order or no longer in the catalog. */
  function applyStored(stored, { freshDates }) {
    const next = { ...lines }
    let added = 0
    let missing = 0
    for (const type of ORDER_TYPES) {
      const present = new Set(next[type].map((line) => line.item.id))
      const additions = []
      for (const entry of Array.isArray(stored?.[type]) ? stored[type] : []) {
        const item = catalogById.get(Number(entry?.catalog_item_id))
        if (!item || item.type !== type) {
          missing += 1
          continue
        }
        if (present.has(item.id) || next[type].length + additions.length >= MAX_LINES) continue
        present.add(item.id)
        additions.push(makeLine(type, item, reference, savedSettings(type, freshDates ? { ...entry, start_date: '' } : entry, reference)))
      }
      added += additions.length
      next[type] = [...next[type], ...additions]
    }
    setLines(next)
    return { next, added, missing, firstType: ORDER_TYPES.find((type) => next[type].length > lines[type].length) }
  }

  function chooseTab(key) {
    setTab(key)
    if (key === 'nursing') setNursingOpened(true)
    setFeedback((current) => (current?.tone === 'error' && current.type && current.type !== key ? null : current))
  }

  function tabKeyDown(event) {
    const available = tabs.filter((entry) => !entry.unavailable).map((entry) => entry.key)
    const index = available.indexOf(tab)
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: available.length - 1 }
    if (!(event.key in moves)) return
    event.preventDefault()
    const next = available[(moves[event.key] + available.length) % available.length]
    chooseTab(next)
    tabList.current?.querySelector(`#cpoe-tab-${next}`)?.focus()
  }

  async function saveOrder() {
    if (pending.current || !pendingCount) return
    setFeedback(null)
    if (!consultingDoctor) {
      setFeedback({ tone: 'error', message: 'Select the Consulting Doctor before saving the order.' })
      return
    }
    const requests = []
    for (const type of ORDER_TYPES) {
      if (!lines[type].length) continue
      const { items, error, line } = orderItems(type, lines[type], admittedInput)
      if (error) {
        setTab(type)
        setFeedback({ tone: 'error', type, line, message: error })
        return
      }
      requests.push({ type, body: { type, consulting_doctor_id: Number(consultingDoctor), remarks: remarks.trim() || null, items } })
    }

    pending.current = true
    setBusy(true)
    const saved = []
    let failure = null
    for (const { type, body } of requests) {
      const key = JSON.stringify(body)
      if (!requestKeys.current.has(key)) requestKeys.current.set(key, newRequestKey())
      try {
        const result = await api(`/admissions/${admission.id}/orders`, { method: 'POST', body: { ...body, request_key: requestKeys.current.get(key) } })
        requestKeys.current.delete(key)
        saved.push(result.order)
        setLines((current) => ({ ...current, [type]: [] }))
      } catch (error) {
        failure = { type, message: error.message }
        break
      }
    }
    pending.current = false
    setBusy(false)
    if (saved.length) resource.reload()

    const savedText = saved.map((order) => `${orderTypeLabels[order.type]} (${countLabel(order.items.length, 'item')})`).join(', ')
    if (failure) {
      setTab(failure.type)
      setFeedback({
        tone: 'error', type: failure.type,
        message: saved.length ? `Saved ${savedText}. ${orderTypeLabels[failure.type]} was not saved: ${failure.message}` : failure.message,
      })
      return
    }
    setRemarks('')
    setFeedback({ tone: 'success', message: `Order saved: ${savedText}.` })
    if (draftInUse || draftResource.data?.draft) {
      setDraftInUse(false)
      setDraftSnapshot('')
      api(`/admissions/${admission.id}/order-draft`, { method: 'DELETE' }).then(draftResource.reload, () => {})
    }
  }

  async function saveDraft() {
    if (pending.current || !pendingCount) return
    pending.current = true
    setBusy(true)
    setFeedback(null)
    try {
      const result = await api(`/admissions/${admission.id}/order-draft`, {
        method: 'PUT',
        body: { payload: { consulting_doctor_id: consultingDoctor ? Number(consultingDoctor) : null, remarks: remarks.trim() || null,
          lines: storedLines(lines, { withDates: true }) } },
      })
      setDraftHandled(result.draft.updated_at)
      setDraftInUse(true)
      setDraftSnapshot(signature)
      draftResource.reload()
      setFeedback({ tone: 'success', message: `Draft saved ${formatDateTime(result.draft.updated_at)}. Load it the next time you open this patient's orders.` })
    } catch (error) {
      setFeedback({ tone: 'error', message: error.message })
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function loadDraft() {
    const wasEmpty = pendingCount === 0
    const { next, added, missing, firstType } = applyStored(draft.payload?.lines, { freshDates: false })
    const savedDoctor = draft.payload?.consulting_doctor_id
    if (savedDoctor && data.physicians.some(({ id }) => id === savedDoctor)) setDoctor(String(savedDoctor))
    if (draft.payload?.remarks && !remarks.trim()) setRemarks(draft.payload.remarks)
    setDraftHandled(draft.updated_at)
    setDraftInUse(true)
    if (wasEmpty) setDraftSnapshot(JSON.stringify(storedLines(next, { withDates: true })))
    if (firstType) setTab(firstType)
    setFeedback({ tone: 'success', message: `Draft loaded: ${countLabel(added, 'line')}.${missing ? ` ${countLabel(missing, 'item')} are no longer available.` : ''}` })
  }

  function saveOrderSet(name) {
    const entry = { id: newRequestKey(), name, savedAt: new Date().toISOString(), lines: storedLines(lines, { withDates: false }) }
    const exists = orderSets.some((set) => set.name === name)
    setOrderSets(exists ? orderSets.map((set) => set.name === name ? { ...entry, id: set.id } : set) : [...orderSets, entry])
    setDialog(null)
    setFeedback({ tone: 'success', message: `Order set “${name}” ${exists ? 'updated' : 'saved'}. Find it on the Orderset tab.` })
  }

  function applyOrderSet(set) {
    const { added, missing, firstType } = applyStored(set.lines, { freshDates: true })
    if (firstType) setTab(firstType)
    setFeedback({
      tone: added ? 'success' : 'error',
      message: added ? `Added ${countLabel(added, 'item')} from “${set.name}”.${missing ? ` ${countLabel(missing, 'item')} are no longer available.` : ''}`
        : `Every item of “${set.name}” is already in the order or no longer available.`,
    })
  }

  const current = data?.admission ?? admission
  let body
  if (!data) {
    body = resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading order entry…</Loading>
  } else if (data.admission.status !== IN_CARE) {
    body = <div className="empty-state">
      <p>{data.admission.status === 'discharged' ? 'This patient has been discharged. New orders cannot be placed.'
        : 'Receive this patient before ordering. Orders need the status Under IP Care.'}</p>
      <button type="button" className="btn btn-secondary" onClick={() => setDialog({ kind: 'previous' })}>Service and Drug Orders List</button>
    </div>
  } else {
    const previous = (type) => () => setDialog({ kind: 'previous', type })
    body = <>
      <div className="cpoe-card-head">
        <h2 className="section-title">Orders</h2>
      <div className="cpoe-controls">
        <label>Consulting Doctor<span className="required-mark" aria-hidden="true">*</span>
          <select className="field-control" value={consultingDoctor} disabled={busy} aria-required="true" onChange={(event) => setDoctor(event.target.value)}>
            <option value="">-- Select --</option>
            {data.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label title={NOT_AVAILABLE}>Tariff Group
          <select className="field-control" disabled><option>-- Select --</option></select>
        </label>
      </div>
      </div>
      {draft && draftHandled !== draft.updated_at && <div className="alert is-info draft-banner" role="status">
        <span>You saved a draft for this patient on {formatDateTime(draft.updated_at)}.</span>
        <span className="draft-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={loadDraft}>Load Draft</button>
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setDialog({ kind: 'delete-draft' })}>Delete Draft</button>
        </span>
      </div>}
      <div className="cpoe-tabs" role="tablist" aria-label="Order types" ref={tabList} onKeyDown={tabKeyDown}>
        {tabs.map(({ key, label, icon: Icon, unavailable }) => {
          const count = lines[key]?.length ?? 0
          return <button key={key} id={`cpoe-tab-${key}`} type="button" role="tab" className="cpoe-tab" aria-selected={tab === key}
            aria-controls={unavailable ? undefined : 'cpoe-panel'} aria-disabled={unavailable || undefined} title={unavailable ? NOT_AVAILABLE : undefined}
            tabIndex={tab === key ? 0 : -1} onClick={() => { if (!unavailable) chooseTab(key) }}>
            <Icon aria-hidden="true" /> <span>{label}</span>{count > 0 && <span className="cpoe-tab-count" aria-label={`${count} unsaved`}>{count}</span>}
          </button>
        })}
      </div>
      <div className="cpoe-panel" id="cpoe-panel" role="tabpanel" aria-labelledby={`cpoe-tab-${tab}`}>
        {tab === 'diagnostic' && <DiagnosticTab catalog={byType.diagnostic} lines={lines.diagnostic} busy={busy}
          onAdd={(items) => addLines('diagnostic', items)} onRemove={(id) => removeLine('diagnostic', id)} onPrevious={previous('diagnostic')} />}
        {tab === 'drug' && <PharmacyTab catalog={byType.drug} lines={lines.drug} reference={reference} admittedInput={admittedInput} busy={busy}
          invalidLine={invalidLine} onAdd={(items, settings) => addLines('drug', items, settings)}
          onChange={(id, field, value) => updateLine('drug', id, field, value)} onReplace={(id, item) => replaceItem('drug', id, item)}
          onRemove={(id) => removeLine('drug', id)} onPrevious={previous('drug')} />}
        {tab === 'supply' && <SuppliesTab lines={lines.supply} reference={reference} admittedInput={admittedInput} busy={busy}
          invalidLine={invalidLine} onOpenMaterial={() => setDialog({ kind: 'material' })}
          onChange={(id, field, value) => updateLine('supply', id, field, value)} onRemove={(id) => removeLine('supply', id)}
          onPrevious={previous('supply')} />}
        {tab === 'orderset' && <OrdersetTab sets={orderSets} catalogById={catalogById} busy={busy} onApply={applyOrderSet}
          onDelete={(set) => setDialog({ kind: 'delete-set', set })} />}
        {nursingOpened && <div hidden={tab !== 'nursing'}>
          <NursingAdvicePanel admission={current} physicianId={consultingDoctor} />
        </div>}
      </div>
      <div className="cpoe-footer">
      <label className="cpoe-remarks">Remarks
        <textarea className="field-control" rows={2} maxLength={500} value={remarks} disabled={busy} onChange={(event) => setRemarks(event.target.value)} />
      </label>
      <div className="cpoe-footer-side">
      {feedback && <div className={`alert ${feedback.tone === 'success' ? 'is-success' : ''}`} role={feedback.tone === 'error' ? 'alert' : 'status'}>
        {feedback.message}
      </div>}
      <div className="cpoe-actions">
        <button type="button" className="btn btn-primary" disabled={busy || !pendingCount} onClick={saveOrder}>{busy ? 'Saving…' : 'Save Order'}</button>
        <button type="button" className="btn btn-secondary" disabled={busy || !pendingCount} onClick={saveDraft}>Save As Draft</button>
        {tab !== 'supply' && <button type="button" className="btn btn-secondary" aria-disabled="true" title={NOT_AVAILABLE}>Package Inclusion Details</button>}
        <button type="button" className="btn btn-secondary" disabled={busy || !pendingCount} onClick={() => setDialog({ kind: 'orderset-name' })}>Save as order set</button>
        <span className="cpoe-pending" role="status">{pendingCount
          ? `${countLabel(pendingCount, 'line')} not saved yet` : 'Add items on an order tab, then select Save Order.'}</span>
      </div>
      </div>
      </div>
    </>
  }

  return <>
    <section className="cpoe" aria-labelledby="cpoe-title">
      {/* The top bar shows the screen name; the heading stays for screen readers. */}
      <h1 id="cpoe-title" className="visually-hidden">Computerized Physician Order Entry</h1>
      <div className="cpoe-back"><button type="button" className="btn btn-quiet" disabled={busy} onClick={onBack}>
        <ChevronLeft aria-hidden="true" /> Back To Patient List</button></div>
      <CpoeHeader admission={current} />
      <div className="cpoe-card">{body}</div>
    </section>
    {dialog?.kind === 'previous' && <OrdersListDialog admission={current} orders={data?.orders}
      types={dialog.type ? [dialog.type] : undefined} title={dialog.type ? `Previous Orders · ${orderTypeLabels[dialog.type]}` : undefined}
      onClose={() => setDialog(null)} />}
    {dialog?.kind === 'material' && <MaterialOrderDialog catalog={byType.supply} stores={reference.stores}
      addedIds={new Set(lines.supply.map((line) => line.item.id))} room={MAX_LINES - lines.supply.length}
      onAdd={(item, store) => addLines('supply', [item], () => ({ store }))} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'orderset-name' && <OrderSetNameDialog onSave={saveOrderSet} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'delete-set' && <ConfirmDialog title="Delete Order Set" message={`Delete the order set “${dialog.set.name}”?`}
      confirmLabel="Delete" busyLabel="Deleting…" cancelLabel="Cancel" onClose={() => setDialog(null)} onConfirm={async () => {
        setOrderSets(orderSets.filter((set) => set.id !== dialog.set.id))
        setFeedback({ tone: 'success', message: `Order set “${dialog.set.name}” deleted.` })
        setDialog(null)
      }} />}
    {dialog?.kind === 'delete-draft' && <ConfirmDialog title="Delete Draft" message="Delete your saved draft for this patient? This cannot be undone."
      confirmLabel="Delete Draft" busyLabel="Deleting…" cancelLabel="Cancel" onClose={() => setDialog(null)} onConfirm={async () => {
        await api(`/admissions/${admission.id}/order-draft`, { method: 'DELETE' })
        setDraftInUse(false)
        setDraftSnapshot('')
        draftResource.reload()
        setFeedback({ tone: 'success', message: 'Draft deleted.' })
        setDialog(null)
      }} />}
  </>
}
