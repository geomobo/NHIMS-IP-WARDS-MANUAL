import React, { useEffect, useRef, useState } from 'react'
import {
  Accessibility, ArrowLeftRight, BedSingle, Building2, ChevronDown, CircleUserRound, CirclePlus, FilePen, HeartPulse, History, House,
  LayoutDashboard, Link2, ListTodo, Lock, LogOut, MonitorCheck, Settings, TriangleAlert, UserRound, UsersRound, X,
} from 'lucide-react'
import { api } from './api'
import { AdmissionPage, AdmissionRequestPage } from './AdmissionRequests.jsx'
import ClinicalOrders from './ClinicalOrders.jsx'
import { DischargePage, DischargedPatientsPage } from './DischargeModules.jsx'
import PatientList, { patientListState } from './PatientList.jsx'
import { TransferPage } from './Transfers.jsx'
import { ConfirmDialog, IN_CARE, MARKED_FOR_DISCHARGE, NOT_AVAILABLE, READY, useResource } from './ui.jsx'

/** Inpatient tiles, in the order of the NHIMS Inpatient screen. Nursing WorkBench opens a menu instead of a page. */
const modules = {
  'admission-request': { label: 'Admission Request', icon: FilePen, view: AdmissionRequestPage },
  admission: { label: 'Admission', icon: Accessibility, view: AdmissionPage },
  'final-discharge': { label: 'Discharge', icon: UsersRound, view: DischargePage },
  transfer: { label: 'Transfer', icon: ArrowLeftRight, view: TransferPage },
  workbench: { label: 'Nursing WorkBench', icon: MonitorCheck },
  'discharged-patients': { label: 'Discharged Patients', icon: History, view: DischargedPatientsPage },
}
const workbenchLinks = [['patients', 'Patient List'], ['wards', 'Ward List']]
const headerLinks = [['Tasks', ListTodo], ['Alerts', TriangleAlert], ['Quick Links', Link2], ['Settings', Settings], ['Dashboard', LayoutDashboard]]
const inpatientMenu = ['Inpatient', 'Reports', 'Mis', 'Masters', 'Transactions']
const inpatientCrumb = ['Inpatient', 'inpatient']
/** Breadcrumbs after Home: [label, page] pairs; the last one is the current page. */
const trails = {
  home: [],
  inpatient: [['Inpatient']],
  patients: [inpatientCrumb, ['Nursing WorkBench'], ['Patient List']],
  wards: [inpatientCrumb, ['Nursing WorkBench'], ['Ward List']],
  orders: [inpatientCrumb, ['Nursing WorkBench'], ['Patient List', 'patients'], ['Computerized Physician Order Entry']],
}

function trailFor(page) {
  return trails[page] ?? [inpatientCrumb, [modules[page]?.label ?? 'Inpatient']]
}

/** A popup that closes on Escape, on a press outside it, or when focus leaves it. Escape returns focus to its button. */
function usePopup() {
  const [open, setOpen] = useState(false)
  const container = useRef(null)
  const trigger = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const outside = (event) => {
      if (!container.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event) => {
      if (event.key !== 'Escape') return
      if (container.current?.contains(document.activeElement)) trigger.current?.focus()
      setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const onBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }
  return { open, setOpen, container, trigger, onBlur }
}

function Login({ onLogin, serviceError, onRetry, message }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      onLogin(await api('/login', { method: 'POST', body: { employee_id: form.get('employee_id').trim(), password: form.get('password') } }))
    } catch (failure) {
      setError(failure.status === 419 ? 'Your session expired. Refresh the page and log in again.' : failure.message)
    } finally {
      setBusy(false)
    }
  }

  const alert = serviceError || error
  return <main className="login-page">
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-brand">
        <span className="login-mark" aria-hidden="true"><HeartPulse /></span>
        <h1 id="login-title">IP/Wards</h1>
        <p>Inpatient and Ward Management</p>
      </div>
      <form className="login-form" onSubmit={submit}>
        <label className="login-field">
          <CircleUserRound aria-hidden="true" />
          <span className="visually-hidden">Username (Employee ID)</span>
          <input name="employee_id" placeholder="Username (Employee ID)" autoComplete="username" maxLength={36} required autoFocus />
        </label>
        <label className="login-field">
          <Lock aria-hidden="true" />
          <span className="visually-hidden">Password</span>
          <input name="password" type="password" placeholder="Password" autoComplete="current-password" maxLength={128} required />
        </label>
        {alert ? <div className="alert" role="alert">{alert}</div> : message && <div className="alert is-info" role="status">{message}</div>}
        {serviceError
          ? <button type="button" className="login-button" onClick={onRetry}>Retry connection</button>
          : <button className="login-button" disabled={busy}>{busy ? 'Logging in…' : 'Login'}</button>}
      </form>
    </section>
  </main>
}

function Header({ page, onHome }) {
  return <header className="app-header">
    <button type="button" className="app-brand" onClick={onHome}>
      <span className="app-brand-mark" aria-hidden="true"><HeartPulse /></span> IP/Wards
    </button>
    <nav className="app-nav" aria-label="Main">
      <button type="button" className="app-nav-link" aria-current={page === 'home' ? 'page' : undefined} onClick={onHome}>
        <House aria-hidden="true" /> <span>Home</span>
      </button>
      {headerLinks.map(([label, Icon]) => <button key={label} type="button" className="app-nav-link" aria-disabled="true" title={NOT_AVAILABLE}>
        <Icon aria-hidden="true" /> <span>{label}</span>
      </button>)}
    </nav>
  </header>
}

function Breadcrumbs({ page, onPage }) {
  const trail = trailFor(page)
  return <nav className="breadcrumbs" aria-label="Breadcrumb">
    <ol>
      <li>{trail.length
        ? <button type="button" onClick={() => onPage('home')}><House aria-hidden="true" /> Home</button>
        : <span aria-current="page"><House aria-hidden="true" /> Home</span>}</li>
      {trail.map(([label, target], index) => <li key={label}>
        {index === trail.length - 1 ? <span aria-current="page">{label}</span>
          : target ? <button type="button" onClick={() => onPage(target)}>{label}</button> : <span>{label}</span>}
      </li>)}
    </ol>
  </nav>
}

function UserMenu({ session, onLogout }) {
  const popup = usePopup()
  return <div className="user-menu" ref={popup.container} onBlur={popup.onBlur}>
    <button ref={popup.trigger} type="button" className="user-menu-button" aria-expanded={popup.open} aria-controls="user-menu-panel"
      onClick={() => popup.setOpen(!popup.open)}>
      <UserRound aria-hidden="true" /> <span>{session.user.name}</span> <ChevronDown aria-hidden="true" />
    </button>
    <div id="user-menu-panel" className="user-menu-panel" tabIndex={-1} hidden={!popup.open}>
      <p className="user-menu-name"><strong>{session.user.name}</strong><span>{session.user.employee_id}</span></p>
      <p className="user-menu-wards">{session.wards.length ? session.wards.map(({ name }) => name).join(', ') : 'No ward assignment'}</p>
      <button type="button" onClick={() => { popup.setOpen(false); onLogout() }}><LogOut aria-hidden="true" /> Logout</button>
    </div>
  </div>
}

/** The Home and Links tabs on the right edge of NHIMS screens. Links opens shortcuts to the Inpatient lists and modules. */
function SideTabs({ onPage }) {
  const popup = usePopup()
  const go = (target) => {
    popup.setOpen(false)
    onPage(target)
  }
  return <nav className="side-tabs" aria-label="Shortcuts" ref={popup.container} onBlur={popup.onBlur}>
    <button type="button" className="side-tab" onClick={() => go('inpatient')}>Home</button>
    <button ref={popup.trigger} type="button" className="side-tab" aria-expanded={popup.open} aria-controls="side-links"
      onClick={() => popup.setOpen(!popup.open)}>Links</button>
    <div id="side-links" className="side-links" tabIndex={-1} hidden={!popup.open}>
      <p>Nursing WorkBench</p>
      {workbenchLinks.map(([key, label]) => <button key={key} type="button" onClick={() => go(key)}>{label}</button>)}
      <p>Inpatient</p>
      {Object.entries(modules).filter(([, { view }]) => view).map(([key, { label }]) =>
        <button key={key} type="button" onClick={() => go(key)}>{label}</button>)}
    </div>
  </nav>
}

function HomePage({ session, onOpen }) {
  return <div className="home-page">
    <h1 className="home-title">Welcome, {session.user.name}</h1>
    <p className="home-description">{session.wards.length
      ? `Assigned wards: ${session.wards.map(({ name }) => name).join(', ')}.` : 'You have no ward assignment yet.'}</p>
    <ul className="home-modules" aria-label="Modules">
      <li><button type="button" className="home-module" onClick={onOpen}>
        <span className="home-module-icon" aria-hidden="true"><BedSingle /></span>
        <span className="home-module-label">Inpatient</span>
      </button></li>
    </ul>
  </div>
}

function TileFace({ label, icon: Icon, children }) {
  return <>
    <span className="module-tile-title">{label}{children}</span>
    <span className="module-tile-body"><span className="module-tile-icon" aria-hidden="true"><Icon /></span></span>
  </>
}

/** Nursing WorkBench tile: pointing at it or selecting it shows Patient List and Ward List. */
function WorkbenchTile({ module, onPage }) {
  const popup = usePopup()
  const hovering = useRef(false)
  const pointer = (open) => (event) => {
    if (event.pointerType !== 'mouse') return
    hovering.current = open
    popup.setOpen(open)
  }

  return <div className="module-tile-menu" ref={popup.container} onPointerEnter={pointer(true)} onPointerLeave={pointer(false)}
    onBlur={popup.onBlur}>
    <button ref={popup.trigger} type="button" className="module-tile" aria-expanded={popup.open} aria-controls="workbench-menu"
      onClick={() => popup.setOpen(hovering.current || !popup.open)}>
      <TileFace {...module}><ChevronDown className="module-tile-chevron" aria-hidden="true" /></TileFace>
    </button>
    <div id="workbench-menu" className="workbench-menu" hidden={!popup.open}>
      {workbenchLinks.map(([key, label]) => <button key={key} type="button" onClick={() => onPage(key)}>{label}</button>)}
    </div>
  </div>
}

function InpatientPage({ onPage }) {
  return <div className="inpatient-page">
    <header className="module-banner">
      <span className="module-banner-icon" aria-hidden="true"><BedSingle /></span>
      <div><h1>Inpatient</h1><p>Record administrative and clinical activities</p></div>
    </header>
    <div className="inpatient-layout">
      <nav className="inpatient-menu" aria-label="Inpatient menu">
        {inpatientMenu.map((label) => label === 'Inpatient'
          ? <span key={label} className="inpatient-menu-item" aria-current="page"><CirclePlus aria-hidden="true" /> {label}</span>
          : <button key={label} type="button" className="inpatient-menu-item" aria-disabled="true" title={NOT_AVAILABLE}>
            <CirclePlus aria-hidden="true" /> {label}
          </button>)}
      </nav>
      <ul className="module-tiles" aria-label="Inpatient modules">
        {Object.entries(modules).map(([key, module]) => <li key={key}>{key === 'workbench'
          ? <WorkbenchTile module={module} onPage={onPage} />
          : <button type="button" className="module-tile" onClick={() => onPage(key)}><TileFace {...module} /></button>}</li>)}
      </ul>
    </div>
  </div>
}

function WardRow({ ward, onOpen }) {
  const beds = useResource(`/wards/${ward.id}/beds`)
  const admissions = useResource(`/wards/${ward.id}/admissions`)
  const list = admissions.data?.admissions
  const occupied = beds.data?.beds.filter((bed) => bed.occupied).length
  const counts = [
    [READY, 'Ready For Admission', (admission) => admission.status === READY],
    [IN_CARE, 'Under IP Care', (admission) => admission.status === IN_CARE],
    [MARKED_FOR_DISCHARGE, 'Marked for Discharge', (admission) => admission.status === IN_CARE && admission.discharge_status === 'marked'],
  ]
  const pending = (resource) => (resource.error ? <span title={resource.error}>—</span> : '…')

  return <tr>
    <th scope="row"><span className="ward-name"><Building2 aria-hidden="true" /> {ward.name}</span></th>
    <td>{beds.data ? `${occupied} of ${beds.data.beds.length}` : pending(beds)}</td>
    <td>{beds.data ? beds.data.beds.length - occupied : pending(beds)}</td>
    {counts.map(([status, label, test]) => {
      const count = list?.filter(test).length
      return <td key={status}>{!list ? pending(admissions) : count
        ? <button type="button" className="count-link" aria-label={`${count} ${label} in ${ward.name}`} onClick={() => onOpen(ward.id, status)}>{count}</button>
        : 0}</td>
    })}
    <td><button type="button" className="btn btn-secondary" onClick={() => onOpen(ward.id, IN_CARE)}>Patient List</button></td>
  </tr>
}

/** Nursing WorkBench → Ward List: the census of each assigned ward. */
function WardList({ wards, onOpen }) {
  return <section className="list-panel" aria-labelledby="ward-list-title">
    <div className="list-bar"><h1 id="ward-list-title">Ward List</h1></div>
    {!wards.length ? <div className="empty-state"><p>You have no ward assignment. Contact your system administrator to request ward access.</p></div>
      : <div className="table-wrap"><table className="nhims-table ward-table">
        <thead><tr>
          <th scope="col">Service Center</th><th scope="col">Occupied Beds</th><th scope="col">Vacant Beds</th>
          <th scope="col">Ready For Admission</th><th scope="col">Under IP Care</th><th scope="col">Marked for Discharge</th><th scope="col">Action</th>
        </tr></thead>
        <tbody>{wards.map((ward) => <WardRow key={ward.id} ward={ward} onOpen={onOpen} />)}</tbody>
      </table></div>}
    {wards.length > 0 && <p className="table-footer">Select a count to open those patients in the Patient List.</p>}
  </section>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [starting, setStarting] = useState(true)
  const [serviceError, setServiceError] = useState('')
  const [loginMessage, setLoginMessage] = useState('')
  const [wardId, setWardId] = useState('')
  const [page, setPage] = useState('home')
  const [selection, setSelection] = useState(null)
  const [listState, setListState] = useState(() => patientListState())
  const [notice, setNotice] = useState('')
  const [unsaved, setUnsaved] = useState(0)
  const [leaving, setLeaving] = useState(null)
  const main = useRef(null)
  const ward = session?.wards.find((entry) => String(entry.id) === wardId)
  const ModuleView = modules[page]?.view
  const trail = trailFor(page)
  const title = trail.length ? trail[trail.length - 1][0] : 'Home'

  function begin(data) {
    if (!data?.user) return
    setSession(data)
    setWardId(data.wards.length ? String(data.wards[0].id) : '')
    setPage('home')
    setSelection(null)
    setListState(patientListState())
    setNotice('')
    setLoginMessage('')
    setUnsaved(0)
    setLeaving(null)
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
    function ended() {
      setSession(null)
      setLeaving(null)
      setNotice('')
      setLoginMessage('Your session has ended. Log in again to continue.')
    }
    window.addEventListener('ipwards-session-ended', ended)
    return () => window.removeEventListener('ipwards-session-ended', ended)
  }, [])

  useEffect(() => {
    document.title = `${title} | IP/Wards`
  }, [title])

  useEffect(() => {
    // After a page change, start reading from the new page unless focus is already inside it.
    if (main.current && !main.current.contains(document.activeElement)) main.current.focus({ preventScroll: true })
  }, [page])

  /** Run a navigation, first asking to leave the order entry screen when it has unsaved lines. */
  function guard(action) {
    if (page === 'orders' && unsaved > 0) setLeaving(() => action)
    else action()
  }

  function show(next, { list, admission } = {}) {
    guard(() => {
      if (list) setListState(list)
      setSelection(next === 'orders' ? admission : null)
      setPage(next)
      setNotice('')
      window.scrollTo(0, 0)
    })
  }

  /** Menus open the Patient List with its default criteria; Back To Patient List keeps the last search. */
  function openPage(next) {
    show(next, next === 'patients' ? { list: patientListState() } : {})
  }

  function openPatientList(status, wardKey) {
    show('patients', { list: patientListState({ status, ward: String(wardKey) }) })
  }

  function logout() {
    guard(async () => {
      try {
        await api('/logout', { method: 'POST' })
        setSession(null)
        setLoginMessage('')
      } catch (failure) {
        if (failure.status !== 401) setNotice(failure.message)
      }
    })
  }

  if (starting) return <main className="app-loading" role="status">Opening IP/Wards…</main>
  if (!session) return <Login onLogin={begin} serviceError={serviceError} onRetry={start} message={loginMessage} />

  let content
  if (page === 'home') {
    content = <HomePage session={session} onOpen={() => show('inpatient')} />
  } else if (page === 'inpatient') {
    content = <InpatientPage onPage={openPage} />
  } else if (page === 'patients') {
    content = <PatientList session={session} state={listState} onState={setListState} onNotice={setNotice}
      onOpenOrders={(admission) => show('orders', { admission })} />
  } else if (page === 'wards') {
    content = <WardList wards={session.wards} onOpen={(wardKey, status) => openPatientList(status, wardKey)} />
  } else if (page === 'orders' && selection) {
    content = <ClinicalOrders key={selection.id} admission={selection} session={session} onBack={() => show('patients')} onDirty={setUnsaved} />
  } else if (ModuleView) {
    content = ward ? <div className="page-content"><ModuleView key={`${page}:${ward.id}`} ward={ward} wards={session.wards} onNotice={setNotice}
      onOpenPatientList={() => openPatientList(READY, ward.id)} /></div>
      : <div className="empty-state"><h1>No ward assignment</h1><p>Contact your system administrator to request ward access.</p></div>
  }

  const workbenchPage = page === 'patients' || page === 'wards' || page === 'orders'
  return <div className="app-frame">
    <a className="skip-link" href="#main">Skip to main content</a>
    <Header page={page} onHome={() => show('home')} />
    <div className="app-subbar">
      <Breadcrumbs page={page} onPage={(target) => show(target)} />
      <div className="app-subbar-tools">
        {ModuleView && session.wards.length > 0 && <label className="ward-select">Ward
          <select value={wardId} onChange={(event) => { setWardId(event.target.value); setNotice('') }}>
            {session.wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>}
        <UserMenu session={session} onLogout={logout} />
      </div>
    </div>
    <main id="main" ref={main} tabIndex={-1} className={`app-main ${workbenchPage ? 'is-workbench' : `is-${ModuleView ? 'module' : page}`}`}>
      {notice && <div className="alert notice" role="status"><span>{notice}</span>
        <button className="btn btn-quiet icon-button" type="button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={17} /></button>
      </div>}
      {content}
    </main>
    {workbenchPage && <SideTabs onPage={openPage} />}
    {leaving && <ConfirmDialog title="Leave Order Entry"
      message={`${unsaved} order ${unsaved === 1 ? 'line is' : 'lines are'} not saved. Leave and discard ${unsaved === 1 ? 'it' : 'them'}? To keep ${unsaved === 1 ? 'it' : 'them'}, select Stay, then Save Order or Save As Draft.`}
      confirmLabel="Leave" busyLabel="Leaving…" cancelLabel="Stay" onClose={() => setLeaving(null)}
      onConfirm={async () => {
        const action = leaving
        setLeaving(null)
        setUnsaved(0)
        await action()
      }} />}
  </div>
}
