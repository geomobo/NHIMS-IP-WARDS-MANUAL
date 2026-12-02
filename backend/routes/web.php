<?php

use App\Http\Controllers\AdmissionController;
use App\Http\Controllers\DischargeController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\SessionController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('session', [SessionController::class, 'show']);
    Route::post('login', [SessionController::class, 'store'])->middleware('throttle:10,1');

    Route::middleware('auth')->group(function () {
        Route::post('logout', [SessionController::class, 'destroy']);
        Route::get('wards/{ward}/admissions', [AdmissionController::class, 'index'])->whereNumber('ward');
        Route::post('admissions/{admission}/receive', [AdmissionController::class, 'receive'])->whereNumber('admission');
        Route::get('admissions/{admission}/orders', [OrderController::class, 'index'])->whereNumber('admission');
        Route::post('admissions/{admission}/orders', [OrderController::class, 'store'])->whereNumber('admission');
        Route::get('admissions/{admission}/discharge', [DischargeController::class, 'show'])->whereNumber('admission');
        Route::post('admissions/{admission}/discharge/advice', [DischargeController::class, 'advise'])->whereNumber('admission');
        Route::post('admissions/{admission}/discharge/mark', [DischargeController::class, 'mark'])->whereNumber('admission');
    });
});
