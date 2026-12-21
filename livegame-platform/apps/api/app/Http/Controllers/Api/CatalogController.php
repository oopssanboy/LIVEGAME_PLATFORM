<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\GpuWorker;
use App\Models\TikTokAccount;
use Illuminate\Http\JsonResponse;

class CatalogController extends Controller
{
    public function options(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'tik_tok_accounts' => TikTokAccount::orderBy('id')->get([
                    'id',
                    'account_name',
                    'unique_id',
                    'platform_user_id',
                    'status',
                    'connection_status',
                ]),
                'games' => Game::with('versions')->orderBy('id')->get(),
                'gpu_workers' => GpuWorker::orderBy('id')->get([
                    'id',
                    'code',
                    'hostname',
                    'status',
                    'max_sessions',
                    'active_sessions',
                ]),
            ],
        ]);
    }
}