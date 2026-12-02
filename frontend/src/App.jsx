import React, { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowLeft, ArrowRight, BedDouble, Building2, ChevronDown, ChevronRight,
  ClipboardList, ClipboardPenLine, DoorOpen, FlaskConical, HeartPulse, Layers3, LogOut, Package,
  Pill, Search, ShieldCheck, UserCheck, UsersRound, X,
} from 'lucide-react'
import { api } from './api'
import Discharge from './Discharge.jsx'
import OrderDialog from './OrderDialog.jsx'

const READY = 'ready_for_admission'
const IN_CARE = 'under_ip_care'
const statuses = { [READY]: 'Ready for Admission', [IN_CARE]: 'Under IP Care' }
const workbenchViews = {
  patients: { title: 'Admitted Patients', label: 'Patient List', icon: UsersRound },
  clinical: { title: 'Clinical Orders', label: 'Clinical Orders', icon: ClipboardList, description: 'Select a patient under IP care to open their orders.' },
  discharges: { title: 'Discharge', label: 'Discharge', icon: ClipboardPenLine, description: 'Select a patient under IP care to record or review discharge.' },
}
const orderTypes = {
  diagnostic: { label: 'Diagnostic Test', item: 'Diagnostic service', icon: FlaskConical },
  drug: { label: 'Pharmacy', item: 'Medication', icon: Pill },
  supply: { label: 'Medical Supplies', item: 'Medical supply', icon: Package },
}
const shortDate = new Intl.DateTimeFormat('en-PH', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila',
})
const dateTime = new Intl.DateTimeFormat('en-PH', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila',
})

function formatDate(value, formatter = shortDate) {
  return value && Number.isFinite(new Date(value).getTime()) ? formatter.format(new Date(value)) : '—'
}

function initials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '—'
}

function Status({ status }) {
  return <span className={`status-pill ${status === READY ? 'is-ready' : 'is-care'}`}>
    {statuses[status] ?? status}
  </span>
}

function Brand() {
  return <div className="brand">
    <span className="brand-mark"><HeartPulse size={23} aria-hidden="true" /></span>
    <span><strong className="brand-name">IP/Wards</strong><span className="brand-sub">Inpatient Care</span></span>
  </div>
}

function Login({ onLogin, serviceError, onRetry }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      onLogin(await api('/login', { method: 'POST', body: {
        employee_id: form.get('employee_id').trim(), password: form.get('password'),
      } }))
    } catch (failure) {
      setError(failure.status === 419 ? 'Your session expired. Refresh the page and sign in again.' : failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-shell">
    <div className="login-aside">
      <Brand />
      <div className="login-intro">
        <Activity size={38} aria-hidden="true" />
        <p>Nursing Workbench</p>
        <span>Receive patients and manage clinical orders for your assigned ward.</span>
      </div>
    </div>
    <div className="login-main">
      <div className="login-card">
        <h1>Sign in</h1>
        <p className="page-description">Enter your employee credentials to open the workbench.</p>
        <form onSubmit={submit}>
          <label className="form-field">Employee ID
            <input className="field-control" name="employee_id" autoComplete="username" maxLength={36} required />
          </label>
          <label className="form-field">Password
            <input className="field-control" name="password" type="password" autoComplete="current-password" maxLength={128} required />
          </label>
          {(serviceError || error) && <div className="alert" role="alert">{serviceError || error}</div>}
          {serviceError
            ? <button type="button" className="btn btn-primary" onClick={onRetry}>Retry connection</button>
            : <button className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button>}
        </form>
        <div className="login-footer"><ShieldCheck size={17} aria-hidden="true" /> Staff access only</div>
      </div>
    </div>
  </main>
}

function Shell({ session, ward, section, onWard, onPage, onLogout, children }) {
  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <p className="workspace-label">Nursing Workbench</p>
      <nav className="nav-list" aria-label="Nursing Workbench">
        {Object.entries(workbenchViews).map(([key, { label, icon: Icon }]) =>
          <button type="button" key={key} className={`nav-link ${section === key ? 'is-active' : ''}`}
            aria-current={section === key ? 'page' : undefined} onClick={() => onPage(key)}>
            <Icon size={18} aria-hidden="true" /> {label}
          </button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="staff-card">
          <span className="staff-avatar">{initials(session.user.name)}</span>
          <span><strong>{session.user.name}</strong><small>{session.user.employee_id}</small></span>
        </div>
        <button type="button" className="nav-link sign-out" onClick={onLogout}>
          <LogOut size={17} aria-hidden="true" /> Sign out
        </button>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="breadcrumbs"><Layers3 size={17} aria-hidden="true" /><span>Inpatient</span>
          <ChevronRight size={14} aria-hidden="true" /><strong>{workbenchViews[section].label}</strong>
        </div>
        {session.wards.length > 0 && <label className="ward-select">
          <Building2 size={17} aria-hidden="true" />
          <select aria-label="Active ward" value={ward?.id ?? ''} onChange={(event) => onWard(event.target.value)}>
            {session.wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>}
      </header>
      <main className="page-content">{children}</main>
    </div>
  </div>
}

function WardStats({ admissions, loading }) {
  const ready = admissions.filter((admission) => admission.status === READY).length
  const inCare = admissions.filter((admission) => admission.status === IN_CARE).length
  const cards = [
    { label: 'Total admissions', value: admissions.length, icon: BedDouble, tone: 'all' },
    { label: 'Ready for Admission', value: ready, icon: DoorOpen, tone: 'ready' },
    { label: 'Under IP Care', value: inCare, icon: HeartPulse, tone: 'care' },
  ]
  return <div className="stats-grid">{cards.map(({ label, value, icon: Icon, tone }) =>
    <div className="stat-card" key={label}>
      <span className={`stat-icon is-${tone}`}><Icon size={21} aria-hidden="true" /></span>
      <div><span className="stat-label">{label}</span><strong className="stat-value">{loading ? '—' : value}</strong></div>
    </div>)}</div>
}

function PatientList({ ward, section, admissions, visible, loading, error, onRetry,
  search, setSearch, status, setStatus, onReceive, onOpenOrders, onOpenDischarge }) {
  const isPatientList = section === 'patients'
  const view = workbenchViews[section]
  const anyFilter = Boolean(search.trim() || (isPatientList && status))

  return <>
    <div className="page-heading">
      <h1 className="page-title">{view.title}</h1>
      <p className="page-description">{view.description ?? `Review and receive admissions assigned to ${ward.name}.`}</p>
    </div>
    {isPatientList && <WardStats admissions={admissions} loading={loading || Boolean(error)} />}
    <section className="panel" aria-labelledby="patient-list-title">
      <div className="panel-header">
        <div><h2 id="patient-list-title" className="panel-title">Patient List</h2><p className="panel-description">{ward.name}</p></div>
        <div className="toolbar">
          <label className="search-box"><Search size={17} aria-hidden="true" />
            <input aria-label="Search by patient name, patient ID, admission ID, or bed" placeholder="Search patients or IDs…"
              value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} />
          </label>
          {isPatientList && <label className="status-filter">
            <select aria-label="Patient status" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>}
        </div>
      </div>
      {error ? <div className="empty-state"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={onRetry}>Retry</button></div>
        : loading ? <p className="empty-state" role="status">Loading admissions…</p>
          : !visible.length ? <div className="empty-state"><UsersRound size={28} aria-hidden="true" />
            <p>{anyFilter ? 'No matching admissions.' : isPatientList ? 'No admissions in this ward.' : 'No patients are under IP care in this ward.'}</p>
            {anyFilter && <button className="btn btn-quiet" onClick={() => { setSearch(''); setStatus('') }}>Clear filters</button>}
          </div> : <div className="table-wrap"><table className="patient-table">
            <thead><tr><th scope="col">Patient</th><th scope="col">Admission ID</th><th scope="col">Bed</th>
              <th scope="col">Admitted</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>{visible.map((admission) => <tr key={admission.id}>
              <td><div className="patient-cell"><span className="patient-avatar" aria-hidden="true">{initials(admission.patient_name)}</span>
                <span><strong className="patient-name">{admission.patient_name}</strong><span className="patient-meta">{admission.patient_number}</span></span>
              </div></td>
              <td>{admission.admission_number}</td><td>{admission.bed || '—'}</td><td>{formatDate(admission.admitted_at)}</td>
              <td><Status status={admission.status} />
                {admission.discharge_status && <span className="patient-meta discharge-status-label">
                  {admission.discharge_status === 'marked' ? 'Marked for Discharge' : 'Discharge advised'}
                </span>}
              </td>
              <td>{admission.status === READY
                ? <button className="btn btn-secondary" aria-label={`Receive patient ${admission.patient_name}`} onClick={() => onReceive(admission)}><UserCheck size={15} /> Receive Patient</button>
                : admission.status === IN_CARE && <div className="patient-actions">
                  {section !== 'discharges' && <button className="btn btn-quiet" aria-label={`Open orders for ${admission.patient_name}`} onClick={() => onOpenOrders(admission)}><ClipboardList size={15} /> Orders</button>}
                  {section !== 'clinical' && <button className="btn btn-quiet" aria-label={`Open discharge for ${admission.patient_name}`} onClick={() => onOpenDischarge(admission)}><ClipboardPenLine size={15} /> Discharge</button>}
                </div>}
              </td>
            </tr>)}</tbody>
          </table></div>}
      {!loading && !error && <div className="table-footer" role="status">{visible.length} {visible.length === 1 ? 'admission' : 'admissions'}</div>}
    </section>
  </>
}

function Modal({ title, onClose, busy, children }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={(event) => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <div className="dialog-header"><h2 id="dialog-title">{title}</h2>
      <button className="btn btn-quiet icon-button" type="button" disabled={busy} onClick={onClose} aria-label="Close dialog"><X size={20} /></button>
    </div>
    {children}
  </dialog>
}

function AdmissionContext({ admission }) {
  return <div className="context-card">
    <span className="patient-avatar" aria-hidden="true">{initials(admission.patient_name)}</span>
    <div><strong className="patient-name">{admission.patient_name}</strong>
      <span className="patient-meta">Admission {admission.admission_number} · {admission.ward_name}{admission.bed ? ` · Bed ${admission.bed}` : ''}</span>
      {admission.received_at && <span className="patient-meta">Received {formatDate(admission.received_at, dateTime)}{admission.received_by ? ` by ${admission.received_by}` : ''}</span>}
    </div>
    <Status status={admission.status} />
  </div>
}

function ReceiveDialog({ admission, onClose, onReceive, onConflict }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    setBusy(true)
    setError('')
    try {
      const result = await api(`/admissions/${admission.id}/receive`, { method: 'POST' })
      onReceive(result.admission)
    } catch (failure) {
      if (failure.status === 409) {
        onConflict(failure.message)
      } else {
        setError(failure.message)
      }
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Receive Patient" onClose={onClose} busy={busy}>
    <div className="dialog-body">
      <AdmissionContext admission={admission} />
      <p>Confirm receipt to move this admission to <strong>Under IP Care</strong>. The workbench records the receiving employee and time.</p>
      {error && <div className="alert" role="alert">{error}</div>}
    </div>
    <div className="dialog-footer">
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose} autoFocus>Cancel</button>
      <button className="btn btn-primary" type="button" disabled={busy} onClick={save}><UserCheck size={17} /> {busy ? 'Saving…' : 'Save receipt'}</button>
    </div>
  </Modal>
}

function Orders({ admission, onBack, onDischarge, onNotice }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [orderType, setOrderType] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api(`/admissions/${admission.id}/orders`, { signal: controller.signal }).then(setData).catch((failure) => {
      if (failure.name !== 'AbortError') setError(failure.message)
    })
    return () => controller.abort()
  }, [admission.id, reload])

  function save(order) {
    setOrderType('')
    setData((current) => ({ ...current, orders: [order, ...current.orders.filter((existing) => existing.id !== order.id)] }))
    onNotice('Order saved.')
  }

  return <>
    <button className="btn btn-quiet back-link" onClick={onBack}><ArrowLeft size={17} /> Back to Patient List</button>
    <div className="page-heading page-heading-actions">
      <div><h1 className="page-title">Clinical Orders</h1><p className="page-description">Computerized Physician Order Entry</p></div>
      <button className="btn btn-secondary" type="button" onClick={onDischarge}><ClipboardPenLine size={17} /> Discharge</button>
    </div>
    <AdmissionContext admission={data?.admission || admission} />
    {error ? <div className="empty-state"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={() => setReload((value) => value + 1)}>Retry</button></div>
      : !data ? <p className="empty-state" role="status">Loading clinical orders…</p>
        : <>
          <div className="orders-grid" aria-label="Order types">{Object.entries(orderTypes).map(([key, { label, icon: Icon }]) =>
            <button type="button" className={`order-card is-${key}`} key={key} onClick={() => setOrderType(key)}>
              <span className="order-icon"><Icon size={22} aria-hidden="true" /></span><strong>{label}</strong>
              <span className="order-card-action">New order <ArrowRight size={16} aria-hidden="true" /></span>
            </button>)}</div>
          <section className="panel" aria-labelledby="saved-orders-title">
            <div className="panel-header"><h2 className="panel-title" id="saved-orders-title">Saved Orders</h2></div>
            {!data.orders.length ? <p className="empty-state">No orders saved for this admission.</p> :
              <div className="table-wrap"><table className="patient-table orders-table"><thead><tr>
                <th scope="col">Order type</th><th scope="col">Items</th><th scope="col">Saved</th>
              </tr></thead><tbody>{data.orders.map((order) => <tr key={order.id}>
                <td>{orderTypes[order.type]?.label ?? order.type}</td>
                <td><ul>{order.items.map((item) => <li key={item.id ?? item.catalog_item_id}>
                  {item.name || item.catalog_item?.name || `Item ${item.catalog_item_id}`}
                  {item.quantity && ` · ${item.quantity}${item.unit ? ` ${item.unit}` : ''}`}
                  {item.frequency && ` · ${item.frequency}`}
                  {item.instructions && <span className="patient-meta">{item.instructions}</span>}
                </li>)}</ul></td>
                <td>{formatDate(order.created_at, dateTime)}</td>
              </tr>)}</tbody></table></div>}
          </section>
        </>}
    {orderType && <OrderDialog admission={data.admission} type={orderType}
      catalog={data.catalog.filter((item) => item.type === orderType)} frequencyOptions={data.frequency_options}
      Modal={Modal} AdmissionContext={AdmissionContext}
      onClose={() => setOrderType('')} onSaved={save} />}
  </>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [starting, setStarting] = useState(true)
  const [serviceError, setServiceError] = useState('')
  const [wardId, setWardId] = useState('')
  const [page, setPage] = useState('patients')
  const [selection, setSelection] = useState(null)
  const [receiving, setReceiving] = useState(null)
  const [notice, setNotice] = useState('')
  const [admissions, setAdmissions] = useState([])
  const [filtered, setFiltered] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [filterLoading, setFilterLoading] = useState(false)
  const [listError, setListError] = useState('')
  const [filterError, setFilterError] = useState('')
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const ward = session?.wards.find((entry) => String(entry.id) === wardId)
  const section = page === 'orders' ? 'clinical' : page === 'discharge' ? 'discharges' : page
  const viewingAdmission = page !== section
  const filterStatus = section === 'patients' ? status : IN_CARE
  const term = search.trim()

  function begin(data) {
    if (!data?.user) return
    setSession(data)
    setWardId(data.wards.length ? String(data.wards[0].id) : '')
    setPage('patients')
    setSelection(null)
    setReceiving(null)
    setSearch('')
    setStatus('')
    setNotice('')
    setAdmissions([])
    setFiltered([])
    setListLoading(true)
    setListError('')
  }

  async function start() {
    setStarting(true)
    setServiceError('')
    try {
      begin(await api('/session'))
    } catch (failure) {
      if (failure.status !== 401) setServiceError(failure.message)
    } finally {
      setStarting(false)
    }
  }

  useEffect(() => {
    start()
    function endSession() {
      setSession(null)
      setReceiving(null)
      setNotice('')
    }
    window.addEventListener('ipwards-session-ended', endSession)
    return () => window.removeEventListener('ipwards-session-ended', endSession)
  }, [])

  useEffect(() => {
    if (!wardId || !session) return
    const controller = new AbortController()
    setListLoading(true)
    setListError('')
    api(`/wards/${wardId}/admissions`, { signal: controller.signal }).then(({ admissions: entries }) => {
      setAdmissions(entries)
      setListLoading(false)
    }).catch((failure) => {
      if (failure.name === 'AbortError') return
      setListError(failure.message)
      setListLoading(false)
    })
    return () => controller.abort()
  }, [wardId, session, reload])

  useEffect(() => {
    if (!wardId || !session || (!term && !filterStatus) || viewingAdmission) {
      setFilterLoading(false)
      setFilterError('')
      return
    }
    const controller = new AbortController()
    setFilterLoading(true)
    setFilterError('')
    const params = new URLSearchParams()
    if (term) params.set('search', term)
    if (filterStatus) params.set('status', filterStatus)
    const timer = window.setTimeout(() => {
      api(`/wards/${wardId}/admissions?${params}`, { signal: controller.signal }).then(({ admissions: entries }) => {
        setFiltered(entries)
        setFilterLoading(false)
      }).catch((failure) => {
        if (failure.name === 'AbortError') return
        setFilterError(failure.message)
        setFilterLoading(false)
      })
    }, term ? 180 : 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [wardId, session, term, filterStatus, viewingAdmission, reload])

  async function logout() {
    try {
      await api('/logout', { method: 'POST' })
      setSession(null)
      setReceiving(null)
      setNotice('')
    } catch (failure) {
      if (failure.status !== 401) setNotice(failure.message)
    }
  }

  function changePage(next) {
    if (viewingAdmission) setReload((value) => value + 1)
    setPage(next)
    setSelection(null)
    setSearch('')
    setStatus('')
    setNotice('')
  }

  function changeWard(next) {
    changePage(section)
    setWardId(next)
    setAdmissions([])
    setFiltered([])
    setListLoading(true)
    setListError('')
  }

  function openAdmission(admission, next) {
    setNotice('')
    setSelection(admission)
    setPage(next)
  }

  function updateAdmission(updated) {
    for (const apply of [setAdmissions, setFiltered]) {
      apply((entries) => entries.map((item) => item.id === updated.id ? updated : item))
    }
    setSelection((current) => current?.id === updated.id ? updated : current)
  }

  function completeReceipt(updated) {
    updateAdmission(updated)
    setNotice(`${updated.patient_name} is now Under IP Care.`)
    setReceiving(null)
    setReload((value) => value + 1)
  }

  function receiptConflict(message) {
    setNotice(message)
    setReceiving(null)
    setReload((value) => value + 1)
  }

  if (starting) return <main className="empty-state" role="status">Opening IP/Wards…</main>
  if (!session) return <Login onLogin={begin} serviceError={serviceError} onRetry={start} />

  return <Shell session={session} ward={ward} section={section} onPage={changePage} onWard={changeWard} onLogout={logout}>
    {notice && <div className="alert notice" role="status"><span>{notice}</span>
      <button className="btn btn-quiet icon-button" type="button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={17} /></button></div>}
    {!ward ? <div className="empty-state"><h1>No ward assignment</h1><p>Contact your system administrator to request ward access.</p></div>
      : page === 'orders' && selection
        ? <Orders key={selection.id} admission={selection} onBack={() => changePage('patients')} onNotice={setNotice}
          onDischarge={() => openAdmission(selection, 'discharge')} />
        : page === 'discharge' && selection
          ? <Discharge key={selection.id} admission={selection} onBack={() => changePage('patients')} onNotice={setNotice}
            onOpenOrders={() => openAdmission(selection, 'orders')} onChanged={updateAdmission}
            Modal={Modal} AdmissionContext={AdmissionContext} formatDateTime={(value) => formatDate(value, dateTime)} />
          : <PatientList ward={ward} section={section} admissions={admissions}
            visible={term || filterStatus ? filtered.filter((item) => !filterStatus || item.status === filterStatus) : admissions}
            loading={listLoading || filterLoading} error={listError || filterError} search={search} setSearch={setSearch}
            status={status} setStatus={setStatus} onRetry={() => setReload((value) => value + 1)} onReceive={setReceiving}
            onOpenOrders={(admission) => openAdmission(admission, 'orders')}
            onOpenDischarge={(admission) => openAdmission(admission, 'discharge')} />}
    {receiving && <ReceiveDialog admission={receiving} onClose={() => setReceiving(null)} onReceive={completeReceipt} onConflict={receiptConflict} />}
  </Shell>
}
