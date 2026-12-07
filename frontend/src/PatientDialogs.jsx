import React, { useId, useState } from 'react'
import { api } from './api'
import {
  IN_CARE, LoadError, Loading, Modal, READY, RecordDetails, formatDate, formatDateTime, manilaInput, newRequestKey, printSheet,
  statusLabels, useAction, useResource, visitLabel, wardBed,
} from './ui.jsx'

const paymentTypes = { default: 'Default' }
const billingTypes = { post_billing: 'Default ( Post-Billing )' }
export const orderTypeLabels = { diagnostic: 'Diagnostic Tests', drug: 'Pharmacy', supply: 'Medical Supplies' }

/** The status NHIMS shows for an admission: an admission under IP care that is marked for discharge shows that stage. */
export function statusText(admission) {
  if (admission.status === IN_CARE && admission.discharge_status === 'marked') return 'Marked for Discharge'
  return statusLabels[admission.status] ?? admission.status
}

/** Patient lines at the top of the Receive Patient and discharge popups: name and sex, as in "TUMOLVA, MALE". */
export function PatientBanner({ admission, showVisit = false }) {
  return <div className="patient-banner">
    <strong className="patient-banner-name">{admission.patient_name}{admission.sex ? `, ${admission.sex}` : ''}</strong>
    <span>{admission.patient_number}</span>
    <span>{admission.admission_number}, {statusText(admission)}</span>
    <span className="patient-banner-location">{wardBed(admission)}</span>
    {showVisit && <span>Visit No: <b>{visitLabel(admission.visit_number)}</b></span>}
  </div>
}

const printedBy = (staffName) => `Printed ${formatDateTime(new Date())} by ${staffName}.`

export function printFaceSheet(admission, staffName) {
  return printSheet({
    title: 'Admission Face Sheet',
    sections: [
      { heading: 'Patient', fields: [['Name', admission.patient_name], ['Patient No', admission.patient_number]] },
      {
        heading: 'Admission',
        fields: [
          ['Admission No', admission.admission_number], ['Visit No', visitLabel(admission.visit_number)],
          ['Status', statusText(admission)], ['Admission Date', formatDateTime(admission.admitted_at)],
          ['Admission Type', admission.admission_type], ['Ward / Bed', wardBed(admission)],
          ['Consultant', admission.consultant], ['Reason for Admission', admission.reason_for_admission],
        ],
      },
      {
        heading: 'Receipt',
        fields: [
          ['Received Date', admission.received_at ? formatDateTime(admission.received_date || admission.received_at) : 'Not received yet'],
          ['Received By', admission.received_by],
          ['Payment Type', paymentTypes[admission.payment_type] ?? admission.payment_type],
          ['Billing Type', billingTypes[admission.billing_type] ?? admission.billing_type],
        ],
      },
    ],
    footer: printedBy(staffName),
  })
}

export function printWristBand(admission) {
  return printSheet({
    title: admission.patient_name,
    subtitle: 'IP/Wards',
    variant: 'band',
    sections: [{
      fields: [
        ['Patient No', admission.patient_number], ['Admission No', admission.admission_number], ['Ward / Bed', wardBed(admission)],
        ['Admitted', formatDateTime(admission.admitted_at)], ['Consultant', admission.consultant],
      ],
    }],
  })
}

export function printVisitorPass(admission, staffName) {
  return printSheet({
    title: 'Visitor Pass',
    variant: 'pass',
    sections: [{
      fields: [
        ['Patient', admission.patient_name], ['Ward / Bed', wardBed(admission)], ['Admission No', admission.admission_number],
        ['Visit No', visitLabel(admission.visit_number)], ['Issued', formatDateTime(new Date())], ['Issued By', staffName],
      ],
    }],
  })
}

function DialogClose({ onClose }) {
  return <div className="dialog-footer nhims-actions">
    <button className="btn btn-secondary" type="button" onClick={onClose} autoFocus>Close</button>
  </div>
}

/** Administrator → Receive Patient. Save moves the admission from Ready for Admission to Under IP Care. */
export function ReceivePatientDialog({ admission, staffName, onClose, onReceived, onStale, onPrintBlocked }) {
  const { busy, error, run } = useAction()
  const [current, setCurrent] = useState(admission)
  const [saved, setSaved] = useState(false)
  const [receivedDate, setReceivedDate] = useState(() => manilaInput())
  const received = current.status !== READY

  async function save(event) {
    event.preventDefault()
    const result = await run(async () => {
      try {
        return await api(`/admissions/${admission.id}/receive`, {
          method: 'POST', body: { payment_type: 'default', received_date: receivedDate, billing_type: 'post_billing' },
        })
      } catch (failure) {
        if (failure.status === 409) onStale()
        throw failure
      }
    })
    if (!result) return
    setCurrent(result.admission)
    setSaved(true)
    onReceived(result.admission)
  }

  return <Modal title="Receive Patient" onClose={onClose} busy={busy} className="dialog-nhims">
    <form onSubmit={save}>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={current} showVisit />
        {saved && <div className="alert is-success" role="status">Patient received. The status is now Under IP Care.</div>}
        <div className="receive-fields">
          <label className="form-field">Payment Type
            <select className="field-control" value="default" disabled={received || busy} onChange={() => {}}>
              <option value="default">{paymentTypes.default}</option>
            </select>
          </label>
          <label className="form-field">Received Date
            {received
              ? <input className="field-control" type="datetime-local" readOnly value={manilaInput(current.received_date || current.received_at)} />
              : <input className="field-control" type="datetime-local" required disabled={busy} value={receivedDate}
                min={manilaInput(admission.admitted_at)} max={manilaInput(Date.now() + 5 * 60_000)}
                onChange={(event) => setReceivedDate(event.target.value)} />}
            <small>Philippine time</small>
          </label>
        </div>
        <fieldset className="billing-type">
          <legend>Billing Type</legend>
          <label><input type="radio" name="billing_type" value="post_billing" defaultChecked disabled={received || busy} /> {billingTypes.post_billing}</label>
        </fieldset>
        {received && current.received_at && <p className="dialog-note">Received {formatDateTime(current.received_date || current.received_at)}
          {current.received_by ? ` by ${current.received_by}` : ''}.</p>}
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer nhims-actions">
        <button className="btn btn-primary" type="submit" disabled={busy || received}>{busy ? 'Saving…' : 'Save'}</button>
        <button className="btn btn-secondary" type="button" disabled={busy}
          onClick={() => printVisitorPass(current, staffName) || onPrintBlocked()}>Visitor Pass</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </form>
  </Modal>
}

/** Clinical → Discharge. Saves the consultant & remarks and immediately completes the discharge. */
export function AdviceDischargeDialog({ admission, onClose, onChanged, onDischarged }) {
  const resource = useResource(`/admissions/${admission.id}/discharge`)
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(null)
  const data = saved ?? resource.data
  const record = data?.discharge

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const result = await run(() => api(`/admissions/${admission.id}/discharge/advice`, {
      method: 'POST',
      body: {
        advice_consultant_id: Number(form.get('advice_consultant_id')),
        observation: form.get('observation').trim() || null,
        discharge_now: true,
      },
    }))
    if (!result) return
    setSaved(result)
    if (onDischarged) {
      onDischarged(result.admission)
    } else {
      onChanged(result.admission, `${result.admission.patient_name} has been discharged.`)
    }
  }

  let content
  if (!data) {
    content = resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading discharge details…</Loading>
  } else if (data.admission.status === 'discharged') {
    content = <>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={data.admission} />
        {saved && <div className="alert is-success" role="status">Patient has been discharged.</div>}
        <RecordDetails fields={[
          ['Discharge Consultant', record?.advice_consultant_name],
          ['Discharged', record?.discharged_at ? `${formatDateTime(record.discharged_at)} by ${record.discharged_by}` : '—'],
        ]} wide={[['Remarks', record?.observation]]} />
      </div>
      <DialogClose onClose={onClose} />
    </>
  } else if (data.admission.status !== IN_CARE) {
    content = <>
      <div className="dialog-body dialog-stack"><PatientBanner admission={data.admission} />
        <p>Receive this patient before recording discharge.</p></div>
      <DialogClose onClose={onClose} />
    </>
  } else {
    content = <form onSubmit={save}>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={data.admission} />
        <label className="form-field">Please Select Discharge Consultant!
          <select className="field-control" name="advice_consultant_id" required
            defaultValue={record?.advice_consultant_id ? String(record.advice_consultant_id) : ''} disabled={busy}>
            <option value="" disabled>-- Select --</option>
            {data.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="form-field">Remarks
          <textarea className="field-control" name="observation" maxLength={1000}
            defaultValue={record?.observation ?? ''} disabled={busy} />
        </label>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer nhims-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Discharging…' : 'Discharge'}</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </form>
  }

  return <Modal title="Discharge" onClose={onClose} busy={busy} className="dialog-nhims">{content}</Modal>
}

function itemSummary(item) {
  // A drug shows its item, such as Paracetamol 500 mg Tablet, since a generic can be ordered as several items.
  const name = item.item_name || item.name
  return item.type === 'diagnostic' || !item.quantity ? name : `${name} · ${item.quantity} ${item.unit}`
}

function PendingSection({ title, empty, orders, loadError }) {
  const items = orders.flatMap((order) => order.items.map((item) => ({ ...item, type: order.type, key: `${order.id}:${item.catalog_item_id}`, at: order.created_at })))
  return <section className="pending-section">
    <h3>{title}</h3>
    {loadError ? <p>Orders could not be loaded.</p> : !items.length ? <p>{empty}</p>
      : <ul>{items.map((item) => <li key={item.key}>{itemSummary(item)} <span>· {formatDateTime(item.at)}</span></li>)}</ul>}
  </section>
}

/** Clinical → Mark for Discharge, available after the discharge advice is saved. */
export function MarkForDischargeDialog({ admission, onClose, onChanged }) {
  const resource = useResource(`/admissions/${admission.id}/discharge`)
  const orders = useResource(`/admissions/${admission.id}/orders`)
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(null)
  const [expected, setExpected] = useState(() => manilaInput())
  const philHealthNote = useId()
  const data = saved ?? resource.data
  const record = data?.discharge

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = {
      consulting_doctor_id: Number(form.get('consulting_doctor_id')),
      discharge_type_id: Number(form.get('discharge_type_id')),
      expected_discharge_date: expected,
      philhealth_confirmed: form.get('philhealth_confirmed') === 'on',
    }
    const result = await run(async () => {
      try {
        return await api(`/admissions/${admission.id}/discharge/mark`, { method: 'POST', body })
      } catch (failure) {
        if (failure.status === 409) {
          const latest = await api(`/admissions/${admission.id}/discharge`).catch(() => null)
          if (latest?.discharge?.marked_at) return { ...latest, alreadyMarked: true }
        }
        throw failure
      }
    })
    if (!result) return
    setSaved(result)
    onChanged(result.admission, result.alreadyMarked
      ? `${result.admission.patient_name} was already marked for discharge.`
      : `${result.admission.patient_name} is marked for discharge.`)
  }

  const allOrders = orders.data?.orders ?? []
  const pending = <div className="pending-grid">
    <PendingSection title="Pending ServiceOrders" empty="No Pending Service Orders" loadError={Boolean(orders.error)}
      orders={allOrders.filter((order) => order.type === 'diagnostic')} />
    <PendingSection title="Pending Pharmacy Orders" empty="No Pending Drug Orders" loadError={Boolean(orders.error)}
      orders={allOrders.filter((order) => order.type !== 'diagnostic')} />
    <PendingSection title="Pending Pharmacy Return Requests" empty="No Pending Drug Return Requests" orders={[]} />
    <PendingSection title="Pending BloodComponent Requests" empty="No Pending BloodComponent Requests" orders={[]} />
    <PendingSection title="Pending OT Requests" empty="No Pending OT Requests" orders={[]} />
  </div>

  let content
  if (!data) {
    content = resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading discharge details…</Loading>
  } else if (record?.marked_at) {
    content = <>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={data.admission} />
        {saved && <div className="alert is-success" role="status">{saved.alreadyMarked
          ? 'This admission was already marked for discharge.' : 'Marked for discharge. Complete the discharge in the Discharge module.'}</div>}
        <RecordDetails fields={[
          ['Consulting Doctor', record.consulting_doctor_name],
          ['Discharge Type', record.discharge_type_name],
          ['Expected Date of Discharge', record.expected_discharge_date && formatDateTime(record.expected_discharge_date)],
          ['PhilHealth fields confirmed', record.philhealth_confirmed ? 'Yes' : 'No'],
          ['Marked', `${formatDateTime(record.marked_at)} by ${record.marked_by}`],
        ]} />
      </div>
      <DialogClose onClose={onClose} />
    </>
  } else if (data.admission.status !== IN_CARE || !record?.advised_at) {
    content = <>
      <div className="dialog-body dialog-stack"><PatientBanner admission={data.admission} />
        <p>{data.admission.status !== IN_CARE ? 'Receive this patient before marking for discharge.' : 'Save the discharge advice first.'}</p></div>
      <DialogClose onClose={onClose} />
    </>
  } else {
    content = <form onSubmit={save}>
      <div className="dialog-body dialog-stack">
        <PatientBanner admission={data.admission} />
        <div className="mark-fields">
          <label className="form-field"><span>Consulting Doctor<span className="required-mark" aria-hidden="true">*</span></span>
            <select className="field-control" name="consulting_doctor_id" required defaultValue="" disabled={busy}>
              <option value="" disabled>-- Select --</option>
              {data.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>Discharge Type<span className="required-mark" aria-hidden="true">*</span></span>
            <select className="field-control" name="discharge_type_id" required defaultValue="" disabled={busy}>
              <option value="" disabled>-- Select --</option>
              {data.discharge_types.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>Expected Date of Discharge<span className="required-mark" aria-hidden="true">*</span></span>
            <input className="field-control" type="datetime-local" required disabled={busy} value={expected}
              min={manilaInput(data.admission.admitted_at)} onChange={(event) => setExpected(event.target.value)} />
            <small>Philippine time</small>
          </label>
        </div>
        {pending}
        <div className="philhealth-confirm">
          <p id={philHealthNote}>Please confirm that all mandatory PhilHealth fields — Assessment, ICD, and RVS — have been validated and
            completed before patient discharge. Missing information may prevent claim submission.</p>
          <label><input type="checkbox" name="philhealth_confirmed" required disabled={busy} aria-describedby={philHealthNote} /> Confirmed</label>
        </div>
        <p className="mark-question">Do you want to mark for discharge <strong>{data.admission.patient_name}</strong>?</p>
        {error && <div className="alert" role="alert">{error}</div>}
      </div>
      <div className="dialog-footer nhims-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Yes'}</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>No</button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </form>
  }

  return <Modal title="Mark for discharge" onClose={onClose} busy={busy} className="dialog-nhims dialog-wide">{content}</Modal>
}

const blank = (value) => value === undefined || value === null || value === ''

/** Columns of each order type, as on the order entry screen. */
export const orderColumns = {
  diagnostic: [
    ['Service Name', (item) => item.name], ['Code', (item) => item.code], ['Department', (item) => item.department],
    ['Service Center', (item) => item.service_center],
  ],
  drug: [
    ['Generic Name', (item) => item.name], ['Item Name', (item) => item.item_name], ['Route', (item) => item.route],
    ['Frequency', (item) => item.frequency], ['Dose', (item) => item.dose],
    ['Intake Qty', (item) => item.intake_quantity], ['Start Date', (item) => item.start_at && formatDateTime(item.start_at)],
    ['No.Days', (item) => item.days], ['Total Qty', (item) => `${item.quantity} ${item.unit}`], ['Priority', (item) => item.priority],
    ['Drug Instruction', (item) => item.instructions], ['Store', (item) => item.store], ['Remarks', (item) => item.remarks],
    ['Discharge Medication', (item) => (item.discharge_medication ? 'Yes' : 'No')],
  ],
  supply: [
    ['Material Name', (item) => item.name], ['Qty', (item) => `${item.quantity} ${item.unit}`], ['Store', (item) => item.store],
    ['Effective From', (item) => item.start_at && formatDate(item.start_at)],
  ],
}

function OrderRecord({ order }) {
  const columns = orderColumns[order.type] ?? orderColumns.diagnostic
  return <section className="order-record" aria-label={`${orderTypeLabels[order.type] ?? order.type} order, ${formatDateTime(order.created_at)}`}>
    <header>
      <strong>{orderTypeLabels[order.type] ?? order.type}</strong>
      <span>{formatDateTime(order.created_at)} · Ordered by {order.created_by}
        {order.consulting_doctor ? ` · Consulting Doctor: ${order.consulting_doctor}` : ''}</span>
    </header>
    {order.remarks && <p className="order-remarks">Remarks: {order.remarks}</p>}
    <div className="table-wrap"><table className="cpoe-grid is-readonly">
      <thead><tr>{columns.map(([label]) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{order.items.map((item) => <tr key={item.catalog_item_id}>
        {columns.map(([label, value]) => { const shown = value(item); return <td key={label}>{blank(shown) ? '—' : shown}</td> })}
      </tr>)}</tbody>
    </table></div>
  </section>
}

/**
 * Saved orders of an admission: Clinical → Service and Drug Orders List, or Previous Orders on one order tab.
 * Pass orders when they are already loaded.
 */
export function OrdersListDialog({ admission, title = 'Service and Drug Orders List', types, orders: loaded, onClose }) {
  const resource = useResource(loaded ? null : `/admissions/${admission.id}/orders`)
  const all = loaded ?? resource.data?.orders
  const orders = all?.filter((order) => !types || types.includes(order.type))

  return <Modal title={title} onClose={onClose} className="dialog-nhims dialog-wide">
    <div className="dialog-body dialog-stack">
      <PatientBanner admission={resource.data?.admission ?? admission} />
      {!orders ? (resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading orders…</Loading>)
        : !orders.length ? <p className="dialog-note">No orders saved for this admission.</p>
          : orders.map((order) => <OrderRecord key={order.id} order={order} />)}
    </div>
    <DialogClose onClose={onClose} />
  </Modal>
}

/**
 * The doctor's instructions to the ward nurses for one admission, newest first, and while the patient is
 * under IP care the form to add one. Returns the content and the id of the form a Save button submits.
 */
function useNursingAdvice(admission, defaultPhysicianId) {
  const resource = useResource(`/admissions/${admission.id}/nursing-advice`)
  const { busy, error, run } = useAction()
  const formId = useId()
  // The same key is sent again if a save is retried, so a lost response cannot save the advice twice.
  const [requestKey, setRequestKey] = useState(newRequestKey)
  const [physicianId, setPhysicianId] = useState(defaultPhysicianId)
  const [advice, setAdvice] = useState('')
  const [saved, setSaved] = useState(false)
  const data = resource.data
  const current = data?.admission ?? admission
  const canAdvise = Boolean(data) && current.status === IN_CARE

  async function save(event) {
    event.preventDefault()
    setSaved(false)
    const result = await run(async () => {
      try {
        return await api(`/admissions/${admission.id}/nursing-advice`, {
          method: 'POST', body: { request_key: requestKey, physician_id: Number(physicianId), advice: advice.trim() },
        })
      } catch (failure) {
        if (failure.status === 409) resource.reload()
        throw failure
      }
    })
    if (!result) return
    setAdvice('')
    setRequestKey(newRequestKey())
    setSaved(true)
    resource.reload()
  }

  let content
  if (!data) {
    content = resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading nursing advice…</Loading>
  } else {
    const dischargeRemarks = data.discharge_remarks
    const admissionRemarks = current.admission_remarks?.trim()
    content = <>
      {dischargeRemarks && <div className="advice-remarks-card">
        <div className="advice-remarks-head">
          <strong>Discharge Remarks</strong>
          <span>{[dischargeRemarks.consultant, dischargeRemarks.recorded_at && formatDateTime(dischargeRemarks.recorded_at), dischargeRemarks.recorded_by && `by ${dischargeRemarks.recorded_by}`].filter(Boolean).join(' · ')}</span>
        </div>
        <p className="advice-text">{dischargeRemarks.remarks}</p>
      </div>}
      {admissionRemarks && <div className="advice-remarks-card is-admission">
        <div className="advice-remarks-head"><strong>Admission Remarks</strong></div>
        <p className="advice-text">{admissionRemarks}</p>
      </div>}
      {!data.advices.length ? (!dischargeRemarks && !admissionRemarks && <p className="dialog-note">No nursing advice for this admission.</p>)
        : <div className="table-wrap"><table className="cpoe-grid is-readonly">
          <thead><tr><th scope="col">Date</th><th scope="col">Advice</th><th scope="col">Consultant</th><th scope="col">Entered By</th></tr></thead>
          <tbody>{data.advices.map((item) => <tr key={item.id}>
            <td className="nowrap">{formatDateTime(item.created_at)}</td><td className="advice-text">{item.advice}</td>
            <td>{item.physician}</td><td>{item.created_by}</td>
          </tr>)}</tbody>
        </table></div>}
      {canAdvise ? <form id={formId} className="advice-form" onSubmit={save}>
        <h3>Add Nursing Advice</h3>
        <label className="form-field"><span>Consultant<span className="required-mark" aria-hidden="true">*</span></span>
          <select className="field-control" required value={physicianId} disabled={busy} onChange={(event) => setPhysicianId(event.target.value)}>
            <option value="" disabled>-- Select --</option>
            {data.physicians.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="form-field"><span>Advice<span className="required-mark" aria-hidden="true">*</span></span>
          <textarea className="field-control" required maxLength={1000} value={advice} disabled={busy}
            onChange={(event) => setAdvice(event.target.value)} />
        </label>
      </form> : <p className="dialog-note">{current.status === READY
        ? 'Receive this patient before adding nursing advice.' : 'This patient has been discharged. Nursing advice can no longer be added.'}</p>}
      {saved && <div className="alert is-success" role="status">Nursing advice saved.</div>}
      {error && <div className="alert" role="alert">{error}</div>}
    </>
  }

  return { busy, canAdvise, content, current, formId }
}

/** Nursing Advice icon on the Patient List. */
export function NursingAdviceDialog({ admission, onClose }) {
  const { busy, canAdvise, content, current, formId } = useNursingAdvice(admission,
    admission.consultant_id ? String(admission.consultant_id) : '')

  return <Modal title="Nursing Advice" onClose={onClose} busy={busy} className="dialog-nhims dialog-wide">
    <div className="dialog-body dialog-stack">
      <PatientBanner admission={current} />
      {content}
    </div>
    <div className="dialog-footer nhims-actions">
      {canAdvise && <button className="btn btn-primary" type="submit" form={formId} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={onClose} autoFocus={!canAdvise}>Close</button>
    </div>
  </Modal>
}

/** The Nursing Advice tab of the order entry screen. New advice starts with the order's Consulting Doctor. */
export function NursingAdvicePanel({ admission, physicianId }) {
  const { busy, canAdvise, content, formId } = useNursingAdvice(admission, physicianId)
  return <div className="advice-panel">
    {content}
    {canAdvise && <div className="advice-actions">
      <button className="btn btn-primary" type="submit" form={formId} disabled={busy}>{busy ? 'Saving…' : 'Save Nursing Advice'}</button>
    </div>}
  </div>
}

/** LAB and RAD icons on the Patient List: the admission's laboratory or radiology services. */
export function ServiceOrdersDialog({ admission, department, onClose }) {
  const resource = useResource(`/admissions/${admission.id}/orders`)
  const items = (resource.data?.orders ?? []).filter((order) => order.type === 'diagnostic')
    .flatMap((order) => order.items.filter((item) => item.department === department).map((item) => ({ ...item, order })))
  const title = department === 'Laboratory' ? 'Laboratory Orders' : 'Radiology Orders'

  return <Modal title={title} onClose={onClose} className="dialog-nhims dialog-wide">
    <div className="dialog-body dialog-stack">
      <PatientBanner admission={resource.data?.admission ?? admission} />
      {!resource.data ? (resource.error ? <LoadError message={resource.error} onRetry={resource.reload} /> : <Loading>Loading orders…</Loading>)
        : !items.length ? <p className="dialog-note">No {department.toLowerCase()} orders for this admission.</p>
          : <div className="table-wrap"><table className="cpoe-grid is-readonly">
            <thead><tr><th scope="col">Service Name</th><th scope="col">Service Center</th><th scope="col">Ordered</th>
              <th scope="col">Ordered By</th><th scope="col">Consulting Doctor</th></tr></thead>
            <tbody>{items.map((item) => <tr key={`${item.order.id}:${item.catalog_item_id}`}>
              <td>{item.name}</td><td>{item.service_center ?? '—'}</td><td>{formatDateTime(item.order.created_at)}</td>
              <td>{item.order.created_by}</td><td>{item.order.consulting_doctor ?? '—'}</td>
            </tr>)}</tbody>
          </table></div>}
    </div>
    <DialogClose onClose={onClose} />
  </Modal>
}
