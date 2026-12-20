<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\WorkerController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);

        Route::get('/options', [CatalogController::class, 'options']);

        Route::get('/sessions', [SessionController::class, 'index']);
        Route::post('/sessions', [SessionController::class, 'store']);
        Route::get('/sessions/{session}', [SessionController::class, 'show']);
        Route::match(['put', 'patch'], '/sessions/{session}', [SessionController::class, 'update']);
        Route::delete('/sessions/{session}', [SessionController::class, 'destroy']);
        Route::post('/sessions/{session}/start', [SessionController::class, 'start']);
        Route::post('/sessions/{session}/stop', [SessionController::class, 'stop']);

        Route::get('/workers', [WorkerController::class, 'index']);
    });
});