import React, { useState } from 'react'
import { ArrowLeftRight, History, Inbox } from 'lucide-react'
import { api } from './api'
import {
  AdmissionContext, ConfirmDialog, IN_CARE, LoadError, Loading, Modal, PatientCell, Pill, RecordDetails, SearchBar, TableFooter,
  admissionsPath, formatDateTime, initials, useAction, useResource,
} from './ui.jsx'

const transferStatuses = {
  pending: ['Pending', 'is-pending'],
  completed: ['Completed', 'is-completed'],
  cancelled: ['Cancelled', 'is-cancelled'],
}

function TransferStatus({ status }) {
  const [label, tone] = transferStatuses[status] ?? [status]
  return <Pill tone={tone}>{label}</Pill>
}

function place(ward, bed) {
  return bed ? `${ward} · Bed ${bed}` : ward
}

function TransferContext({ transfer }) {
  return <div className="context-card">
    <span className="patient-avatar" aria-hidden="true">{initials(transfer.patient_name)}</span>
    <div><strong className="patient-name">{transfer.patient_name}</strong>
      <span className="patient-meta">{transfer.patient_number} · Admission {transfer.admission_number}</span>
      <span className="patient-meta">{place(transfer.from_ward_name, transfer.from_bed)} → {place(transfer.to_ward_name, transfer.to_bed)}</span>
    </div>
    <TransferStatus status={transfer.status} />
  </div>
}

function TransferDialog({ admission, wards, onClose, onSaved }) {
  const { busy, error, setError, run } = useAction()

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const reason = form.get('reason').trim()
    if (!reason) {
      setError('Enter the reason for this transfer.')
      return
    }
    const result = await run(() => api(`/admissions/${admission.id}/transfers`, {
      method: 'POST', body: { to_ward_id: Number(form.get('to_ward_id')), reason },
    }))
    if (result) onSaved(result.transfer)
  }

  return <Modal title="Transfer Patient" onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <AdmissionContext admission={admission} />
        <div className="form-grid">
          <label className="form-field">Current Ward
            <input className="field-control" value={place(admission.ward_name, admission.bed)} readOnly />
          </label>
          <label className="form-field">Transfer To
            <select className="field-control" name="to_ward_id" defaultValue="" required disabled={busy}>
              <option value="" disabled>Select a ward</option>
              {wards.map((entry) => <option key={entry.id} value={entry.id}>
                {entry.name}{entry.id === admission.ward_id ? ' (bed transfer)' : ''}
              </option>)}
            </select>
          </label>
          <label className="form-field full-width">Reason for Transfer
            <textarea className="field-control" name="reason" maxLength={500} required disabled={busy} />
          </label>
          <p className="form-confirmation">The receiving ward assigns the bed when it receives the patient.</p>
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Request Transfer'}</button>
      </div>
    </form>
  </Modal>
}

function ReceiveDialog({ transfer, ward, onClose, onSaved }) {
  const beds = useResource(`/wards/${ward.id}/beds`)
  const { busy, error, run } = useAction()
  const vacant = beds.data?.beds.filter((bed) => !bed.occupied) ?? []

  async function save(event) {
    event.preventDefault()
    const bed = new FormData(event.currentTarget).get('bed')
    const result = await run(() => api(`/transfers/${transfer.id}/accept`, { method: 'POST', body: { bed } }))
    if (result) onSaved(result)
    else beds.reload()
  }

  return <Modal title="Receive Transfer" onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <TransferContext transfer={transfer} />
        <RecordDetails fields={[['Requested', `${formatDateTime(transfer.requested_at)} by ${transfer.requested_by}`]]}
          wide={[['Reason for Transfer', transfer.reason]]} />
        <div className="form-grid">
          <label className="form-field">Bed in {ward.name}
            <select className="field-control" name="bed" defaultValue="" required disabled={busy || !beds.data}>
              <option value="" disabled>{!beds.data ? 'Loading beds…' : vacant.length ? 'Select a vacant bed' : 'No vacant beds'}</option>
              {beds.data?.beds.map((bed) => <option key={bed.code} value={bed.code} disabled={bed.occupied}>
                {bed.code}{bed.occupied ? ' (occupied)' : ''}
              </option>)}
            </select>
          </label>
        </div>
        {beds.error && <div className="alert" role="alert">{beds.error}</div>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
        <button className="btn btn-primary" type="submit" disabled={busy || !vacant.length}>{busy ? 'Receiving…' : 'Receive Patient'}</button>
      </div>
    </form>
  </Modal>
}

export function TransferPage({ ward, onNotice }) {
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const transfers = useResource(`/wards/${ward.id}/transfers`)
  const patients = useResource(admissionsPath(ward.id, IN_CARE, search))
  const incoming = transfers.data?.incoming
  const outgoing = new Map(transfers.data?.outgoing.map((transfer) => [transfer.admission_id, transfer]))
  const admissions = patients.data?.admissions
  const listError = transfers.error || patients.error

  function refresh() {
    transfers.reload()
    patients.reload()
  }

  function close() {
    setDialog(null)
    refresh()
  }

  function finish(message) {
    close()
    onNotice(message)
  }

  async function cancel(transfer, declined) {
    await api(`/transfers/${transfer.id}/cancel`, { method: 'POST' })
    finish(declined ? `The transfer of ${transfer.patient_name} was declined.` : `The transfer request for ${transfer.patient_name} was cancelled.`)
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Transfer</h1>
      <p className="page-description">Transfer patients under IP care to another ward or bed. The receiving ward assigns the bed when it receives the patient.</p></div>
    <section className="panel" aria-labelledby="incoming-transfers-title">
      <div className="panel-header"><div><h2 id="incoming-transfers-title" className="panel-title">Incoming Transfers</h2>
        <p className="panel-description">Patients waiting to be received in {ward.name}.</p></div></div>
      {transfers.error ? <LoadError message={transfers.error} onRetry={transfers.reload} />
        : !incoming ? <Loading>Loading transfers…</Loading>
          : !incoming.length ? <div className="empty-state"><Inbox aria-hidden="true" /><p>No patients are waiting to be received.</p></div>
            : <div className="table-wrap"><table className="patient-table">
              <thead><tr><th scope="col">Patient</th><th scope="col">From</th><th scope="col">Reason</th>
                <th scope="col">Requested</th><th scope="col">Action</th></tr></thead>
              <tbody>{incoming.map((transfer) => <tr key={transfer.id}>
                <td><PatientCell name={transfer.patient_name} number={transfer.patient_number} /></td>
                <td>{place(transfer.from_ward_name, transfer.from_bed)}<span className="patient-meta">Admission {transfer.admission_number}</span></td>
                <td className="text-cell">{transfer.reason}</td>
                <td>{formatDateTime(transfer.requested_at)}<span className="patient-meta">by {transfer.requested_by}</span></td>
                <td><div className="patient-actions">
                  <button className="btn btn-secondary" type="button" aria-label={`Receive ${transfer.patient_name}`}
                    onClick={() => setDialog({ kind: 'receive', transfer })}>Receive</button>
                  <button className="btn btn-quiet" type="button" aria-label={`Decline the transfer of ${transfer.patient_name}`}
                    onClick={() => setDialog({ kind: 'decline', transfer })}>Decline</button>
                </div></td>
              </tr>)}</tbody>
            </table></div>}
      {transfers.data && <TableFooter count={transfers.data.history.length} noun="transfer" plural="transfers" limited />}
    </section>
    <section className="panel" aria-labelledby="transfer-patients-title">
      <div className="panel-header">
        <div><h2 id="transfer-patients-title" className="panel-title">Patients Under IP Care</h2>
          <p className="panel-description">{[ward.name, search && `Search “${search}”`].filter(Boolean).join(' · ')}</p></div>
        <SearchBar label="Search patients under IP care" placeholder="Name, patient ID, admission ID, or bed" value={search} onSearch={setSearch} />
      </div>
      {listError ? <LoadError message={listError} onRetry={refresh} />
        : !admissions || !transfers.data ? <Loading>Loading patients…</Loading>
          : !admissions.length ? <div className="empty-state"><ArrowLeftRight aria-hidden="true" />
            <p>{search ? 'No patients under IP care match this search.' : `No patients are under IP care in ${ward.name}.`}</p>
          </div> : <div className="table-wrap"><table className="patient-table">
            <thead><tr><th scope="col">Patient</th><th scope="col">Admission ID</th><th scope="col">Bed</th>
              <th scope="col">Transfer</th><th scope="col">Action</th></tr></thead>
            <tbody>{admissions.map((admission) => {
              const pending = outgoing.get(admission.id)
              const marked = admission.discharge_status === 'marked'
              return <tr key={admission.id}>
                <td><PatientCell name={admission.patient_name} number={admission.patient_number} /></td>
                <td>{admission.admission_number}</td>
                <td>{admission.bed || '—'}</td>
                <td>{pending ? <><TransferStatus status="pending" /><span className="patient-meta">To {pending.to_ward_name}</span></>
                  : marked ? <span className="patient-meta discharge-status-label">Marked for Discharge</span> : '—'}</td>
                <td>{pending ? <button className="btn btn-quiet" type="button" aria-label={`Cancel the transfer of ${admission.patient_name}`}
                  onClick={() => setDialog({ kind: 'cancel', transfer: pending })}>Cancel Transfer</button>
                  : !marked && <button className="btn btn-secondary" type="button" aria-label={`Transfer ${admission.patient_name}`}
                    onClick={() => setDialog({ kind: 'transfer', admission })}><ArrowLeftRight size={15} aria-hidden="true" /> Transfer</button>}
                </td>
              </tr>
            })}</tbody>
          </table></div>}
      {admissions && transfers.data && <TableFooter count={admissions.length} noun="patient" plural="patients" />}
    </section>
    <section className="panel" aria-labelledby="transfer-history-title">
      <div className="panel-header"><div><h2 id="transfer-history-title" className="panel-title">Recent Transfers</h2>
        <p className="panel-description">The latest completed and cancelled transfers to or from {ward.name}.</p></div></div>
      {transfers.error ? <LoadError message={transfers.error} onRetry={transfers.reload} />
        : !transfers.data ? <Loading>Loading transfers…</Loading>
          : !transfers.data.history.length ? <div className="empty-state"><History aria-hidden="true" /><p>No completed or cancelled transfers yet.</p></div>
            : <div className="table-wrap"><table className="patient-table">
              <thead><tr><th scope="col">Patient</th><th scope="col">Transfer</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead>
              <tbody>{transfers.data.history.map((transfer) => <tr key={transfer.id}>
                <td><PatientCell name={transfer.patient_name} number={transfer.patient_number} /></td>
                <td>{place(transfer.from_ward_name, transfer.from_bed)} → {place(transfer.to_ward_name, transfer.to_bed)}</td>
                <td><TransferStatus status={transfer.status} /></td>
                <td>{transfer.status === 'completed'
                  ? <>{formatDateTime(transfer.completed_at)}<span className="patient-meta">Received by {transfer.completed_by}</span></>
                  : <>{formatDateTime(transfer.cancelled_at)}<span className="patient-meta">Cancelled by {transfer.cancelled_by}</span></>}</td>
              </tr>)}</tbody>
            </table></div>}
      {transfers.data && <TableFooter count={transfers.data.history.length} noun="transfer" plural="transfers" limited />}
    </section>
    {dialog?.kind === 'transfer' && <TransferDialog admission={dialog.admission} wards={transfers.data.wards} onClose={close}
      onSaved={(transfer) => finish(`Transfer of ${transfer.patient_name} to ${transfer.to_ward_name} requested.`)} />}
    {dialog?.kind === 'receive' && <ReceiveDialog transfer={dialog.transfer} ward={ward} onClose={close}
      onSaved={({ transfer }) => finish(`${transfer.patient_name} was received in ${transfer.to_ward_name}, bed ${transfer.to_bed}.`)} />}
    {dialog?.kind === 'decline' && <ConfirmDialog title="Decline Transfer" context={<TransferContext transfer={dialog.transfer} />}
      message={`Decline this transfer? The patient stays in ${dialog.transfer.from_ward_name}.`}
      confirmLabel="Decline Transfer" busyLabel="Declining…" cancelLabel="Keep Transfer" onClose={close}
      onConfirm={() => cancel(dialog.transfer, true)} />}
    {dialog?.kind === 'cancel' && <ConfirmDialog title="Cancel Transfer" context={<TransferContext transfer={dialog.transfer} />}
      message={`Cancel the request to transfer this patient to ${dialog.transfer.to_ward_name}?`}
      confirmLabel="Cancel Transfer" busyLabel="Cancelling…" cancelLabel="Keep Transfer" onClose={close}
      onConfirm={() => cancel(dialog.transfer, false)} />}
  </>
}
