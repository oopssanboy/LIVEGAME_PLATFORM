<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GpuWorker;
use App\Models\LiveSession;
use App\Services\SessionStateMachine;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class InternalWorkerController extends Controller
{
    public function __construct(
        private readonly SessionStateMachine $stateMachine
    ) {
    }

    /**
     * POST /api/v1/internal/sessions/{uuid}/live
     * Được worker-agent gọi sau khi runtime khởi động thành công.
     * Chuyển READY -> LIVE.
     */
    public function sessionLive(string $uuid): JsonResponse
    {
        $session = LiveSession::where('uuid', $uuid)->first();

        if (!$session) {
            return response()->json([
                'success' => false,
                'message' => 'Session not found.',
            ], 404);
        }

        if ($session->state === 'LIVE') {
            return response()->json([
                'success' => true,
                'message' => 'Session already LIVE.',
                'data' => $session,
            ]);
        }

        // Nếu job chưa kịp commit READY, worker-agent sẽ retry
        if ($session->state !== 'READY') {
            return response()->json([
                'success' => false,
                'message' => "Session is {$session->state}, expected READY.",
                'data' => ['current_state' => $session->state],
            ], 409);
        }

        try {
            $updated = $this->stateMachine->transition(
                $session->id,
                'LIVE',
                [
                    'trigger' => 'worker-agent',
                    'runtime_id' => $session->runtime_container_id,
                ]
            );

            if (!$updated->started_at) {
                $updated->started_at = now();
                $updated->save();
            }

            return response()->json([
                'success' => true,
                'message' => 'Session chuyển sang LIVE.',
                'data' => $updated,
            ]);
        } catch (DomainException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 409);
        }
    }

    /**
     * POST /api/v1/internal/workers/heartbeat
     * Worker-agent định kỳ gửi trạng thái.
     */
    public function heartbeat(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => ['required', 'string', 'max:80'],
            'hostname' => ['nullable', 'string', 'max:200'],
            'status' => ['nullable', 'in:online,offline,maintenance'],
            'max_sessions' => ['nullable', 'integer', 'min:1', 'max:64'],
            'active_sessions' => ['nullable', 'integer', 'min:0'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid heartbeat payload.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $worker = GpuWorker::updateOrCreate(
            ['code' => $request->input('code')],
            [
                'hostname' => $request->input('hostname', $request->input('code')),
                'status' => $request->input('status', 'online'),
                'max_sessions' => $request->input('max_sessions', 4),
                // Không ghi đè active_sessions nếu Laravel đang quản lý capacity,
                // hoặc có thể đồng bộ nếu muốn:
                // 'active_sessions' => $request->input('active_sessions', 0),
                'last_heartbeat_at' => now(),
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Heartbeat received.',
            'data' => $worker,
        ]);
    }
}