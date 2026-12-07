import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { api } from './api'

export const READY = 'ready_for_admission'
export const IN_CARE = 'under_ip_care'
export const DISCHARGED = 'discharged'
/** Admission list filter for patients under IP care who are marked for discharge. */
export const MARKED_FOR_DISCHARGE = 'marked_for_discharge'
/** The most rows the API returns for admission requests and discharged patients. */
export const LIST_LIMIT = 200
export const statusLabels = { [READY]: 'Ready for Admission', [IN_CARE]: 'Under IP Care', [DISCHARGED]: 'Discharged' }
const statusTones = { [READY]: 'is-ready', [IN_CARE]: 'is-care' }
/** Tooltip for NHIMS menu items, tabs, and buttons that IP/Wards shows but does not provide. */
export const NOT_AVAILABLE = 'Not available in IP/Wards'

const shortDate = new Intl.DateTimeFormat('en-PH', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila',
})
const dateTime = new Intl.DateTimeFormat('en-PH', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila',
})
const inputClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function formatDate(value, formatter = shortDate) {
  return value && Number.isFinite(new Date(value).getTime()) ? formatter.format(new Date(value)) : '—'
}

export function formatDateTime(value) {
  return formatDate(value, dateTime)
}

/** A datetime-local value in Philippine time, for the given moment or now. */
export function manilaInput(value = new Date()) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const parts = Object.fromEntries(inputClock.formatToParts(date).map(({ type, value: part }) => [type, part]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

const amountFormat = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** An amount as NHIMS shows it, for example 1,250.00. */
export function formatAmount(value) {
  return value === null || value === undefined || value === '' ? '—' : amountFormat.format(Number(value))
}

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

/** Age as NHIMS shows it, such as 29 Years 8 Months, from a YYYY-MM-DD birth date and today's date in the Philippines. */
export function ageText(birthDate) {
  const birth = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate ?? '')
  const today = /^(\d{4})-(\d{2})-(\d{2})/.exec(manilaInput())
  if (!birth || !today) return '—'
  const [birthYear, birthMonth, birthDay] = birth.slice(1).map(Number)
  const [year, month, day] = today.slice(1).map(Number)
  const months = (year - birthYear) * 12 + (month - birthMonth) - (day < birthDay ? 1 : 0)
  if (months < 0) return '—'
  if (months === 0) {
    return plural(Math.round((Date.UTC(year, month - 1, day) - Date.UTC(birthYear, birthMonth - 1, birthDay)) / 86_400_000), 'Day')
  }
  return `${plural(Math.floor(months / 12), 'Year')} ${plural(months % 12, 'Month')}`
}

export function initials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—'
}

/** Visit No as NHIMS shows it: IP-001 for the patient's first inpatient visit. */
export function visitLabel(number) {
  return number ? `IP-${String(number).padStart(3, '0')}` : '—'
}

export function wardBed(admission) {
  return [admission.ward_name, admission.bed].filter(Boolean).join(' / ') || '—'
}

/** Whole days from a past moment until now. */
export function daysSince(value) {
  const start = new Date(value).getTime()
  return Number.isFinite(start) ? Math.max(0, Math.floor((Date.now() - start) / 86_400_000)) : 0
}

/** A key that makes a repeated save safe to retry. It also works where crypto.randomUUID is unavailable (plain HTTP). */
export function newRequestKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function readStoredList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

/** A list kept in this browser for one staff member, such as saved searches or order sets. */
export function useStoredList(key) {
  const [state, setState] = useState(() => ({ key, items: readStoredList(key) }))
  const items = state.key === key ? state.items : readStoredList(key)
  const save = useCallback((next) => {
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Storage is full or blocked: keep the list for this visit only.
    }
    setState({ key, items: next })
  }, [key])
  return [items, save]
}

const printStyles = `
  @page { margin: 14mm; }
  body { margin: 0; color: #1f2933; font: 12px/1.45 "Segoe UI", system-ui, sans-serif; }
  header { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; margin-bottom: 14px; padding-bottom: 8px; border-bottom: 2px solid #2c4d75; }
  h1 { margin: 0; color: #2c4d75; font-size: 20px; }
  header p { margin: 0; color: #565f6c; }
  h2 { margin: 16px 0 6px; color: #2c4d75; font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; }
  dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px 24px; margin: 0; }
  dt { color: #565f6c; font-size: 11px; }
  dd { margin: 0; font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 5px 6px; border: 1px solid #c9d1db; text-align: left; vertical-align: top; }
  th { background: #eef2f7; }
  footer { margin-top: 18px; color: #565f6c; font-size: 11px; }
  .band { width: 96mm; padding: 4mm 5mm; border: 1px solid #1f2933; border-radius: 3mm; }
  .band header { margin-bottom: 6px; }
  .band h1 { font-size: 15px; }
  .band dl { grid-template-columns: auto minmax(0, 1fr); gap: 2px 8px; }
  .pass { width: 120mm; padding: 6mm; border: 2px solid #2c4d75; border-radius: 4mm; }
`

/**
 * Print a sheet from a new window. Each section has a heading and either fields ([label, value] pairs)
 * or a table ({ columns, rows }). Returns false when the browser blocked the window.
 */
export function printSheet({ title, subtitle = 'Wards', sections, footer, variant = '' }) {
  const view = window.open('', '_blank', 'width=960,height=720')
  if (!view) return false
  const doc = view.document
  const element = (tag, text, className) => {
    const node = doc.createElement(tag)
    if (text !== undefined && text !== null) node.textContent = String(text)
    if (className) node.className = className
    return node
  }

  doc.title = title
  doc.head.append(element('style', printStyles))
  const main = element('main', null, variant)
  const header = element('header')
  header.append(element('h1', title), element('p', subtitle))
  main.append(header)
  for (const section of sections) {
    if (section.heading) main.append(element('h2', section.heading))
    if (section.fields) {
      const list = element('dl')
      for (const [label, value] of section.fields) {
        const item = element('div')
        item.append(element('dt', label), element('dd', value === undefined || value === null || value === '' ? '—' : value))
        list.append(item)
      }
      main.append(list)
    }
    if (section.table) {
      const table = element('table')
      const headRow = element('tr')
      section.table.columns.forEach((column) => headRow.append(element('th', column)))
      const head = element('thead')
      head.append(headRow)
      const body = element('tbody')
      for (const cells of section.table.rows) {
        const row = element('tr')
        cells.forEach((cell) => row.append(element('td', cell === undefined || cell === null || cell === '' ? '—' : cell)))
        body.append(row)
      }
      table.append(head, body)
      main.append(table)
    }
  }
  if (footer) main.append(element('footer', footer))
  doc.body.append(main)
  view.addEventListener('afterprint', () => view.close())
  view.focus()
  view.print()
  return true
}

/** Download rows as a CSV file that opens in Excel. Cells that a spreadsheet would run as formulas are kept as text. */
export function downloadCsv(filename, columns, rows) {
  const cell = (value) => {
    let text = value === undefined || value === null ? '' : String(value)
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  const csv = [columns, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function admissionsPath(ward, status, search) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (search) params.set('search', search)
  const query = params.toString()
  return `/wards/${ward}/admissions${query ? `?${query}` : ''}`
}

export function Status({ status }) {
  return <span className={`status-pill ${statusTones[status] ?? ''}`}>{statusLabels[status] ?? status}</span>
}

export function Pill({ tone, children }) {
  return <span className={`status-pill ${tone ?? ''}`}>{children}</span>
}

export function PatientCell({ name, number }) {
  return <div className="patient-cell"><span className="patient-avatar" aria-hidden="true">{initials(name)}</span>
    <span><strong className="patient-name">{name}</strong><span className="patient-meta">{number}</span></span>
  </div>
}

export function Modal({ title, titleIcon: TitleIcon, onClose, busy, className = '', children }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => { ref.current.showModal() }, [])
  return <dialog ref={ref} className={`dialog ${className}`} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <div className="dialog-header"><h2 id={titleId}>{TitleIcon && <TitleIcon aria-hidden="true" />}{title}</h2>
      <button className="btn btn-quiet icon-button" type="button" disabled={busy} onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
    </div>
    {children}
  </dialog>
}

export function AdmissionContext({ admission }) {
  return <div className="context-card">
    <span className="patient-avatar" aria-hidden="true">{initials(admission.patient_name)}</span>
    <div><strong className="patient-name">{admission.patient_name}</strong>
      <span className="patient-meta">Admission {admission.admission_number} · {admission.ward_name}{admission.bed ? ` · Bed ${admission.bed}` : ''}</span>
      {admission.received_at && <span className="patient-meta">Received {formatDateTime(admission.received_date || admission.received_at)}{admission.received_by ? ` by ${admission.received_by}` : ''}</span>}
      {admission.discharge_date && <span className="patient-meta">Discharged {formatDateTime(admission.discharge_date)}</span>}
    </div>
    <Status status={admission.status} />
  </div>
}

/** Details as a definition list; each field is [label, value], and wide fields take a full row. */
export function RecordDetails({ fields, wide = [] }) {
  return <dl className="record-details">
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
    {wide.filter(([, value]) => value).map(([label, value]) => <div className="record-wide" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}

/** Row count under a table; a limited list notes when the API may have left older rows out. */
export function TableFooter({ count, noun, plural, limited = false }) {
  return <div className="table-footer" role="status">
    <span>{count} {count === 1 ? noun : plural}</span>
    {limited && count >= LIST_LIMIT && <span>Showing the {LIST_LIMIT} most recent. Search to find older records.</span>}
  </div>
}

export function Pagination({ page, pageSize = 10, total, noun, plural, limited = false, onPage }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(Math.max(1, page), totalPages)
  const start = total === 0 ? 0 : (current - 1) * pageSize + 1
  const end = Math.min(total, current * pageSize)

  const pages = []
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || Math.abs(p - current) <= 1) {
      pages.push(p)
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…')
    }
  }

  return <div className="table-footer pagination-footer" role="status">
    <span className="pagination-summary">
      {total === 0
        ? `0 ${plural}`
        : total > pageSize
          ? `Showing ${start}–${end} of ${total} ${total === 1 ? noun : plural}`
          : `${total} ${total === 1 ? noun : plural}`}
      {limited && total >= LIST_LIMIT ? ` · Showing the ${LIST_LIMIT} most recent. Search to find older records.` : ''}
    </span>
    {totalPages > 1 && <nav className="pagination-controls" aria-label="Pagination">
      <button type="button" className="pagination-btn" disabled={current <= 1}
        onClick={() => onPage(current - 1)}>Prev</button>
      {pages.map((item, index) => item === '…'
        ? <span key={`ellipsis-${index}`} className="pagination-ellipsis" aria-hidden="true">…</span>
        : <button key={item} type="button" className="pagination-btn is-page"
          aria-current={item === current ? 'page' : undefined}
          onClick={() => onPage(item)}>{item}</button>)}
      <button type="button" className="pagination-btn" disabled={current >= totalPages}
        onClick={() => onPage(current + 1)}>Next</button>
    </nav>}
  </div>
}

export function Loading({ children }) {
  return <p className="empty-state" role="status">{children}</p>
}

export function LoadError({ message, onRetry }) {
  return <div className="empty-state"><p role="alert">{message}</p>
    <button className="btn btn-secondary" type="button" onClick={onRetry}>Retry</button>
  </div>
}

export function SearchBar({ label, placeholder, value, onSearch }) {
  const [draft, setDraft] = useState(value)

  return <form className="module-search" role="search" aria-label={label} onSubmit={(event) => {
    event.preventDefault()
    onSearch(draft.trim())
  }}>
    <span className="search-box"><Search size={17} aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={placeholder} value={draft} maxLength={100} onChange={(event) => {
        setDraft(event.target.value)
        if (!event.target.value && value) onSearch('')
      }} />
    </span>
    <button className="btn btn-secondary" type="submit">Search</button>
  </form>
}

export function FilterTabs({ label, options, value, onChange }) {
  return <div className="filter-tabs" role="group" aria-label={label}>
    {options.map(([key, text]) => <button key={key || 'all'} type="button" className="btn filter-tab"
      aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}
  </div>
}

/** Load a GET path; a new path starts empty, while reload keeps the current data until the response arrives. */
export function useResource(path) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState({ path: null, data: null, error: '' })

  useEffect(() => {
    if (!path) return undefined
    const controller = new AbortController()
    api(path, { signal: controller.signal })
      .then((data) => setState({ path, data, error: '' }))
      .catch((failure) => {
        if (failure.name !== 'AbortError') setState({ path, data: null, error: failure.message })
      })
    return () => controller.abort()
  }, [path, version])

  const current = state.path === path
  return {
    data: current ? state.data : null,
    error: current ? state.error : '',
    reload: useCallback(() => setVersion((value) => value + 1), []),
  }
}

/** Run one save at a time and keep its error for the form. The task's result is returned, or null when it failed. */
export function useAction() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = useCallback(async (task) => {
    if (pending.current) return null
    pending.current = true
    setBusy(true)
    setError('')
    try {
      return await task()
    } catch (failure) {
      setError(failure.message)
      return null
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [])

  return { busy, error, setError, run }
}

/** Ask before a change that cannot be undone, with an optional reason. onConfirm receives the reason or null. */
export function ConfirmDialog({ title, context, message, reasonLabel, confirmLabel, busyLabel, cancelLabel = 'No', onConfirm, onClose }) {
  const { busy, error, run } = useAction()

  async function submit(event) {
    event.preventDefault()
    const reason = reasonLabel ? new FormData(event.currentTarget).get('reason').trim() : ''
    await run(() => onConfirm(reason || null))
  }

  return <Modal title={title} onClose={onClose} busy={busy}>
    <form onSubmit={submit}>
      <div className="dialog-body dialog-stack">
        {context}
        <p>{message}</p>
        {reasonLabel && <label className="form-field">{reasonLabel}
          <textarea className="field-control" name="reason" maxLength={500} disabled={busy} />
        </label>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>{cancelLabel}</button>
        <button className="btn btn-danger" type="submit" disabled={busy}>{busy ? busyLabel : confirmLabel}</button>
      </div>
    </form>
  </Modal>
}
