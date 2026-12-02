<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Query\JoinClause;

class Admission extends Model
{
    public const READY = 'ready_for_admission';

    public const UNDER_CARE = 'under_ip_care';

    protected function casts(): array
    {
        return [
            'admitted_at' => 'immutable_datetime',
            'received_at' => 'immutable_datetime',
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
            ->select(
                'admissions.id',
                'admissions.admission_number',
                'admissions.ward_id',
                'wards.name as ward_name',
                'admissions.bed',
                'admissions.admitted_at',
                'admissions.status',
                'patients.name as patient_name',
                'patients.patient_number',
                'receipt.occurred_at as received_at',
                'receivers.name as received_by',
            )
            ->selectRaw("case when discharge.marked_at is not null then 'marked' when discharge.advised_at is not null then 'advised' end as discharge_status");
    }

    public function payload(): array
    {
        return $this->only([
            'id', 'patient_name', 'patient_number', 'admission_number', 'ward_id',
            'ward_name', 'bed', 'admitted_at', 'status', 'received_at', 'received_by', 'discharge_status',
        ]);
    }
}
