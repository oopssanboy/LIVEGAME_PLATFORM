
<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\WorkerController;

Route::prefix('v1')
    ->middleware('auth:sanctum')
    ->group(function () {
        Route::apiResource('sessions', SessionController::class);

        Route::post(
            'sessions/{session}/start',
            [SessionController::class, 'start']
        );

        Route::post(
            'sessions/{session}/stop',
            [SessionController::class, 'stop']
        );

        Route::get(
            'workers',
            [WorkerController::class, 'index']
        );
    });
