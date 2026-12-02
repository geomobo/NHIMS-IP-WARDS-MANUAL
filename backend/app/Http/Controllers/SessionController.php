<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class SessionController
{
    public function show(Request $request): JsonResponse
    {
        return response()->json($this->sessionPayload($request->user()))->header('Cache-Control', 'no-store');
    }

    public function store(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'employee_id' => ['required', 'string', 'max:36'],
            'password' => ['required', 'string', 'max:128'],
        ]);
        $credentials['employee_id'] = strtoupper($credentials['employee_id']);

        if (! Auth::attempt($credentials)) {
            throw ValidationException::withMessages([
                'employee_id' => 'The employee ID or password is incorrect.',
            ]);
        }

        $request->session()->regenerate();

        return $this->show($request);
    }

    public function destroy(Request $request): Response
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    private function sessionPayload(?User $user): array
    {
        return [
            'user' => $user?->only('name', 'employee_id'),
            'wards' => $user?->wards()->orderBy('wards.name')->get(['wards.id', 'wards.name'])
                ->map(fn ($ward) => $ward->only('id', 'name')) ?? [],
        ];
    }
}
