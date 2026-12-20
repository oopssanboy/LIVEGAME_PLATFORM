
<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\WorkerController;
use App\Http\Controllers\Api\AuthController;

    Route::prefix('v1')->group(function () {
        Route::post('/login', [AuthController::class, 'login']);

        Route::middleware('auth:sanctum')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);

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
    });