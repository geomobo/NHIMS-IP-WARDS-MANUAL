import React, { useState } from 'react'
import { DoorOpen, History } from 'lucide-react'
import { api } from './api'
import {
  AdmissionContext, DISCHARGED, LoadError, Loading, MARKED_FOR_DISCHARGE, Modal, PatientCell, RecordDetails, SearchBar, TableFooter,
  admissionsPath, formatDate, formatDateTime, manilaInput, useAction, useResource,
} from './ui.jsx'

function recordedBy(at, by) {
  return at ? `${formatDateTime(at)}${by ? ` by ${by}` : ''}` : ''
}

function DischargeRecord({ discharge }) {
  return <RecordDetails fields={[
    ...(discharge.discharge_date ? [['Discharge Date', formatDateTime(discharge.discharge_date)]] : []),
    ['Discharge Type', discharge.discharge_type_name],
    ['Consulting Doctor', discharge.consulting_doctor_name],
    ['Advice Discharge Consultant', discharge.advice_consultant_name],
    ['Advised to Discharge', recordedBy(discharge.advised_at, discharge.advised_by)],
    ['Marked for Discharge', recordedBy(discharge.marked_at, discharge.marked_by)],
    ...(discharge.discharged_at ? [['Discharge Recorded', recordedBy(discharge.discharged_at, discharge.discharged_by)]] : []),
  ]} wide={[['Observation', discharge.observation]]} />
}

export function CompleteDischargeDialog({ admission, onClose, onDischarged }) {
  const record = useResource(`/admissions/${admission.id}/discharge`)
  const [dischargeDate] = useState(() => manilaInput())
  const { busy, error, run } = useAction()
  const discharge = record.data?.discharge

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const result = await run(() => api(`/admissions/${admission.id}/discharge/complete`, {
      method: 'POST', body: { discharge_date: form.get('discharge_date') },
    }))
    if (result) onDischarged(result.admission)
  }

  return <Modal title="Discharge Patient" onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <AdmissionContext admission={record.data?.admission ?? admission} />
        {record.error ? <div className="alert" role="alert">{record.error}</div>
          : !discharge ? <p role="status">Loading discharge details…</p> : <DischargeRecord discharge={discharge} />}
        <div className="form-grid">
          <label className="form-field">Discharge Date
            <input className="field-control" type="datetime-local" name="discharge_date" defaultValue={dischargeDate}
              min={manilaInput(admission.admitted_at)} required disabled={busy} />
            <small>Philippine time</small>
          </label>
          <p className="form-confirmation">Discharge this patient? Their bed is released for the next admission.</p>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>No</button>
        <button className="btn btn-primary" type="submit" disabled={busy || !discharge}>{busy ? 'Discharging…' : 'Yes'}</button>
      </div>
    </form>
  </Modal>
}

function DischargeDetailsDialog({ admission, onClose }) {
  const record = useResource(`/admissions/${admission.id}/discharge`)

  return <Modal title="Discharge Details" onClose={onClose}>
    <div className="dialog-body">
      <AdmissionContext admission={record.data?.admission ?? admission} />
      {record.error ? <LoadError message={record.error} onRetry={record.reload} />
        : !record.data ? <p role="status">Loading discharge details…</p>
          : record.data.discharge ? <DischargeRecord discharge={record.data.discharge} />
            : <p>No discharge record was found for this admission.</p>}
    </div>
    <div className="dialog-footer"><button className="btn btn-primary" type="button" onClick={onClose} autoFocus>Close</button></div>
  </Modal>
}

function AdmissionList({ ward, status, title, label, emptyIcon: EmptyIcon, empty, limited, columns, action }) {
  const [search, setSearch] = useState('')
  const list = useResource(admissionsPath(ward.id, status, search))
  const admissions = list.data?.admissions

  return <section className="panel" aria-labelledby="module-list-title">
    <div className="panel-header">
      <div><h2 id="module-list-title" className="panel-title">{title}</h2>
        <p className="panel-description">{[ward.name, search && `Search “${search}”`].filter(Boolean).join(' · ')}</p></div>
      <SearchBar label={label} placeholder="Name, patient ID, admission ID, or bed" value={search} onSearch={setSearch} />
    </div>
    {list.error ? <LoadError message={list.error} onRetry={list.reload} />
      : !admissions ? <Loading>Loading patients…</Loading>
        : !admissions.length ? <div className="empty-state"><EmptyIcon aria-hidden="true" />
          <p>{search ? 'No patients match this search.' : empty}</p>
        </div> : <div className="table-wrap"><table className="patient-table">
          <thead><tr><th scope="col">Patient</th><th scope="col">Admission ID</th><th scope="col">Bed</th>
            {columns.map(([heading]) => <th scope="col" key={heading}>{heading}</th>)}<th scope="col">Action</th></tr></thead>
          <tbody>{admissions.map((admission) => <tr key={admission.id}>
            <td><PatientCell name={admission.patient_name} number={admission.patient_number} /></td>
            <td>{admission.admission_number}</td>
            <td>{admission.bed || '—'}</td>
            {columns.map(([heading, value]) => <td key={heading}>{value(admission)}</td>)}
            <td>{action(admission, list.reload)}</td>
          </tr>)}</tbody>
        </table></div>}
    {admissions && <TableFooter count={admissions.length} noun="patient" plural="patients" limited={limited} />}
  </section>
}

export function DischargePage({ ward, onNotice }) {
  const [selected, setSelected] = useState(null)

  return <>
    <div className="page-heading"><h1 className="page-title">Discharge</h1>
      <p className="page-description">Complete the discharge of patients marked for discharge in {ward.name}.</p></div>
    <AdmissionList ward={ward} status={MARKED_FOR_DISCHARGE} title="Marked for Discharge" label="Search patients marked for discharge"
      emptyIcon={DoorOpen} empty="No patients are marked for discharge. In the Patient List, open Clinical → Mark for Discharge for a patient first."
      columns={[
        ['Admitted', (admission) => formatDate(admission.admitted_at)],
        ['Discharge Type', (admission) => admission.discharge_type || '—'],
      ]}
      action={(admission, reload) => <button className="btn btn-secondary" type="button" aria-label={`Discharge ${admission.patient_name}`}
        onClick={() => setSelected({ admission, reload })}><DoorOpen size={15} aria-hidden="true" /> Discharge</button>} />
    {selected && <CompleteDischargeDialog admission={selected.admission}
      onClose={() => {
        setSelected(null)
        selected.reload()
      }}
      onDischarged={(admission) => {
        setSelected(null)
        selected.reload()
        onNotice(`${admission.patient_name} was discharged on ${formatDateTime(admission.discharge_date)}.${admission.bed ? ` Bed ${admission.bed} is now vacant.` : ''}`)
      }} />}
  </>
}

export function DischargedPatientsPage({ ward }) {
  const [selected, setSelected] = useState(null)

  return <>
    <div className="page-heading"><h1 className="page-title">Discharged Patients</h1>
      <p className="page-description">Review completed discharges from {ward.name}.</p></div>
    <AdmissionList ward={ward} status={DISCHARGED} title="Discharged Patients" label="Search discharged patients"
      emptyIcon={History} empty={`No patients have been discharged from ${ward.name}.`} limited
      columns={[
        ['Admitted', (admission) => formatDate(admission.admitted_at)],
        ['Discharged', (admission) => formatDateTime(admission.discharge_date)],
        ['Discharge Type', (admission) => admission.discharge_type || '—'],
      ]}
      action={(admission) => <button className="btn btn-quiet" type="button" aria-label={`Discharge details for ${admission.patient_name}`}
        onClick={() => setSelected(admission)}>Details</button>} />
    {selected && <DischargeDetailsDialog admission={selected} onClose={() => setSelected(null)} />}
  </>
}
