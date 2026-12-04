import React, { useState } from 'react'
import { Building2, Search } from 'lucide-react'
import { IN_CARE, statusLabels, useResource } from './ui.jsx'

function WardRow({ ward, stats, loading, error, onOpen }) {
  const pending = error ? <span title={error}>—</span> : '…'
  const openPatients = () => onOpen(ward.id, IN_CARE)

  return <tr>
    <th scope="row"><span className="ward-name"><Building2 aria-hidden="true" /> {ward.name}</span></th>
    <td>{stats ? `${stats.occupied_beds} of ${stats.total_beds}` : (loading ? '…' : pending)}</td>
    <td>{stats ? stats.vacant_beds : (loading ? '…' : pending)}</td>
    <td>{!stats ? (loading ? '…' : pending) : stats.in_care_count > 0
      ? <button type="button" className="count-link" aria-label={`${stats.in_care_count} ${statusLabels[IN_CARE]} in ${ward.name}`}
        onClick={openPatients}>{stats.in_care_count}</button>
      : 0}</td>
    <td><button type="button" className="btn btn-secondary" onClick={openPatients}>Patient List</button></td>
  </tr>
}

/** Nursing WorkBench → Ward List: the census of each assigned ward. */
export default function WardList({ wards, onOpen }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const census = useResource(wards.length ? '/wards/census' : null)
  const loading = wards.length > 0 && !census.data && !census.error
  const visible = query.trim()
    ? wards.filter((ward) => ward.name.toLowerCase().includes(query.trim().toLowerCase()))
    : wards

  return <section className="list-panel" aria-labelledby="ward-list-title">
    <div className="list-bar">
      <h1 id="ward-list-title">Ward List</h1>
      <div className="list-bar-tools">
        {searchOpen && <input id="ward-search" className="quick-search" type="search" aria-label="Search wards"
          placeholder="Search ward name" value={query} maxLength={100} autoFocus
          onChange={(event) => setQuery(event.target.value)} />}
        <button type="button" className="search-toggle" aria-expanded={searchOpen} aria-controls="ward-search"
          onClick={() => {
            if (searchOpen) setQuery('')
            setSearchOpen(!searchOpen)
          }}>
          <Search aria-hidden="true" /> Search
        </button>
      </div>
    </div>
    {!wards.length ? <div className="empty-state"><p>You have no ward assignment. Contact your system administrator to request ward access.</p></div>
      : !visible.length ? <div className="empty-state"><p>No wards match “{query.trim()}”.</p></div>
      : <div className="table-wrap"><table className="nhims-table ward-table">
        <thead><tr>
          <th scope="col">Service Center</th><th scope="col">Occupied Beds</th><th scope="col">Vacant Beds</th>
          <th scope="col">{statusLabels[IN_CARE]}</th><th scope="col">Action</th>
        </tr></thead>
        <tbody>{visible.map((ward) => (
          <WardRow key={ward.id} ward={ward} stats={census.data?.census?.[ward.id]} loading={loading} error={census.error} onOpen={onOpen} />
        ))}</tbody>
      </table></div>}
    {wards.length > 0 && <p className="table-footer">Select a count to open those patients in the Patient List.</p>}
  </section>
}
