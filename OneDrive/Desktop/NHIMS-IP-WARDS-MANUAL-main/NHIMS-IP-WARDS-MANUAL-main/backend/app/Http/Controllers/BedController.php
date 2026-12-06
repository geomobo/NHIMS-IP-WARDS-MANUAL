<?php

namespace App\Http\Controllers;

use App\Support\Beds;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BedController
{
    public function index(Request $request, int $ward): JsonResponse
    {
        $request->user()->authorizeWard($ward);

        return response()->json(['beds' => Beds::forWard($ward)])->header('Cache-Control', 'no-store');
    }
}
