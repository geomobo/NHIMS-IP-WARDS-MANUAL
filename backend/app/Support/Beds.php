<?php

namespace App\Support;

use App\Models\Admission;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class Beds
{
    /**
     * List a ward's beds and whether an active admission occupies each one.
     *
     * @return Collection<int, array{code: string, occupied: bool, spot: ?string, daily_rate: float}>
     */
    public static function forWard(int $ward): Collection
    {
        $occupied = DB::table('admissions')->where('ward_id', $ward)->whereIn('status', Admission::ACTIVE)
            ->whereNotNull('bed')->pluck('bed')->flip();

        return DB::table('beds')->where('ward_id', $ward)->orderBy('code')->get(['code', 'spot', 'daily_rate'])
            ->map(fn (object $bed) => [
                'code' => $bed->code,
                'occupied' => $occupied->has($bed->code),
                'spot' => $bed->spot,
                'daily_rate' => (float) $bed->daily_rate,
            ]);
    }

    /**
     * Lock the bed for the current transaction and confirm that no other active admission holds it.
     */
    public static function reserve(int $ward, string $bed, ?int $exceptAdmission = null): void
    {
        $known = DB::table('beds')->where('ward_id', $ward)->where('code', $bed)->lockForUpdate()->first(['id']);
        if ($known === null) {
            throw ValidationException::withMessages(['bed' => 'Choose a bed in this ward.']);
        }

        $occupied = DB::table('admissions')->where('ward_id', $ward)->where('bed', $bed)
            ->whereIn('status', Admission::ACTIVE)
            ->when($exceptAdmission !== null, fn ($query) => $query->where('id', '<>', $exceptAdmission))
            ->exists();
        if ($occupied) {
            throw ValidationException::withMessages(['bed' => 'This bed is occupied. Choose a vacant bed.']);
        }
    }
}
