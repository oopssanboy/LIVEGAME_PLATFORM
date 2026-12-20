<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GpuWorker;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkerController extends Controller
{
    /**
     * GET /api/v1/workers
     * Danh sách GPU Worker.
     */
    public function index(Request $request): JsonResponse
    {
        $query = GpuWorker::query();

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $workers = $query
            ->orderBy('id')
            ->paginate(min(
                max((int) $request->input('per_page', 15), 1),
                100
            ));

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách GPU Worker thành công.',
            'data' => $workers,
        ]);
    }
}
