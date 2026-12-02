import React, { useEffect, useState } from 'react'
import { ArrowLeft, Check, ClipboardList, ClipboardPenLine, DoorOpen } from 'lucide-react'
import { api } from './api'

function DischargeDialog({ action, data, onClose, onSaved, Modal, AdmissionContext }) {
  const marking = action === 'mark'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = marking ? {
      consulting_doctor_id: Number(form.get('consulting_doctor_id')),
      discharge_type_id: Number(form.get('discharge_type_id')),
    } : undefined

    setBusy(true)
    setError('')
    try {
      const result = await api(`/admissions/${data.admission.id}/discharge/${action}`, { method: 'POST', body })
      onSaved(result, marking ? 'Admission marked for discharge.' : 'Discharge advice saved.')
    } catch (failure) {
      if (marking && failure.status === 409) {
        const latest = await api(`/admissions/${data.admission.id}/discharge`).catch(() => null)
        if (latest?.discharge?.marked_at) {
          onSaved(latest, 'This admission was already marked for discharge.')
          return
        }
      }
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={marking ? 'Mark for Discharge' : 'Discharge Advice'} onClose={onClose} busy={busy}>
    <form onSubmit={save}>
      <div className="dialog-body">
        <AdmissionContext admission={data.admission} />
        {marking ? <div className="form-grid">
          <label className="form-field">Consulting doctor
            <select className="field-control" name="consulting_doctor_id" defaultValue="" required disabled={busy}>
              <option value="" disabled>Select a doctor</option>
              {data.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="form-field">Discharge type
            <select className="field-control" name="discharge_type_id" defaultValue="" required disabled={busy}>
              <option value="" disabled>Select a discharge type</option>
              {data.discharge_types.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div> : <p>Confirm discharge advice for this admission. Once saved, you can mark the patient for discharge.</p>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer">
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : marking ? 'Confirm marking' : 'Save advice'}</button>
      </div>
    </form>
  </Modal>
}

export default function Discharge({ admission, onBack, onOpenOrders, onChanged, onNotice, Modal, AdmissionContext, formatDateTime }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [action, setAction] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api(`/admissions/${admission.id}/discharge`, { signal: controller.signal }).then(setData).catch((failure) => {
      if (failure.name !== 'AbortError') setError(failure.message)
    })
    return () => controller.abort()
  }, [admission.id, reload])

  function saved(result, message) {
    setData(result)
    setAction('')
    onChanged(result.admission)
    onNotice(message)
  }

  const record = data?.discharge
  const advised = Boolean(record?.advised_at)
  const marked = Boolean(record?.marked_at)
  const canMark = data?.physicians.length > 0 && data?.discharge_types.length > 0

  return <>
    <button className="btn btn-quiet back-link" type="button" onClick={onBack}><ArrowLeft size={17} /> Back to Patient List</button>
    <div className="page-heading page-heading-actions">
      <div><h1 className="page-title">Discharge</h1><p className="page-description">Record advice and mark this admission for discharge.</p></div>
      <button className="btn btn-secondary" type="button" onClick={onOpenOrders}><ClipboardList size={17} /> Clinical Orders</button>
    </div>
    <AdmissionContext admission={data?.admission || admission} />
    {error ? <div className="empty-state"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={() => setReload((value) => value + 1)}>Retry</button></div>
      : !data ? <p className="empty-state" role="status">Loading discharge details…</p>
        : <section className="panel discharge-panel" aria-labelledby="discharge-workflow-title">
          <div className="panel-header">
            <h2 className="panel-title" id="discharge-workflow-title">Discharge workflow</h2>
            <span className={`status-pill ${marked ? 'is-completed' : advised ? 'is-pending' : ''}`}>
              {marked ? 'Marked for Discharge' : advised ? 'Discharge advised' : 'Pending advice'}
            </span>
          </div>
          <ol className="discharge-steps">
            <li className="discharge-step">
              <span className={`stat-icon ${advised ? 'is-care' : ''}`} aria-hidden="true">{advised ? <Check /> : <ClipboardPenLine />}</span>
              <div className="discharge-step-copy">
                <h3>Discharge advice</h3>
                <p>{advised ? `Recorded ${formatDateTime(record.advised_at)} by ${record.advised_by}.` : 'Record the advice for this admission.'}</p>
              </div>
              {!advised && <button className="btn btn-primary" type="button" onClick={() => setAction('advice')}>Advice Discharge</button>}
            </li>
            <li className="discharge-step">
              <span className={`stat-icon ${marked ? 'is-care' : ''}`} aria-hidden="true">{marked ? <Check /> : <DoorOpen />}</span>
              <div className="discharge-step-copy">
                <h3>Marking for discharge</h3>
                <p>{marked ? `Marked ${formatDateTime(record.marked_at)} by ${record.marked_by}.`
                  : !advised ? 'Available after discharge advice is saved.'
                    : canMark ? 'Select a consulting doctor and discharge type.' : 'A consulting doctor and discharge type must be available to continue.'}</p>
                {marked && <dl className="discharge-details">
                  <div><dt>Consulting doctor</dt><dd>{record.consulting_doctor_name}</dd></div>
                  <div><dt>Discharge type</dt><dd>{record.discharge_type_name}</dd></div>
                </dl>}
              </div>
              {advised && !marked && <button className="btn btn-primary" type="button" disabled={!canMark} onClick={() => setAction('mark')}>Mark for Discharge</button>}
            </li>
          </ol>
        </section>}
    {action && <DischargeDialog action={action} data={data} onClose={() => setAction('')} onSaved={saved} Modal={Modal} AdmissionContext={AdmissionContext} />}
  </>
}
