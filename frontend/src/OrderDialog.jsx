import React, { useRef, useState } from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { api } from './api'
import './order-workflows.css'

const MAX_ITEMS = 50
const CUSTOM_FREQUENCY = '__custom__'
const defaultFrequencies = ['Once', 'Daily', 'Twice daily', 'Three times daily', 'Four times daily', 'As needed']
const workflows = {
  diagnostic: { title: 'Diagnostic Test', search: 'Search diagnostic services', placeholder: 'Name, code, department, or service center' },
  drug: { title: 'Pharmacy', search: 'Search by generic drug name', placeholder: 'Generic name or code' },
  supply: { title: 'Medical Supplies', search: 'Search medical supplies', placeholder: 'Supply name or code' },
}

function matchesSearch(item, search) {
  const searchable = [item.name, item.code, item.department, item.service_center].filter(Boolean).join(' ').toLowerCase()
  return search.toLowerCase().trim().split(/\s+/).every((word) => searchable.includes(word))
}

function CatalogSearch({ workflow, search, setSearch, busy }) {
  return <label className="workflow-search">
    <span>{workflow.search}</span>
    <span className="search-box"><Search size={17} aria-hidden="true" />
      <input type="search" placeholder={workflow.placeholder} value={search} maxLength={100} disabled={busy}
        onChange={(event) => setSearch(event.target.value)} />
    </span>
  </label>
}

function CatalogItem({ item, showUnit = false }) {
  const detail = [item.code, item.department, item.service_center, showUnit && item.unit].filter(Boolean).join(' · ')
  return <span className="workflow-item-name"><strong>{item.name}</strong>{detail && <small>{detail}</small>}</span>
}

function DiagnosticPicker({ matching, allMatchesAdded, picked, capacity, busy, onPick, onAdd, onClear }) {
  return <>
    {matching.length ? <ul className="workflow-results" aria-label="Matching diagnostic services">
      {matching.map((item) => <li key={item.id}>
        <label className="workflow-check">
          <input type="checkbox" checked={picked.includes(item.id)} disabled={busy || (picked.length >= capacity && !picked.includes(item.id))}
            onChange={() => onPick(item.id)} />
          <CatalogItem item={item} />
        </label>
      </li>)}
    </ul> : <p className="workflow-empty" role="status">{allMatchesAdded ? 'Matching services are already in the order.' : 'No services match this search.'}</p>}
    <div className="workflow-picker-actions">
      <span role="status">{picked.length} selected</span>
      {picked.length > 0 && <button type="button" className="btn btn-quiet" onClick={onClear} disabled={busy}>Clear selection</button>}
      <button type="button" className="btn btn-secondary" onClick={onAdd} disabled={busy || !picked.length}>
        <Plus size={15} aria-hidden="true" /> Add Service
      </button>
    </div>
  </>
}

function DrugPicker({ matching, allMatchesAdded, disabled, onAdd }) {
  if (!matching.length) return <p className="workflow-empty" role="status">{allMatchesAdded ? 'Matching medications are already in the order.' : 'No medications match this search.'}</p>

  return <ul className="workflow-results" aria-label="Matching medications">
    {matching.map((item) => <li className="workflow-result" key={item.id}>
      <CatalogItem item={item} showUnit />
      <button className="btn btn-secondary" type="button" disabled={disabled} aria-label={`Add ${item.name}`} onClick={() => onAdd(item)}>
        <Plus size={15} aria-hidden="true" /> Add
      </button>
    </li>)}
  </ul>
}

function SupplyPicker({ matching, allMatchesAdded, disabled, onAdd }) {
  return <label className="form-field">Medical supply
    <select className="field-control" disabled={disabled || !matching.length} value=""
      onChange={(event) => onAdd(matching.find((item) => String(item.id) === event.target.value))}>
      <option value="">{matching.length ? 'Select a supply' : allMatchesAdded ? 'Matching supplies already added' : 'No matching supplies'}</option>
      {matching.map((item) => <option value={item.id} key={item.id}>{item.name} ({item.unit})</option>)}
    </select>
  </label>
}

function OrderLine({ line, type, frequencies, busy, onChange, onRemove }) {
  const item = line.item
  return <li className="order-item workflow-line">
    <div className="workflow-line-heading">
      <CatalogItem item={item} />
      <button className="btn btn-quiet icon-button" type="button" aria-label={`Remove ${item.name}`} onClick={onRemove} disabled={busy}>
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </div>
    {type !== 'diagnostic' && <div className="form-grid workflow-line-fields">
      <label className="form-field">Quantity ({item.unit})
        <input className="field-control" type="number" inputMode="numeric" min="1" max="100000" step="1" required disabled={busy}
          value={line.quantity} onChange={(event) => onChange('quantity', event.target.value)} />
      </label>
      {type === 'drug' && <>
        <label className="form-field">Frequency
          <select className="field-control" required disabled={busy} value={line.frequency} onChange={(event) => onChange('frequency', event.target.value)}>
            <option value="">Select a frequency</option>
            {frequencies.map((frequency) => <option key={frequency}>{frequency}</option>)}
            <option value={CUSTOM_FREQUENCY}>Other</option>
          </select>
        </label>
        {line.frequency === CUSTOM_FREQUENCY && <label className="form-field full-width">Custom frequency
          <input className="field-control" required maxLength={100} disabled={busy} value={line.customFrequency}
            onChange={(event) => onChange('customFrequency', event.target.value)} />
        </label>}
        <label className="form-field full-width">Instructions (optional)
          <textarea className="field-control" rows={2} maxLength={500} disabled={busy} value={line.instructions}
            onChange={(event) => onChange('instructions', event.target.value)} />
        </label>
      </>}
    </div>}
  </li>
}

export default function OrderDialog({ admission, type, catalog, frequencyOptions, onClose, onSaved, Modal, AdmissionContext }) {
  const workflow = workflows[type]
  const frequencies = frequencyOptions?.length ? frequencyOptions : defaultFrequencies
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState([])
  const [lines, setLines] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const requestKeys = useRef(new Map())
  const addedIds = new Set(lines.map((line) => line.item.id))
  const available = catalog.filter((item) => !addedIds.has(item.id))
  const catalogMatches = catalog.filter((item) => matchesSearch(item, search))
  const matching = catalogMatches.filter((item) => !addedIds.has(item.id))
  const allMatchesAdded = catalogMatches.length > 0 && matching.length === 0
  const capacity = MAX_ITEMS - lines.length

  function add(items) {
    setLines((current) => [...current, ...items.map((item) => ({ item, quantity: '1', frequency: '', customFrequency: '', instructions: '' }))])
    setError('')
  }

  function addDiagnosticServices() {
    const ids = new Set(picked)
    add(available.filter((item) => ids.has(item.id)))
    setPicked([])
  }

  function togglePick(id) {
    setPicked((current) => current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id])
  }

  function updateLine(id, field, value) {
    setLines((current) => current.map((line) => line.item.id === id ? { ...line, [field]: value } : line))
  }

  async function save(event) {
    event.preventDefault()
    if (pending.current || !lines.length || picked.length) return

    const items = lines.map((line) => {
      const item = { catalog_item_id: line.item.id }
      if (type !== 'diagnostic') item.quantity = Number(line.quantity)
      if (type === 'drug') {
        item.frequency = line.frequency === CUSTOM_FREQUENCY ? line.customFrequency.trim() : line.frequency
        if (line.instructions.trim()) item.instructions = line.instructions.trim()
      }
      return item
    })
    if (type === 'drug' && items.some((item) => !item.frequency)) {
      setError('Enter a frequency for each medication.')
      return
    }

    const signature = JSON.stringify([...items].sort((first, second) => first.catalog_item_id - second.catalog_item_id))
    if (!requestKeys.current.has(signature)) requestKeys.current.set(signature, crypto.randomUUID())
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const result = await api(`/admissions/${admission.id}/orders`, {
        method: 'POST', body: { type, request_key: requestKeys.current.get(signature), items },
      })
      onSaved(result.order)
    } catch (failure) {
      setError(failure.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return <Modal title={`New ${workflow.title} Order`} onClose={onClose} busy={busy}>
    <form className="order-workflow" onSubmit={save}>
      <div className="dialog-body">
        <AdmissionContext admission={admission} />
        {capacity === 0 ? <p className="workflow-empty" role="status">This order has reached the 50-item limit.</p>
          : !available.length ? <p className="workflow-empty" role="status">{catalog.length ? 'All available items have been added.' : 'No catalog items are available for this order type.'}</p>
            : <div className="workflow-picker">
              <CatalogSearch workflow={workflow} search={search} setSearch={setSearch} busy={busy} />
              {type === 'diagnostic' && <DiagnosticPicker matching={matching} allMatchesAdded={allMatchesAdded} picked={picked} capacity={capacity}
                busy={busy} onPick={togglePick} onAdd={addDiagnosticServices} onClear={() => setPicked([])} />}
              {type === 'drug' && <DrugPicker matching={matching} allMatchesAdded={allMatchesAdded} disabled={busy} onAdd={(item) => add([item])} />}
              {type === 'supply' && <SupplyPicker matching={matching} allMatchesAdded={allMatchesAdded} disabled={busy} onAdd={(item) => add([item])} />}
            </div>}
        {lines.length > 0 && <section className="workflow-draft" aria-labelledby="order-draft-title">
          <h3 id="order-draft-title">Order items <span>{lines.length}</span></h3>
          <ul className="order-items">{lines.map((line) => <OrderLine key={line.item.id} line={line} type={type} frequencies={frequencies}
            busy={busy} onChange={(field, value) => updateLine(line.item.id, field, value)}
            onRemove={() => setLines((current) => current.filter((entry) => entry.item.id !== line.item.id))} />)}</ul>
        </section>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" type="submit" disabled={busy || !lines.length || picked.length > 0}>{busy ? 'Saving…' : 'Save Order'}</button>
      </div>
    </form>
  </Modal>
}
