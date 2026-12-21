<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\GameController;
use App\Http\Controllers\Api\SessionController;
<<<<<<< HEAD
use App\Http\Controllers\Api\TikTokAccountController;
use App\Http\Controllers\Api\UserController;
=======
use App\Http\Controllers\Api\WarController;
>>>>>>> 9deb52142e93d211813639e43d07e4b9a56878c3
use App\Http\Controllers\Api\WorkerController;
use App\Http\Controllers\Api\InternalWorkerController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);

    Route::middleware('worker.token')->prefix('internal')->group(function () {
    Route::post('/sessions/{uuid}/live', [InternalWorkerController::class, 'sessionLive']);
    Route::post('/workers/heartbeat', [InternalWorkerController::class, 'heartbeat']);
});

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);

        Route::get('/options', [CatalogController::class, 'options']);

        // Sessions
        Route::get('/sessions', [SessionController::class, 'index']);
        Route::post('/sessions', [SessionController::class, 'store']);
        Route::get('/sessions/{session}', [SessionController::class, 'show']);
        Route::match(['put', 'patch'], '/sessions/{session}', [SessionController::class, 'update']);
        Route::delete('/sessions/{session}', [SessionController::class, 'destroy']);
        Route::post('/sessions/{session}/start', [SessionController::class, 'start']);
        Route::post('/sessions/{session}/stop', [SessionController::class, 'stop']);
        Route::post('/sessions/{session}/go-live', [SessionController::class, 'goLive']);

        // TikTok Accounts
        Route::get('/accounts', [TikTokAccountController::class, 'index']);
        Route::post('/accounts', [TikTokAccountController::class, 'store']);
        Route::patch('/accounts/{account}', [TikTokAccountController::class, 'update']);
        Route::delete('/accounts/{account}', [TikTokAccountController::class, 'destroy']);

        // Games & Versions
        Route::get('/games', [GameController::class, 'index']);
        Route::post('/games', [GameController::class, 'store']);
        Route::patch('/games/{game}', [GameController::class, 'update']);
        Route::delete('/games/{game}', [GameController::class, 'destroy']);
        Route::post('/games/{game}/versions', [GameController::class, 'storeVersion']);
        Route::patch('/game-versions/{version}', [GameController::class, 'updateVersion']);
        Route::delete('/game-versions/{version}', [GameController::class, 'destroyVersion']);

        // Workers
        Route::get('/workers', [WorkerController::class, 'index']);
<<<<<<< HEAD
        Route::post('/workers', [WorkerController::class, 'store']);
        Route::patch('/workers/{worker}', [WorkerController::class, 'update']);
        Route::delete('/workers/{worker}', [WorkerController::class, 'destroy']);

        // Users
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::patch('/users/{user}', [UserController::class, 'update']);
        Route::delete('/users/{user}', [UserController::class, 'destroy']);
=======

        // Province War (RBAC: war.view / war.manage / war.operate qua role)
        Route::prefix('war')->group(function () {
            Route::get('/regions', [WarController::class, 'regions']);
            Route::get('/matches', [WarController::class, 'index']);
            Route::post('/matches', [WarController::class, 'store'])
                ->middleware('role:super_admin,admin');
            Route::get('/matches/{match}', [WarController::class, 'show']);
            Route::post('/matches/{match}/command', [WarController::class, 'command'])
                ->middleware('role:super_admin,admin,operator');
            Route::post('/matches/{match}/viewers/ban', [WarController::class, 'banViewer'])
                ->middleware('role:super_admin,admin,operator');
            Route::get('/matches/{match}/contributions', [WarController::class, 'contributions']);
            Route::get('/matches/{match}/snapshot', [WarController::class, 'snapshot']);
            Route::get('/audits', [WarController::class, 'audits'])
                ->middleware('role:super_admin,admin');
        });
>>>>>>> 9deb52142e93d211813639e43d07e4b9a56878c3
    });
});