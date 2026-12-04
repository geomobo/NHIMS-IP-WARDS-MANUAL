import React, { useEffect, useRef, useState } from 'react'
import {
  Accessibility, ArrowLeftRight, Building2, ChevronDown, ChevronRight, CircleUserRound, FilePen, HeartPulse,
  History, House, LayoutDashboard, Link2, ListTodo, Lock, LogOut, Menu, MonitorCheck, PanelLeftClose, PanelLeftOpen, Settings,
  TriangleAlert, UsersRound, X,
} from 'lucide-react'
import { api } from './api'
import { AdmissionPage, AdmissionRequestPage } from './AdmissionRequests.jsx'
import ClinicalOrders from './ClinicalOrders.jsx'
import { DischargePage, DischargedPatientsPage } from './DischargeModules.jsx'
import PatientList, { patientListState } from './PatientList.jsx'
import { TransferPage } from './Transfers.jsx'
import { ConfirmDialog, NOT_AVAILABLE, READY, initials } from './ui.jsx'
import WardList from './WardList.jsx'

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
        <h1 id="login-title">WARD</h1>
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

/** The page a sidebar link marks as current: the order entry screen belongs to the Patient List. */
const sidebarPage = (page) => (page === 'orders' ? 'patients' : page)

function SidebarLink({ label, icon: Icon, current, collapsed, onSelect }) {
  return <li><button type="button" className="sidebar-link" aria-current={current ? 'page' : undefined}
    title={collapsed ? label : undefined} onClick={onSelect}>
    <Icon aria-hidden="true" /> <span className="sidebar-label">{label}</span>
  </button></li>
}

/**
 * The left menu: Home, Inpatient and the Inpatient modules. On wide screens it can be
 * narrowed to its icons; on narrow screens it opens over the page from the menu button.
 */
function Sidebar({ page, open, collapsed, onCollapse, onClose, onHome, onPage }) {
  const active = sidebarPage(page)
  const link = (key, label, icon, select) => <SidebarLink key={key} label={label} icon={icon} current={active === key}
    collapsed={collapsed} onSelect={select ?? (() => onPage(key))} />

  return <>
    {open && <button type="button" className="sidebar-backdrop" aria-label="Close the menu" tabIndex={-1} onClick={onClose} />}
    <aside id="app-sidebar" className={`sidebar${open ? ' is-open' : ''}${collapsed ? ' is-collapsed' : ''}`}>
      <div className="sidebar-head">
        <button type="button" className="sidebar-brand" onClick={onHome} title="Home">
          <span className="app-brand-mark" aria-hidden="true"><HeartPulse /></span> <span className="sidebar-label">WARD</span>
        </button>
        <button type="button" className="sidebar-close" aria-label="Close the menu" onClick={onClose}><X aria-hidden="true" /></button>
      </div>
      <nav className="sidebar-nav" aria-label="Main">
        <ul>
          {link('patients', 'Patient List', UsersRound)}
          {link('wards', 'Ward List', Building2)}
          {Object.entries(modules).filter(([, { view }]) => view).map(([key, { label, icon }]) => link(key, label, icon))}
        </ul>
        {/* On narrow screens the header's links move here, since the top bar has no room for them. */}
        <p className="sidebar-section sidebar-more"><span className="sidebar-label">More</span></p>
        <ul className="sidebar-more">{headerLinks.map(([label, Icon]) => <li key={label}>
          <button type="button" className="sidebar-link" aria-disabled="true" title={NOT_AVAILABLE}>
            <Icon aria-hidden="true" /> <span className="sidebar-label">{label}</span>
          </button>
        </li>)}</ul>
      </nav>
      <button type="button" className="sidebar-collapse" aria-pressed={collapsed} onClick={onCollapse}
        title={collapsed ? 'Show menu labels' : undefined}>
        {collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
        <span className={collapsed ? 'visually-hidden' : 'sidebar-label'}>{collapsed ? 'Show menu labels' : 'Hide menu labels'}</span>
      </button>
    </aside>
  </>
}

/** Top bar: the page title over its breadcrumbs, the ward choice, the header links, and the user menu. */
function Topbar({ title, page, menuOpen, onMenu, onPage, tools, session, onLogout }) {
  return <header className="topbar">
    <button type="button" className="topbar-menu" aria-label="Open the menu" aria-expanded={menuOpen} aria-controls="app-sidebar"
      onClick={onMenu}><Menu aria-hidden="true" /></button>
    <div className="topbar-heading">
      <p className="topbar-title">{title}</p>
      <Breadcrumbs page={page} onPage={onPage} />
    </div>
    <div className="topbar-tools">
      {tools}
      <span className="topbar-links">{headerLinks.map(([label, Icon]) => <button key={label} type="button" className="topbar-icon"
        aria-label={label} aria-disabled="true" title={`${label}: ${NOT_AVAILABLE}`}><Icon aria-hidden="true" /></button>)}</span>
      <UserMenu session={session} onLogout={onLogout} />
    </div>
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
      <span className="user-avatar" aria-hidden="true">{initials(session.user.name)}</span>
      <span className="user-menu-label">{session.user.name}</span> <ChevronDown aria-hidden="true" />
    </button>
    <div id="user-menu-panel" className="user-menu-panel" tabIndex={-1} hidden={!popup.open}>
      <p className="user-menu-name"><strong>{session.user.name}</strong><span>{session.user.employee_id}</span></p>
      {session.wards.length
        ? <ul className="user-menu-wards" aria-label="Assigned wards">{session.wards.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>
        : <p className="user-menu-wards">No ward assignment</p>}
      <button type="button" onClick={() => { popup.setOpen(false); onLogout() }}><LogOut aria-hidden="true" /> Logout</button>
    </div>
  </div>
}

function HomePage({ session, onOpen }) {
  return <div className="home-page">
    <section className="welcome-card">
      <span className="user-avatar is-large" aria-hidden="true">{initials(session.user.name)}</span>
      <div>
        <h1 className="home-title">Welcome, {session.user.name}</h1>
        {!session.wards.length && <p className="home-description">You have no ward assignment yet.</p>}
      </div>
    </section>
    <h2 className="section-title">Modules</h2>
    <ul className="home-modules" aria-label="Modules">
      <li><button type="button" className="home-module" onClick={onOpen}>
        <span className="home-module-text">
          <span className="home-module-label">Inpatient</span>
          <span className="home-module-description">Record administrative and clinical activities</span>
        </span>
        <ChevronRight className="home-module-go" aria-hidden="true" />
      </button></li>
    </ul>
    {session.wards.length > 0 && <>
      <h2 className="section-title">Assigned Wards</h2>
      <ul className="ward-cards" aria-label="Assigned wards">
        {session.wards.map((ward) => <li key={ward.id} className="ward-card">
          <span className="ward-card-icon" aria-hidden="true"><Building2 /></span> {ward.name}
        </li>)}
      </ul>
    </>}
  </div>
}

function TileFace({ label, icon: Icon, children }) {
  return <>
    <span className="module-tile-icon" aria-hidden="true"><Icon /></span>
    <span className="module-tile-title">{label}{children}</span>
  </>
}

/** Nursing WorkBench tile: pointing at it or selecting it shows Patient List and Ward List. */
function WorkbenchTile({ module, onPage }) {
  const popup = usePopup()
  const hovering = useRef(false)
  const closing = useRef(null)
  useEffect(() => () => clearTimeout(closing.current), [])
  // Closing waits a moment, so the pointer can move from the tile down to the menu without it closing on the way.
  const pointer = (open) => (event) => {
    if (event.pointerType !== 'mouse') return
    hovering.current = open
    clearTimeout(closing.current)
    if (open) popup.setOpen(true)
    else closing.current = setTimeout(() => popup.setOpen(false), 250)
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
      <div><h1>Inpatient</h1><p>Record administrative and clinical activities</p></div>
    </header>
    <div className="inpatient-layout">
      {/* The NHIMS Inpatient menu, shown as tabs: only Inpatient is in IP/Wards. */}
      <nav className="inpatient-menu" aria-label="Inpatient menu">
        {inpatientMenu.map((label) => label === 'Inpatient'
          ? <span key={label} className="inpatient-menu-item" aria-current="page">{label}</span>
          : <button key={label} type="button" className="inpatient-menu-item" aria-disabled="true" title={NOT_AVAILABLE}>{label}</button>)}
      </nav>
      <ul className="module-tiles" aria-label="Inpatient modules">
        {Object.entries(modules).map(([key, module]) => <li key={key}>{key === 'workbench'
          ? <WorkbenchTile module={module} onPage={onPage} />
          : <button type="button" className="module-tile" onClick={() => onPage(key)}><TileFace {...module} /></button>}</li>)}
      </ul>
    </div>
  </div>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [starting, setStarting] = useState(true)
  const [serviceError, setServiceError] = useState('')
  const [loginMessage, setLoginMessage] = useState('')
  const [wardId, setWardId] = useState('')
  const [page, setPage] = useState('patients')
  const [selection, setSelection] = useState(null)
  const [listState, setListState] = useState(() => patientListState())
  const [notice, setNotice] = useState('')
  const [unsaved, setUnsaved] = useState(0)
  const [leaving, setLeaving] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ipwards.sidebarCollapsed') === 'true')
  const main = useRef(null)
  const ward = session?.wards.find((entry) => String(entry.id) === wardId)
  const ModuleView = modules[page]?.view
  const trail = trailFor(page)
  const title = trail.length ? trail[trail.length - 1][0] : 'Home'

  function begin(data) {
    if (!data?.user) return
    setSession(data)
    setWardId(data.wards.length ? String(data.wards[0].id) : '')
    setPage('patients')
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
    function onPopState(event) {
      const target = event.state?.page || window.location.hash.slice(1) || 'patients'
      setMenuOpen(false)
      setSelection(null)
      setPage(target)
      setNotice('')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    document.title = `${title} | WARD`
  }, [title])

  useEffect(() => {
    if (!menuOpen) return undefined
    const escape = (event) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      document.querySelector('.topbar-menu')?.focus()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [menuOpen])

  function toggleCollapsed() {
    localStorage.setItem('ipwards.sidebarCollapsed', String(!collapsed))
    setCollapsed(!collapsed)
  }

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
    setMenuOpen(false)
    guard(() => {
      if (list) setListState(list)
      setSelection(next === 'orders' ? admission : null)
      setPage(next)
      if (next !== page) window.history.pushState({ page: next }, '', `#${next}`)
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

  if (starting) return <main className="app-loading" role="status">Opening WARD…</main>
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
    content = ward ? <div className="page-content"><ModuleView key={`${page}:${ward.id}`} ward={ward} wards={session.wards} onWard={(id) => setWardId(String(id))} onNotice={setNotice}
      onOpenPatientList={(status = READY) => openPatientList(status, ward.id)} /></div>
      : <div className="empty-state"><h1>No ward assignment</h1><p>Contact your system administrator to request ward access.</p></div>
  }

  const workbenchPage = page === 'patients' || page === 'wards' || page === 'orders'
  const wardChoice = ModuleView && session.wards.length > 0 && <label className="ward-select">Ward
    <select value={wardId} onChange={(event) => { setWardId(event.target.value); setNotice('') }}>
      {session.wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select>
  </label>
  return <div className={`app-frame${collapsed ? ' is-collapsed' : ''}`}>
    <a className="skip-link" href="#main">Skip to main content</a>
    <Sidebar page={page} open={menuOpen} collapsed={collapsed} onCollapse={toggleCollapsed} onClose={() => setMenuOpen(false)}
      onHome={() => show('home')} onPage={openPage} />
    <div className="app-body">
      <Topbar title={title} page={page} menuOpen={menuOpen} onMenu={() => setMenuOpen(true)} onPage={(target) => show(target)}
        tools={wardChoice} session={session} onLogout={logout} />
      <main id="main" ref={main} tabIndex={-1} className={`app-main ${workbenchPage ? 'is-workbench' : `is-${ModuleView ? 'module' : page}`}`}>
        {notice && <div className="alert notice" role="status"><span>{notice}</span>
          <button className="btn btn-quiet icon-button" type="button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={17} /></button>
        </div>}
        {content}
      </main>
    </div>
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
