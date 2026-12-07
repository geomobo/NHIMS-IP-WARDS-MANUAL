<?php

use App\Http\Controllers\AdmissionController;
use App\Http\Controllers\AdmissionRequestController;
use App\Http\Controllers\BedController;
use App\Http\Controllers\DischargeController;
use App\Http\Controllers\NursingAdviceController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\OrderDraftController;
use App\Http\Controllers\PatientController;
use App\Http\Controllers\SessionController;
use App\Http\Controllers\TransferController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('session', [SessionController::class, 'show']);
    Route::post('login', [SessionController::class, 'store'])->middleware('throttle:10,1');

    Route::middleware('auth')->group(function () {
        Route::post('logout', [SessionController::class, 'destroy']);
        Route::get('patients', [PatientController::class, 'index']);
        Route::get('admissions', [AdmissionController::class, 'search']);
        Route::get('wards/{ward}/admissions', [AdmissionController::class, 'index'])->whereNumber('ward');
        Route::get('wards/{ward}/beds', [BedController::class, 'index'])->whereNumber('ward');
        Route::get('wards/{ward}/admission-requests', [AdmissionRequestController::class, 'index'])->whereNumber('ward');
        Route::get('admission-requests', [AdmissionRequestController::class, 'all']);
        Route::get('wards/{ward}/transfers', [TransferController::class, 'index'])->whereNumber('ward');
        Route::post('admission-requests', [AdmissionRequestController::class, 'store']);
        Route::post('admission-requests/{admissionRequest}/cancel', [AdmissionRequestController::class, 'cancel'])->whereNumber('admissionRequest');
        Route::post('admission-requests/{admissionRequest}/admit', [AdmissionRequestController::class, 'admit'])->whereNumber('admissionRequest');
        Route::post('admissions/{admission}/assign-bed', [AdmissionController::class, 'assignBed'])->whereNumber('admission');
        Route::post('admissions/{admission}/receive', [AdmissionController::class, 'receive'])->whereNumber('admission');
        Route::get('admissions/{admission}/orders', [OrderController::class, 'index'])->whereNumber('admission');
        Route::post('admissions/{admission}/orders', [OrderController::class, 'store'])->whereNumber('admission');
        Route::get('admissions/{admission}/order-draft', [OrderDraftController::class, 'show'])->whereNumber('admission');
        Route::put('admissions/{admission}/order-draft', [OrderDraftController::class, 'update'])->whereNumber('admission');
        Route::delete('admissions/{admission}/order-draft', [OrderDraftController::class, 'destroy'])->whereNumber('admission');
        Route::get('admissions/{admission}/nursing-advice', [NursingAdviceController::class, 'index'])->whereNumber('admission');
        Route::post('admissions/{admission}/nursing-advice', [NursingAdviceController::class, 'store'])->whereNumber('admission');
        Route::post('admissions/{admission}/transfers', [TransferController::class, 'store'])->whereNumber('admission');
        Route::post('transfers/{transfer}/accept', [TransferController::class, 'accept'])->whereNumber('transfer');
        Route::post('transfers/{transfer}/cancel', [TransferController::class, 'cancel'])->whereNumber('transfer');
        Route::get('admissions/{admission}/discharge', [DischargeController::class, 'show'])->whereNumber('admission');
        Route::post('admissions/{admission}/discharge/advice', [DischargeController::class, 'advise'])->whereNumber('admission');
        Route::post('admissions/{admission}/discharge/mark', [DischargeController::class, 'mark'])->whereNumber('admission');
        Route::post('admissions/{admission}/discharge/complete', [DischargeController::class, 'complete'])->whereNumber('admission');
    });
});
