<?php

namespace App\Http\Controllers;

use App\Models\Admission;
use App\Support\Beds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BedController
{
    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);

        return response()->json(['beds' => Beds::forWard($ward)])->header('Cache-Control', 'no-store');
    }

    public function census(Request $request): JsonResponse
    {
        $wardIds = $request->user()->wards()->pluck('wards.id')->all();
        $inCareCounts = empty($wardIds) ? [] : DB::table('admissions')
            ->select('ward_id', DB::raw('count(*) as aggregate'))
            ->whereIn('ward_id', $wardIds)
            ->where('status', Admission::UNDER_CARE)
            ->groupBy('ward_id')
            ->pluck('aggregate', 'ward_id')
            ->all();

        $wards = [];
        foreach ($wardIds as $wardId) {
            $beds = Beds::forWard((int) $wardId);
            $occupied = $beds->where('occupied', true)->count();
            $total = $beds->count();
            $wards[$wardId] = [
                'occupied_beds' => $occupied,
                'total_beds' => $total,
                'vacant_beds' => $total - $occupied,
                'in_care_count' => (int) ($inCareCounts[$wardId] ?? 0),
            ];
        }

        return response()->json(['census' => $wards])->header('Cache-Control', 'no-store');
    }
}
