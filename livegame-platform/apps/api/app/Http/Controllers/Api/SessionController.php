<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LiveSession;
use App\Services\SessionStateMachine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use DomainException;
use App\Jobs\StartSessionJob;
use App\Jobs\StopSessionJob;

class SessionController extends Controller
{
    private const RELATIONS = ['tiktokAccount', 'gameVersion.game', 'gpuWorker', 'events'];
    public function __construct(
        private readonly SessionStateMachine $stateMachine
    ) {
    }

    /**
     * GET /api/v1/sessions
     * Danh sách livestream sessions.
     */
    public function index(Request $request): JsonResponse
    {
        $query = LiveSession::query()
            ->with(self::RELATIONS);

        if ($request->filled('state')) {
            $query->where('state', $request->input('state'));
        }

        if ($request->filled('tiktok_account_id')) {
            $query->where(
                'tiktok_account_id',
                $request->input('tiktok_account_id')
            );
        }

        $sessions = $query
            ->latest('id')
            ->paginate(min(
                max((int) $request->input('per_page', 15), 1),
                100
            ));

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách livestream session thành công.',
            'data' => $sessions,
        ]);
    }

    /**
     * POST /api/v1/sessions
     * Tạo livestream session.
     */
    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'tiktok_account_id' => [
                'required',
                'integer',
                'exists:tik_tok_accounts,id',
            ],
            'game_version_id' => [
                'required',
                'integer',
                'exists:game_versions,id',
            ],
            'gpu_worker_id' => [
                'nullable',
                'integer',
                'exists:gpu_workers,id',
            ],
            'meta' => ['nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $session = LiveSession::create([
            'uuid' => (string) Str::uuid(),
            'tiktok_account_id' => $request->input('tiktok_account_id'),
            'game_version_id' => $request->input('game_version_id'),
            'gpu_worker_id' => $request->input('gpu_worker_id'),
            'state' => 'CREATED',
            'meta' => $request->input('meta'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tạo livestream session thành công.',
            'data' => $session->load(self::RELATIONS),
        ], 201);
    }

    /**
     * GET /api/v1/sessions/{session}
     * Chi tiết livestream session.
     */
    public function show(LiveSession $session): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Lấy thông tin livestream session thành công.',
            'data' => $session->load(self::RELATIONS),
        ]);
    }

    /**
     * PUT/PATCH /api/v1/sessions/{session}
     * Chỉ cập nhật session khi chưa bắt đầu.
     */
    public function update(
        Request $request,
        LiveSession $session
    ): JsonResponse {
        if ($session->state !== 'CREATED') {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ được cập nhật session ở trạng thái CREATED.',
            ], 409);
        }

        $validator = Validator::make($request->all(), [
            'tiktok_account_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:tik_tok_accounts,id',
            ],
            'game_version_id' => [
                'sometimes',
                'required',
                'integer',
                'exists:game_versions,id',
            ],
            'gpu_worker_id' => [
                'sometimes',
                'nullable',
                'integer',
                'exists:gpu_workers,id',
            ],
            'meta' => ['sometimes', 'nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $session->update($validator->validated());

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật livestream session thành công.',
            'data' => $session->fresh()->load(self::RELATIONS),
        ]);
    }

    /**
     * DELETE /api/v1/sessions/{session}
     * Chỉ xóa session chưa chạy hoặc đã thất bại.
     */
    public function destroy(LiveSession $session): JsonResponse
    {
        if (!in_array($session->state, ['CREATED', 'FAILED'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể xóa session đang hoặc đã livestream.',
            ], 409);
        }

        $session->delete();

        return response()->json([
            'success' => true,
            'message' => 'Xóa livestream session thành công.',
        ]);
    }

    /**
     * POST /api/v1/sessions/{session}/start
     *
     * Chuyển CREATED -> STARTING.
     * Phase 5.3 sẽ bổ sung dispatch StartSessionJob.
     */
    public function start(LiveSession $session): JsonResponse
    {
        try {
            $updatedSession = $this->stateMachine->transition(
                $session->id,
                'STARTING',
                [
                    'trigger' => 'api',
                    'action' => 'start',
                ]
            );
            StartSessionJob::dispatch($updatedSession->id)->afterCommit();

            return response()->json([
                'success' => true,
                'message' => 'Session đã chuyển sang STARTING. Đang chờ xử lý khởi động.',
                'data' => $updatedSession,
            ], 202);
        } catch (DomainException $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
                'data' => [
                    'current_state' => $session->fresh()->state,
                ],
            ], 409);
        }
    }

    /**
     * POST /api/v1/sessions/{session}/stop
     *
     * Chuyển READY/LIVE -> STOPPING.
     * Phase 5.3 sẽ bổ sung dispatch StopSessionJob.
     */
    public function stop(LiveSession $session): JsonResponse
    {
        try {
            $updatedSession = $this->stateMachine->transition(
                $session->id,
                'STOPPING',
                [
                    'trigger' => 'api',
                    'action' => 'stop',
                ]
            );
            StopSessionJob::dispatch($updatedSession->id)->afterCommit();

            return response()->json([
                'success' => true,
                'message' => 'Session đã chuyển sang STOPPING. Đang chờ xử lý dừng.',
                'data' => $updatedSession,
            ], 202);
        } catch (DomainException $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
                'data' => [
                    'current_state' => $session->fresh()->state,
                ],
            ], 409);
        }
    }
    public function goLive(LiveSession $session): JsonResponse
    {
        if ($session->state === 'LIVE') {
            return response()->json([
                'success' => true,
                'message' => 'Session đã ở trạng thái LIVE.',
                'data' => $session,
            ]);
        }

        if ($session->state !== 'READY') {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ có thể Go Live khi session ở trạng thái READY.',
                'data' => ['current_state' => $session->state],
            ], 409);
        }

        try {
            $updated = $this->stateMachine->transition(
                $session->id,
                'LIVE',
                ['trigger' => 'admin', 'action' => 'go-live']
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
}
