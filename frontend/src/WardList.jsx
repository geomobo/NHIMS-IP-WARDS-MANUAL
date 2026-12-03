import React from 'react'
import { Building2 } from 'lucide-react'
import { IN_CARE, statusLabels, useResource } from './ui.jsx'

function WardRow({ ward, onOpen }) {
  const beds = useResource(`/wards/${ward.id}/beds`)
  const admissions = useResource(`/wards/${ward.id}/admissions?status=${IN_CARE}`)
  const occupied = beds.data?.beds.filter((bed) => bed.occupied).length
  const count = admissions.data?.admissions.length
  const pending = (resource) => (resource.error ? <span title={resource.error}>—</span> : '…')
  const openPatients = () => onOpen(ward.id, IN_CARE)

  return <tr>
    <th scope="row"><span className="ward-name"><Building2 aria-hidden="true" /> {ward.name}</span></th>
    <td>{beds.data ? `${occupied} of ${beds.data.beds.length}` : pending(beds)}</td>
    <td>{beds.data ? beds.data.beds.length - occupied : pending(beds)}</td>
    <td>{count === undefined ? pending(admissions) : count > 0
      ? <button type="button" className="count-link" aria-label={`${count} ${statusLabels[IN_CARE]} in ${ward.name}`}
        onClick={openPatients}>{count}</button>
      : 0}</td>
    <td><button type="button" className="btn btn-secondary" onClick={openPatients}>Patient List</button></td>
  </tr>
}

/** Nursing WorkBench → Ward List: the census of each assigned ward. */
export default function WardList({ wards, onOpen }) {
  return <section className="list-panel" aria-labelledby="ward-list-title">
    <div className="list-bar"><h1 id="ward-list-title">Ward List</h1></div>
    {!wards.length ? <div className="empty-state"><p>You have no ward assignment. Contact your system administrator to request ward access.</p></div>
      : <div className="table-wrap"><table className="nhims-table ward-table">
        <thead><tr>
          <th scope="col">Service Center</th><th scope="col">Occupied Beds</th><th scope="col">Vacant Beds</th>
          <th scope="col">{statusLabels[IN_CARE]}</th><th scope="col">Action</th>
        </tr></thead>
        <tbody>{wards.map((ward) => <WardRow key={ward.id} ward={ward} onOpen={onOpen} />)}</tbody>
      </table></div>}
    {wards.length > 0 && <p className="table-footer">Select a count to open those patients in the Patient List.</p>}
  </section>
}
