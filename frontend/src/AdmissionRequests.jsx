import React, { useEffect, useRef, useState } from 'react'
import { BedSingle, ClipboardPlus, Plus, Search, UserPlus } from 'lucide-react'
import { api } from './api'
import {
  AdmissionContext, ConfirmDialog, FilterTabs, LoadError, Loading, Modal, PatientCell, Pill, RecordDetails, SearchBar,
  READY, TableFooter, formatDateTime, initials, manilaInput, newRequestKey, useAction, useResource,
} from './ui.jsx'

const requestStatuses = {
  pending: ['Pending', 'is-pending'],
  admitted: ['Admitted', 'is-completed'],
  cancelled: ['Cancelled', 'is-cancelled'],
}
const requestFilters = [['pending', 'Pending'], ['admitted', 'Admitted'], ['cancelled', 'Cancelled'], ['', 'All']]

function requestsPath(ward, status, search) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (search) params.set('search', search)
  const query = params.toString()
  return `/wards/${ward}/admission-requests${query ? `?${query}` : ''}`
}

function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

function RequestStatus({ status }) {
  const [label, tone] = requestStatuses[status] ?? [status]
  return <Pill tone={tone}>{label}</Pill>
}

function RequestContext({ request }) {
  return <div className="context-card">
    <span className="patient-avatar" aria-hidden="true">{initials(request.patient_name)}</span>
    <div><strong className="patient-name">{request.patient_name}</strong>
      <span className="patient-meta">{request.patient_number} · Request {request.request_number} · {request.ward_name}</span>
    </div>
    <RequestStatus status={request.status} />
  </div>
}

function RequestDetails({ request }) {
  return <RecordDetails fields={[
    ['Admitting Physician', request.physician_name],
    ['Admission Type', request.admission_type],
    ['Requested', `${formatDateTime(request.requested_at)} by ${request.requested_by}`],
    ...(request.admission_number ? [['Admission', `${request.admission_number}${request.bed ? ` · Bed ${request.bed}` : ''}`]] : []),
    ...(request.cancelled_at ? [['Cancelled', `${formatDateTime(request.cancelled_at)} by ${request.cancelled_by}`]] : []),
  ]} wide={[
    ['Reason for Admission', request.reason],
    ['Remarks', request.remarks],
    ['Cancellation Reason', request.cancel_reason],
  ]} />
}

function PatientPicker({ selected, onSelect, disabled }) {
  const [term, setTerm] = useState('')
  const query = useDebounced(term.trim())
  const results = useResource(query.length >= 2 ? `/patients?search=${encodeURIComponent(query)}` : null)

  if (selected) return <div className="workflow-picker patient-picker" role="group" aria-label="Patient">
    <span className="workflow-search">Patient</span>
    <div className="picked-patient">
      <PatientCell name={selected.name} number={selected.patient_number} />
      <button className="btn btn-quiet" type="button" disabled={disabled} onClick={() => onSelect(null)}>Change</button>
    </div>
  </div>

  return <div className="workflow-picker patient-picker">
    <label className="workflow-search"><span>Patient</span>
      <span className="search-box"><Search size={17} aria-hidden="true" />
        <input type="search" value={term} maxLength={100} placeholder="Patient name or patient ID" autoFocus disabled={disabled}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} />
      </span>
    </label>
    {query.length < 2 ? <p className="workflow-empty">Enter at least 2 characters to find a registered patient.</p>
      : results.error ? <p className="workflow-empty" role="alert">{results.error}</p>
        : !results.data ? <p className="workflow-empty" role="status">Searching patients…</p>
          : !results.data.patients.length ? <p className="workflow-empty" role="status">No registered patients match this search.</p>
            : <ul className="workflow-results" aria-label="Matching patients">{results.data.patients.map((patient) => {
              const blocked = patient.admitted ? 'Already admitted' : patient.pending_request ? 'Has a pending admission request' : ''
              return <li className="workflow-result" key={patient.id}>
                <span className="workflow-item-name"><strong>{patient.name}</strong>
                  <small>{patient.patient_number}{blocked && ` · ${blocked}`}</small></span>
                <button className="btn btn-quiet" type="button" disabled={disabled || Boolean(blocked)}
                  aria-label={`Select ${patient.name}`} onClick={() => onSelect(patient)}>Select</button>
              </li>
            })}</ul>}
  </div>
}

function RequestDialog({ ward, wards, references, onClose, onSaved }) {
  const [patient, setPatient] = useState(null)
  const requestKeys = useRef(new Map())
  const { busy, error, setError, run } = useAction()

  async function save(event) {
    event.preventDefault()
    if (!patient) {
      setError('Select a registered patient for this request.')
      return
    }
    const form = new FormData(event.currentTarget)
    const details = {
      patient_id: patient.id,
      ward_id: Number(form.get('ward_id')),
      physician_id: Number(form.get('physician_id')),
      admission_type_id: Number(form.get('admission_type_id')),
      reason: form.get('reason').trim(),
      remarks: form.get('remarks').trim() || null,
    }
    if (!details.reason) {
      setError('Enter the reason for admission.')
      return
    }

    // A retry of the same details reuses its key, so the server saves the request once.
    const signature = JSON.stringify(details)
    if (!requestKeys.current.has(signature)) requestKeys.current.set(signature, newRequestKey())
    const result = await run(() => api('/admission-requests', {
      method: 'POST', body: { ...details, request_key: requestKeys.current.get(signature) },
    }))
    if (result) onSaved(result.request)
  }

  return <Modal title="New Admission Request" onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <div className="form-grid">
          <PatientPicker selected={patient} disabled={busy} onSelect={(next) => {
            setPatient(next)
            setError('')
          }} />
          <label className="form-field">Ward
            <select className="field-control" name="ward_id" defaultValue={String(ward.id)} required disabled={busy}>
              {wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="form-field">Admission Type
            <select className="field-control" name="admission_type_id" defaultValue="" required disabled={busy}>
              <option value="" disabled>Select an admission type</option>
              {references.admission_types.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="form-field full-width">Admitting Physician
            <select className="field-control" name="physician_id" defaultValue="" required disabled={busy}>
              <option value="" disabled>Select a physician</option>
              {references.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="form-field full-width">Reason for Admission
            <textarea className="field-control" name="reason" maxLength={500} required disabled={busy} />
          </label>
          <label className="form-field full-width">Remarks (optional)
            <textarea className="field-control" name="remarks" maxLength={1000} disabled={busy} />
          </label>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Request'}</button>
      </div>
    </form>
  </Modal>
}

export function AdmissionRequestPage({ ward, wards, onNotice }) {
  const [status, setStatus] = useState('pending')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const [references, setReferences] = useState(null)
  const list = useResource(requestsPath(ward.id, status, search))
  const requests = list.data?.requests
  const filterLabel = requestFilters.find(([key]) => key === status)[1]

  useEffect(() => {
    if (list.data) setReferences({ physicians: list.data.physicians, admission_types: list.data.admission_types })
  }, [list.data])

  function close() {
    setDialog(null)
    list.reload()
  }

  async function cancel(request, reason) {
    const result = await api(`/admission-requests/${request.id}/cancel`, { method: 'POST', body: { reason } })
    close()
    onNotice(`Admission request ${result.request.request_number} was cancelled.`)
  }

  return <>
    <div className="page-heading page-heading-actions">
      <div><h1 className="page-title">Admission Request</h1>
        <p className="page-description">Request inpatient admission for registered patients and follow each request.</p></div>
      <button className="btn btn-primary" type="button" disabled={!references} onClick={() => setDialog({ kind: 'new' })}>
        <Plus size={17} aria-hidden="true" /> New Admission Request
      </button>
    </div>
    <section className="panel" aria-labelledby="request-list-title">
      <div className="panel-header">
        <div><h2 id="request-list-title" className="panel-title">Admission Requests</h2>
          <p className="panel-description">{[ward.name, filterLabel, search && `Search “${search}”`].filter(Boolean).join(' · ')}</p></div>
        <SearchBar label="Search admission requests" placeholder="Patient name, patient ID, or request number" value={search} onSearch={setSearch} />
      </div>
      <div className="module-toolbar">
        <FilterTabs label="Request status" options={requestFilters} value={status} onChange={setStatus} />
      </div>
      {list.error ? <LoadError message={list.error} onRetry={list.reload} />
        : !requests ? <Loading>Loading admission requests…</Loading>
          : !requests.length ? <div className="empty-state"><ClipboardPlus aria-hidden="true" />
            <p>{search ? 'No admission requests match this search.'
              : status ? `No ${filterLabel.toLowerCase()} admission requests in ${ward.name}.` : `No admission requests in ${ward.name}.`}</p>
          </div> : <div className="table-wrap"><table className="patient-table">
            <thead><tr><th scope="col">Patient</th><th scope="col">Request No.</th><th scope="col">Admission Type</th>
              <th scope="col">Admitting Physician</th><th scope="col">Requested</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>{requests.map((request) => <tr key={request.id}>
              <td><PatientCell name={request.patient_name} number={request.patient_number} /></td>
              <td>{request.request_number}</td>
              <td>{request.admission_type}</td>
              <td>{request.physician_name}</td>
              <td>{formatDateTime(request.requested_at)}<span className="patient-meta">by {request.requested_by}</span></td>
              <td><RequestStatus status={request.status} />
                {request.admission_number && <span className="patient-meta">{request.admission_number}{request.bed ? ` · Bed ${request.bed}` : ''}</span>}
              </td>
              <td><div className="patient-actions">
                <button className="btn btn-quiet" type="button" aria-label={`View request ${request.request_number}`}
                  onClick={() => setDialog({ kind: 'details', request })}>View</button>
                {request.status === 'pending' && <button className="btn btn-quiet" type="button"
                  aria-label={`Cancel request ${request.request_number}`} onClick={() => setDialog({ kind: 'cancel', request })}>Cancel</button>}
              </div></td>
            </tr>)}</tbody>
          </table></div>}
      {requests && <TableFooter count={requests.length} noun="request" plural="requests" limited />}
    </section>
    {dialog?.kind === 'new' && <RequestDialog ward={ward} wards={wards} references={references} onClose={close}
      onSaved={(request) => {
        close()
        onNotice(`Admission request ${request.request_number} saved for ${request.patient_name} in ${request.ward_name}.`)
      }} />}
    {dialog?.kind === 'details' && <Modal title="Admission Request" onClose={() => setDialog(null)}>
      <div className="dialog-body"><RequestContext request={dialog.request} /><RequestDetails request={dialog.request} /></div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" onClick={() => setDialog(null)} autoFocus>Close</button>
        {dialog.request.status === 'pending' && <button className="btn btn-primary" type="button"
          onClick={() => setDialog({ kind: 'cancel', request: dialog.request })}>Cancel Request</button>}
      </div>
    </Modal>}
    {dialog?.kind === 'cancel' && <ConfirmDialog title="Cancel Admission Request" context={<RequestContext request={dialog.request} />}
      message="Cancel this admission request? The patient will not be admitted from it."
      reasonLabel="Cancellation reason (optional)" confirmLabel="Cancel Request" busyLabel="Cancelling…" cancelLabel="Keep Request"
      onClose={close} onConfirm={(reason) => cancel(dialog.request, reason)} />}
  </>
}

function AdmitDialog({ request, ward, onClose, onAdmitted, onOpenPatientList }) {
  const beds = useResource(`/wards/${ward.id}/beds`)
  const [admittedDate] = useState(() => manilaInput())
  const [admission, setAdmission] = useState(null)
  const { busy, error, run } = useAction()
  const vacant = beds.data?.beds.filter((bed) => !bed.occupied) ?? []

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const result = await run(() => api(`/admission-requests/${request.id}/admit`, {
      method: 'POST', body: { bed: form.get('bed'), admitted_date: form.get('admitted_date') },
    }))
    if (!result) {
      beds.reload()
      return
    }
    setAdmission(result.admission)
    onAdmitted(result)
  }

  if (admission) return <Modal key="admitted" title="Patient Admitted" onClose={onClose}>
    <div className="dialog-body">
      <AdmissionContext admission={admission} />
      <div className="alert is-success" role="status">Admission {admission.admission_number} saved. Receive the patient from the Patient List to start IP care.</div>
    </div>
    <div className="dialog-footer">
      <button className="btn btn-secondary" type="button" onClick={onClose}>Close</button>
      <button className="btn btn-primary" type="button" onClick={() => onOpenPatientList(READY)} autoFocus>Open Patient List</button>
    </div>
  </Modal>

  return <Modal title="Admit Patient" onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <RequestContext request={request} />
        <RequestDetails request={request} />
        <div className="form-grid">
          <label className="form-field">Bed
            <select className="field-control" name="bed" defaultValue="" required disabled={busy || !beds.data}>
              <option value="" disabled>{!beds.data ? 'Loading beds…' : vacant.length ? 'Select a vacant bed' : 'No vacant beds'}</option>
              {beds.data?.beds.map((bed) => <option key={bed.code} value={bed.code} disabled={bed.occupied}>
                {bed.code}{bed.occupied ? ' (occupied)' : ''}
              </option>)}
            </select>
          </label>
          <label className="form-field">Admission Date
            <input className="field-control" type="datetime-local" name="admitted_date" defaultValue={admittedDate}
              min={manilaInput(request.requested_at)} required disabled={busy} />
            <small>Philippine time</small>
          </label>
        </div>
        {beds.error && <div className="alert" role="alert">{beds.error}</div>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
        <button className="btn btn-primary" type="submit" disabled={busy || !vacant.length}>{busy ? 'Admitting…' : 'Admit Patient'}</button>
      </div>
    </form>
  </Modal>
}

/** One label-and-value cell of the bed patient table. */
function BedField({ label, value, span }) {
  return <td colSpan={span}><span className="bed-field-label">{label}</span><span className="bed-field-value">{value || '—'}</span></td>
}

/** The patient in an occupied bed, opened from the bed board: details in a table of four columns and three rows. */
function BedPatientDialog({ admission, onClose, onOpenPatientList }) {
  return <Modal title={`Bed ${admission.bed}`} onClose={onClose}>
    <div className="dialog-body">
      <AdmissionContext admission={admission} />
      <table className="bed-patient-table">
        <caption className="visually-hidden">Patient details</caption>
        <tbody>
          <tr>
            <BedField label="Patient No." value={admission.patient_number} />
            <BedField label="Admission No." value={admission.admission_number} />
            <BedField label="Consultant" value={admission.consultant} />
            <BedField label="Admitted" value={formatDateTime(admission.admitted_at)} />
          </tr>
          <tr>
            <BedField label="Admission Type" value={admission.admission_type} />
            <BedField label="Sponsor" value={admission.sponsor} />
            <BedField label="Patient Classification" value={admission.patient_classification} />
            <BedField label="Patient Condition" value={admission.patient_condition} />
          </tr>
          <tr><BedField label="Reason for Admission" value={admission.reason_for_admission} span={4} /></tr>
        </tbody>
      </table>
    </div>
    <div className="dialog-footer">
      <button className="btn btn-secondary" type="button" onClick={onClose}>Close</button>
      <button className="btn btn-primary" type="button" onClick={() => onOpenPatientList(admission.status)} autoFocus>Open Patient List</button>
    </div>
  </Modal>
}

export function AdmissionPage({ ward, wards = [], onWard, onNotice, onOpenPatientList }) {
  const [search, setSearch] = useState('')
  const [admitting, setAdmitting] = useState(null)
  const list = useResource(requestsPath(ward.id, 'pending', search))
  const beds = useResource(`/wards/${ward.id}/beds`)
  // The ward's active admissions, to show who is in an occupied bed.
  const occupants = useResource(`/wards/${ward.id}/admissions`)
  const [viewing, setViewing] = useState(null)
  const inBed = new Map((occupants.data?.admissions ?? []).filter((admission) => admission.bed).map((admission) => [admission.bed, admission]))
  const requests = list.data?.requests
  const vacant = beds.data?.beds.filter((bed) => !bed.occupied).length

  function refresh() {
    list.reload()
    beds.reload()
    occupants.reload()
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Admission</h1>
      <p className="page-description">Admit patients with a pending admission request to {ward.name} and assign a vacant bed.</p></div>
    <section className="panel" aria-labelledby="pending-requests-title">
      <div className="panel-header">
        <div><h2 id="pending-requests-title" className="panel-title">Pending Admission Requests</h2>
          <p className="panel-description">{[ward.name, search && `Search “${search}”`].filter(Boolean).join(' · ')}</p></div>
        <SearchBar label="Search pending admission requests" placeholder="Patient name, patient ID, or request number" value={search} onSearch={setSearch} />
      </div>
      {list.error ? <LoadError message={list.error} onRetry={list.reload} />
        : !requests ? <Loading>Loading admission requests…</Loading>
          : !requests.length ? <div className="empty-state"><UserPlus aria-hidden="true" />
            <p>{search ? 'No pending requests match this search.' : `No pending admission requests for ${ward.name}.`}</p>
          </div> : <div className="table-wrap"><table className="patient-table">
            <thead><tr><th scope="col">Patient</th><th scope="col">Request No.</th><th scope="col">Admission Type</th>
              <th scope="col">Admitting Physician</th><th scope="col">Requested</th><th scope="col">Action</th></tr></thead>
            <tbody>{requests.map((request) => <tr key={request.id}>
              <td><PatientCell name={request.patient_name} number={request.patient_number} /></td>
              <td>{request.request_number}</td>
              <td>{request.admission_type}</td>
              <td>{request.physician_name}</td>
              <td>{formatDateTime(request.requested_at)}<span className="patient-meta">by {request.requested_by}</span></td>
              <td><button className="btn btn-secondary" type="button" aria-label={`Admit ${request.patient_name}`}
                onClick={() => setAdmitting(request)}><UserPlus size={15} aria-hidden="true" /> Admit</button></td>
            </tr>)}</tbody>
          </table></div>}
      {requests && <TableFooter count={requests.length} noun="pending request" plural="pending requests" limited />}
    </section>
    <section className="panel" aria-labelledby="bed-board-title">
      <div className="panel-header">
        <div><h2 className="panel-title" id="bed-board-title">Beds</h2>
          <p className="panel-description">{beds.data ? `${vacant} of ${beds.data.beds.length} vacant · ${ward.name}` : ward.name}</p></div>
        {wards.length > 1 && onWard && <label className="ward-field">
          <span className="visually-hidden">Select ward</span>
          <select className="field-control" aria-label="Select ward for beds" value={String(ward.id)} onChange={(event) => onWard(event.target.value)}>
            {wards.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>}
      </div>
      {beds.error ? <LoadError message={beds.error} onRetry={beds.reload} />
        : !beds.data ? <Loading>Loading beds…</Loading>
          : !beds.data.beds.length ? <p className="empty-state">No beds are set up for this ward.</p>
            : <ul className="bed-board" aria-label={`Beds in ${ward.name}`}>{beds.data.beds.map((bed) =>
              <li key={bed.code}>{bed.occupied && inBed.has(bed.code)
                ? <button type="button" className="bed-chip is-occupied" aria-label={`Bed ${bed.code}, occupied by ${inBed.get(bed.code).patient_name}`}
                  onClick={() => setViewing(inBed.get(bed.code))}>
                  <BedSingle size={16} aria-hidden="true" /><strong>{bed.code}</strong><span>Occupied</span>
                </button>
                : <span className={`bed-chip ${bed.occupied ? 'is-occupied' : 'is-vacant'}`}>
                  <BedSingle size={16} aria-hidden="true" /><strong>{bed.code}</strong><span>{bed.occupied ? 'Occupied' : 'Vacant'}</span>
                </span>}</li>)}</ul>}
    </section>
    {viewing && <BedPatientDialog admission={viewing} onClose={() => setViewing(null)} onOpenPatientList={onOpenPatientList} />}
    {admitting && <AdmitDialog request={admitting} ward={ward} onOpenPatientList={onOpenPatientList}
      onClose={() => {
        setAdmitting(null)
        refresh()
      }}
      onAdmitted={({ request, admission }) => {
        refresh()
        onNotice(`${request.patient_name} was admitted to bed ${admission.bed} as ${admission.admission_number}.`)
      }} />}
  </>
}
