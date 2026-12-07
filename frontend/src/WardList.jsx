import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BedDouble, BedSingle, Building2, Search, UsersRound, X } from 'lucide-react'
import { api } from './api'
import { IN_CARE, Pagination, statusLabels, useResource } from './ui.jsx'

const PAGE_SIZE = 10

function occupancyTone(occupied, total) {
  if (!total || !occupied) return 'is-low'
  const ratio = occupied / total
  if (ratio >= 1) return 'is-full'
  if (ratio >= 0.7) return 'is-high'
  return 'is-normal'
}

function WardCard({ ward, bedInfo, inCareCount, loadingAdmissions, onOpen }) {
  const openPatients = () => onOpen(ward.id)
  const openInCare = () => onOpen(ward.id, IN_CARE)
  const bedsLoaded = bedInfo && !bedInfo.error
  const totalBeds = bedsLoaded ? bedInfo.total : null
  const occupied = bedsLoaded ? bedInfo.occupied : null
  const vacant = bedsLoaded ? bedInfo.vacant : null
  const pct = totalBeds ? Math.round((occupied / totalBeds) * 100) : 0
  const tone = bedsLoaded ? occupancyTone(occupied, totalBeds) : 'is-low'

  const statusBadge = !bedsLoaded
    ? (bedInfo?.error ? ['Unavailable', 'is-cancelled'] : ['Loading…', ''])
    : totalBeds > 0 && vacant === 0
      ? ['Full Capacity', 'is-cancelled']
      : occupied > 0
        ? ['Occupied', 'is-care']
        : ['Available', 'is-ready']

  function handleCardClick(event) {
    if (event.target.closest('button, a, input, select')) return
    openPatients()
  }

  return <li className="ward-list-card" onClick={handleCardClick}>
    <div className="ward-list-identity">
      <span className={`ward-list-icon ${tone}`} aria-hidden="true"><Building2 /></span>
      <div className="ward-list-title-wrap">
        <div className="ward-list-name-row">
          <button type="button" className="ward-list-name" onClick={openPatients}>{ward.name}</button>
          <span className={`status-pill ${statusBadge[1]}`}>{statusBadge[0]}</span>
        </div>
        <span className="ward-list-subtitle">
          {bedsLoaded ? `${totalBeds} total ${totalBeds === 1 ? 'bed' : 'beds'} · ${pct}% occupancy`
            : bedInfo?.error ? bedInfo.error : 'Loading bed census…'}
        </span>
      </div>
    </div>

    <div className="ward-card-field ward-occupancy-field">
      <div className="ward-occupancy-head">
        <span className="ward-card-field-label"><BedDouble aria-hidden="true" />Occupied Beds</span>
        <strong className="ward-occupancy-value">
          {bedsLoaded ? `${occupied} / ${totalBeds}` : bedInfo?.error ? '—' : '…'}
        </strong>
      </div>
      <div className="ward-progress-track" aria-hidden="true">
        <span className={`ward-progress-fill ${tone}`} style={{ width: `${bedsLoaded ? pct : 0}%` }} />
      </div>
    </div>

    <div className="ward-card-field ward-metric-field">
      <span className="ward-card-field-label"><BedSingle aria-hidden="true" />Vacant Beds</span>
      <strong className={`ward-metric-value ${bedsLoaded && vacant === 0 && totalBeds > 0 ? 'is-full' : 'is-vacant'}`}>
        {bedsLoaded ? vacant : bedInfo?.error ? '—' : '…'}
      </strong>
    </div>

    <div className="ward-card-field ward-metric-field">
      <span className="ward-card-field-label"><UsersRound aria-hidden="true" />{statusLabels[IN_CARE]}</span>
      {loadingAdmissions ? <span className="ward-metric-value">…</span>
        : inCareCount > 0
          ? <button type="button" className="count-link" aria-label={`${inCareCount} ${statusLabels[IN_CARE]} in ${ward.name}`}
            onClick={openInCare}>{inCareCount}</button>
          : <span className="ward-metric-zero">0</span>}
    </div>

    <div className="ward-card-action">
      <button type="button" className="btn btn-secondary ward-open-btn" onClick={openPatients}>
        Patient List <ArrowRight aria-hidden="true" />
      </button>
    </div>
  </li>
}

/** Nursing WorkBench → Ward List: the census of each assigned ward. */
export default function WardList({ wards, onOpen }) {
  const [searchInput, setSearchInput] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [activeTab, setActiveTab] = useState('all')
  const [page, setPage] = useState(1)
  const [bedsByWard, setBedsByWard] = useState({})
  const searchRef = useRef(null)

  const inCareList = useResource(`/admissions?status=${IN_CARE}&active=active`)
  const loadingAdmissions = !inCareList.data && !inCareList.error

  useEffect(() => {
    let active = true
    if (!wards.length) {
      setBedsByWard({})
      return undefined
    }
    wards.forEach((ward) => {
      api(`/wards/${ward.id}/beds`)
        .then((data) => {
          if (!active) return
          const total = data.beds.length
          const occupied = data.beds.filter((bed) => bed.occupied).length
          setBedsByWard((prev) => ({
            ...prev,
            [ward.id]: { total, occupied, vacant: total - occupied },
          }))
        })
        .catch((failure) => {
          if (!active) return
          setBedsByWard((prev) => ({
            ...prev,
            [ward.id]: { error: failure.message || 'Unable to load beds' },
          }))
        })
    })
    return () => { active = false }
  }, [wards])

  const inCareByWard = useMemo(() => {
    const counts = {}
    for (const admission of inCareList.data?.admissions ?? []) {
      counts[admission.ward_id] = (counts[admission.ward_id] ?? 0) + 1
    }
    return counts
  }, [inCareList.data])

  const summary = useMemo(() => {
    let loadedWards = 0
    let totalBeds = 0
    let occupiedBeds = 0
    let vacantBeds = 0
    for (const ward of wards) {
      const info = bedsByWard[ward.id]
      if (info && !info.error) {
        loadedWards += 1
        totalBeds += info.total
        occupiedBeds += info.occupied
        vacantBeds += info.vacant
      }
    }
    const totalInCare = inCareList.data?.admissions?.length ?? null
    const occupancyPct = totalBeds ? Math.round((occupiedBeds / totalBeds) * 100) : 0
    return { loadedWards, totalBeds, occupiedBeds, vacantBeds, totalInCare, occupancyPct }
  }, [wards, bedsByWard, inCareList.data])

  const tabCounts = useMemo(() => {
    let withPatients = 0
    let available = 0
    let full = 0
    for (const ward of wards) {
      const info = bedsByWard[ward.id]
      const count = inCareByWard[ward.id] ?? 0
      if (count > 0 || (info && !info.error && info.occupied > 0)) withPatients += 1
      if (info && !info.error && info.vacant > 0) available += 1
      if (info && !info.error && info.total > 0 && info.vacant === 0) full += 1
    }
    return { all: wards.length, withPatients, available, full }
  }, [wards, bedsByWard, inCareByWard])

  const activeQuery = (searchInput || submittedSearch).trim().toLowerCase()

  const visibleWards = useMemo(() => {
    const terms = activeQuery.split(/\s+/).filter(Boolean)
    return wards.filter((ward) => {
      if (terms.length) {
        const haystack = ward.name.toLowerCase()
        if (!terms.every((term) => haystack.includes(term))) return false
      }
      const info = bedsByWard[ward.id]
      const count = inCareByWard[ward.id] ?? 0
      if (activeTab === 'withPatients') return count > 0 || Boolean(info && !info.error && info.occupied > 0)
      if (activeTab === 'available') return Boolean(info && !info.error && info.vacant > 0)
      if (activeTab === 'full') return Boolean(info && !info.error && info.total > 0 && info.vacant === 0)
      return true
    })
  }, [wards, activeQuery, activeTab, bedsByWard, inCareByWard])

  function handleSearchSubmit(event) {
    event.preventDefault()
    const trimmed = searchInput.trim()
    setSubmittedSearch(trimmed)
    if (!trimmed) searchRef.current?.focus()
  }

  function clearFilters() {
    setSearchInput('')
    setSubmittedSearch('')
    setActiveTab('all')
    searchRef.current?.focus()
  }

  const allBedsReady = wards.length > 0 && summary.loadedWards === wards.length
  const totalPages = Math.max(1, Math.ceil(visibleWards.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedWards = visibleWards.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [activeQuery, activeTab, wards])

  return <div className="ward-list-page">
    <h1 className="visually-hidden">Ward List</h1>

    {wards.length > 0 && <section className="ward-summary" aria-label="Ward census summary">
      <div className="ward-stat">
        <span className="ward-stat-icon is-indigo" aria-hidden="true"><Building2 /></span>
        <div>
          <span className="ward-stat-label">Service Centers</span>
          <strong className="ward-stat-value">{wards.length}</strong>
        </div>
      </div>
      <div className="ward-stat">
        <span className="ward-stat-icon is-blue" aria-hidden="true"><BedDouble /></span>
        <div>
          <span className="ward-stat-label">Occupied Beds</span>
          <strong className="ward-stat-value">
            {summary.loadedWards > 0 ? `${summary.occupiedBeds} / ${summary.totalBeds}` : '…'}
            {summary.loadedWards > 0 && <small className="ward-stat-pill">{summary.occupancyPct}%</small>}
          </strong>
        </div>
      </div>
      <div className="ward-stat">
        <span className="ward-stat-icon is-green" aria-hidden="true"><BedSingle /></span>
        <div>
          <span className="ward-stat-label">Vacant Beds</span>
          <strong className="ward-stat-value">{summary.loadedWards > 0 ? summary.vacantBeds : '…'}</strong>
        </div>
      </div>
      <div className="ward-stat">
        <span className="ward-stat-icon is-purple" aria-hidden="true"><UsersRound /></span>
        <div>
          <span className="ward-stat-label">{statusLabels[IN_CARE]}</span>
          <strong className="ward-stat-value">{summary.totalInCare !== null ? summary.totalInCare : '…'}</strong>
        </div>
      </div>
    </section>}

    <section className="list-panel" aria-labelledby="ward-list-title">
      <div className="list-bar">
        <h2 id="ward-list-title">
          <Building2 aria-hidden="true" />Service Centers
          <span className="list-count-badge">
            {visibleWards.length === wards.length
              ? `${wards.length} ${wards.length === 1 ? 'Ward' : 'Wards'}`
              : `${visibleWards.length} of ${wards.length} Wards`}
          </span>
        </h2>
        <form className="list-bar-tools ward-search-form" role="search" onSubmit={handleSearchSubmit}>
          <div className="ward-search-bar">
            <input ref={searchRef} type="text" aria-label="Search wards" placeholder="Search ward or service center…"
              value={searchInput} maxLength={100}
              onChange={(event) => {
                setSearchInput(event.target.value)
                setSubmittedSearch(event.target.value)
              }} />
            {searchInput && <button type="button" className="ward-search-clear" aria-label="Clear ward search"
              onClick={() => { setSearchInput(''); setSubmittedSearch(''); searchRef.current?.focus() }}>
              <X aria-hidden="true" />
            </button>}
            <button type="submit" className="ward-search-btn">
              <Search aria-hidden="true" /> Search
            </button>
          </div>
        </form>
      </div>

      {wards.length > 0 && <div className="patient-tabs" role="group" aria-label="Filter wards">
        {[
          ['all', 'All Wards', tabCounts.all],
          ['withPatients', 'With Patients', tabCounts.withPatients],
          ['available', 'Available Beds', tabCounts.available],
          ['full', 'Full', tabCounts.full],
        ].map(([key, label, count]) => <button key={key} type="button" className="patient-tab"
          aria-pressed={activeTab === key} onClick={() => setActiveTab(key)}>
          {label} <span>{key === 'all' || allBedsReady || summary.loadedWards > 0 ? count : '—'}</span>
        </button>)}
      </div>}

      {!wards.length
        ? <div className="empty-state"><Building2 aria-hidden="true" />
          <p>You have no ward assignment. Contact your system administrator to request ward access.</p>
        </div>
        : !visibleWards.length
          ? <div className="empty-state"><Building2 aria-hidden="true" />
            <p>No wards match this search.</p>
            {activeQuery && <p className="empty-criteria">Search “{searchInput.trim()}”</p>}
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>Show All Wards</button>
          </div>
          : <ul className="ward-card-list" aria-label="Assigned wards">
            {pagedWards.map((ward) => <WardCard key={ward.id} ward={ward} bedInfo={bedsByWard[ward.id]}
              inCareCount={inCareByWard[ward.id] ?? 0} loadingAdmissions={loadingAdmissions} onOpen={onOpen} />)}
          </ul>}

      {wards.length > 0 && <Pagination page={currentPage} pageSize={PAGE_SIZE} total={visibleWards.length}
        noun="ward" plural="wards" onPage={setPage} />}
    </section>
  </div>
}
