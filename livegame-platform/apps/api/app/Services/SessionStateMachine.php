<?php

namespace App\Services;

use App\Models\LiveSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use DomainException;

class SessionStateMachine
{
    /**
     * Các trạng thái hợp lệ và trạng thái có thể chuyển tiếp.
     */
    private const TRANSITIONS = [
        'CREATED' => ['STARTING'],
        'STARTING' => ['READY', 'FAILED'],
        'READY' => ['LIVE', 'STOPPING', 'FAILED'],
        'LIVE' => ['STOPPING', 'FAILED'],
        'STOPPING' => ['ENDED', 'FAILED'],
        'ENDED' => [],
        'FAILED' => [],
    ];

    /**
     * Chuyển trạng thái phiên livestream.
     *
     * Sử dụng transaction và lockForUpdate để tránh
     * hai tiến trình cập nhật cùng một session đồng thời.
     */
    public function transition(
        int $sessionId,
        string $newState,
        array $payload = []
    ): LiveSession {
        return DB::transaction(function () use (
            $sessionId,
            $newState,
            $payload
        ) {
            $session = LiveSession::query()
                ->lockForUpdate()
                ->findOrFail($sessionId);

            $currentState = $session->state;

            if (!array_key_exists($currentState, self::TRANSITIONS)) {
                throw new DomainException(
                    "Unknown current session state: {$currentState}"
                );
            }

            $allowedStates = self::TRANSITIONS[$currentState];

            if (!in_array($newState, $allowedStates, true)) {
                throw new DomainException(
                    "Cannot transition session from {$currentState} to {$newState}"
                );
            }

            // Cập nhật trạng thái session.
            $session->state = $newState;
            $session->save();

            // Ghi nhận lịch sử thay đổi trạng thái.
            DB::table('live_events')->insert([
                'event_id' => (string) Str::uuid(),
                'live_session_id' => $session->id,
                'type' => 'session.state.changed',
                'payload' => json_encode([
                    'from' => $currentState,
                    'to' => $newState,
                    'details' => $payload,
                ], JSON_THROW_ON_ERROR),
                'occurred_at' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $session->fresh();
        });
    }

    /**
     * Lấy danh sách trạng thái có thể chuyển đến.
     */
    public function allowedTransitions(string $state): array
    {
        return self::TRANSITIONS[$state] ?? [];
    }

    /**
     * Kiểm tra một chuyển trạng thái có hợp lệ hay không.
     */
    public function canTransition(
        string $currentState,
        string $newState
    ): bool {
        return in_array(
            $newState,
            $this->allowedTransitions($currentState),
            true
        );
    }
}
