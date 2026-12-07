<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Query\JoinClause;

class Admission extends Model
{
    public const READY = 'ready_for_admission';

    public const UNDER_CARE = 'under_ip_care';

    public const DISCHARGED = 'discharged';

    /** Statuses of an admission that still holds a bed. */
    public const ACTIVE = [self::READY, self::UNDER_CARE];

    /** List filter for admissions under IP care that are marked for discharge. */
    public const MARKED_FOR_DISCHARGE = 'marked_for_discharge';

    public const DEFAULT_PAYMENT_TYPE = 'default';

    public const DEFAULT_BILLING_TYPE = 'post_billing';

    protected function casts(): array
    {
        return [
            'admitted_at' => 'immutable_datetime',
            'received_at' => 'immutable_datetime',
            'received_date' => 'immutable_datetime',
            'discharge_date' => 'immutable_datetime',
            'consultant_id' => 'integer',
            'visit_number' => 'integer',
            'balance_amount' => 'decimal:2',
            'weight_kg' => 'decimal:2',
            'waiver_flag' => 'boolean',
        ];
    }

    public static function details(): Builder
    {
        return self::query()
            ->join('patients', 'patients.id', '=', 'admissions.patient_id')
            ->join('wards', 'wards.id', '=', 'admissions.ward_id')
            ->leftJoin('admission_events as receipt', function (JoinClause $join): void {
                $join->on('receipt.admission_id', '=', 'admissions.id')->where('receipt.event', 'received');
            })
            ->leftJoin('users as receivers', 'receivers.id', '=', 'receipt.staff_id')
            ->leftJoin('discharge_records as discharge', 'discharge.admission_id', '=', 'admissions.id')
            ->leftJoin('discharge_types as discharge_type', 'discharge_type.id', '=', 'discharge.discharge_type_id')
            // An admission comes from at most one admission request (admission_id is unique there).
            ->leftJoin('admission_requests as admission_request', 'admission_request.admission_id', '=', 'admissions.id')
            ->leftJoin('physicians as consultant', 'consultant.id', '=', 'admission_request.physician_id')
            ->leftJoin('admission_types as admission_type', 'admission_type.id', '=', 'admission_request.admission_type_id')
            ->leftJoin('physicians as admitting_doctor', 'admitting_doctor.id', '=', 'admissions.admitting_doctor_id')
            ->select(
                'admissions.id',
                'admissions.admission_number',
                'admissions.ward_id',
                'wards.name as ward_name',
                'admissions.bed',
                'admissions.admitted_at',
                'admissions.status',
                'admissions.sponsor',
                'admissions.balance_amount',
                'patients.name as patient_name',
                'patients.patient_number',
                'receipt.occurred_at as received_at',
                'receivers.name as received_by',
                'receipt.received_date',
                'receipt.payment_type',
                'receipt.billing_type',
                'discharge_type.name as discharge_type',
                'discharge.discharge_date',
                'discharge.observation as discharge_remarks',
                'consultant.id as consultant_id',
                'consultant.name as consultant',
                'admission_request.reason as reason_for_admission',
                'admission_type.name as admission_type',
                // The patient banner of the order entry screen.
                'patients.sex',
                'patients.birth_date',
                'patients.phone',
                'patients.religion',
                'patients.occupation',
                'admitting_doctor.name as admitting_doctor',
                'admissions.patient_condition',
                'admissions.weight_kg',
                'admissions.patient_category',
                'admissions.patient_classification',
                'admissions.waiver_flag',
                'admission_request.remarks as admission_remarks',
            )
            ->selectRaw("case when discharge.marked_at is not null then 'marked' when discharge.advised_at is not null then 'advised' end as discharge_status")
            // The patient's inpatient visits so far, shown as Visit No IP-001, IP-002, and so on.
            ->selectRaw('(select count(*) from admissions as visits where visits.patient_id = admissions.patient_id and visits.id <= admissions.id) as visit_number');
    }

    public function payload(): array
    {
        return $this->only([
            'id', 'patient_name', 'patient_number', 'admission_number', 'ward_id',
            'ward_name', 'bed', 'admitted_at', 'status', 'received_at', 'received_by', 'discharge_status',
            'payment_type', 'received_date', 'billing_type', 'discharge_type', 'discharge_date', 'discharge_remarks',
            'consultant_id', 'consultant', 'reason_for_admission', 'admission_type', 'visit_number',
            'sponsor', 'balance_amount', 'sex', 'birth_date', 'phone', 'religion', 'occupation', 'admitting_doctor',
            'patient_condition', 'weight_kg', 'patient_category', 'patient_classification', 'waiver_flag', 'admission_remarks',
        ]);
    }
}
