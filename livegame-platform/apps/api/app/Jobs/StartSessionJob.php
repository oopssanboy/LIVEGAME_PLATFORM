<?php

namespace App\Jobs;

use App\Models\GpuWorker;
use App\Models\LiveSession;
use App\Services\GpuWorkerClient;
use App\Services\SessionStateMachine;
use DomainException;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class StartSessionJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 3;

    public int $timeout = 120;

    public array $backoff = [10, 30, 60];

    public function __construct(public readonly int $sessionId)
    {
        $this->onQueue('default');
    }

    public function handle(
        GpuWorkerClient $workerClient,
        SessionStateMachine $stateMachine
    ): void {
        $session = LiveSession::with(['gameVersion.game'])
            ->find($this->sessionId);

        if (!$session) {
            Log::warning('StartSessionJob: session not found.', [
                'session_id' => $this->sessionId,
            ]);

            return;
        }

        if ($session->state !== 'STARTING') {
            Log::info('StartSessionJob: skipped due to state mismatch.', [
                'session_id' => $session->id,
                'state' => $session->state,
            ]);

            return;
        }

        $worker = $this->reserveWorker();

        if (!$worker) {
            return;
        }

        $session = LiveSession::with(['gameVersion.game'])
            ->findOrFail($this->sessionId);

        $gameVersion = $session->gameVersion;
        $game = $gameVersion?->game;

        if (!$gameVersion || !$game) {
            throw new RuntimeException(
                'Game or game version was not found.'
            );
        }

        $payload = [
            'request_id' => $session->uuid,
            'session_uuid' => $session->uuid,
            'game_code' => $game->code,
            'game_version' => $gameVersion->version,
            'config' => $gameVersion->config ?? [],
        ];

        $runtime = $workerClient->createRuntime($payload);

        DB::transaction(function () use (
            $runtime,
            $stateMachine
        ) {
            $session = LiveSession::query()
                ->lockForUpdate()
                ->findOrFail($this->sessionId);

            if ($session->state !== 'STARTING') {
                Log::warning(
                    'StartSessionJob: runtime created but session state changed.',
                    [
                        'session_id' => $session->id,
                        'state' => $session->state,
                        'runtime_id' => $runtime['runtime_id'],
                    ]
                );

                return;
            }

            $session->runtime_container_id = $runtime['runtime_id'];
            $session->stream_url = $runtime['stream_url'] ?? null;
            $session->save();

            $stateMachine->transition(
                $session->id,
                'READY',
                [
                    'runtime_id' => $runtime['runtime_id'],
                    'worker_id' => $session->gpu_worker_id,
                ]
            );
        });

        Log::info('StartSessionJob: runtime created successfully.', [
            'session_id' => $this->sessionId,
            'runtime_id' => $runtime['runtime_id'],
            'worker_id' => $worker->id,
        ]);
    }

    private function reserveWorker(): ?GpuWorker
    {
        return DB::transaction(function () {
            $session = LiveSession::query()
                ->lockForUpdate()
                ->findOrFail($this->sessionId);

            if ($session->state !== 'STARTING') {
                return null;
            }

            $meta = $session->meta ?? [];

            // Job retry: reservation đã được thực hiện trước đó.
            if (
                ($meta['_gpu_capacity_reserved'] ?? false) === true
                && $session->gpu_worker_id
            ) {
                return GpuWorker::query()
                    ->lockForUpdate()
                    ->findOrFail($session->gpu_worker_id);
            }

            if ($session->gpu_worker_id) {
                $worker = GpuWorker::query()
                    ->lockForUpdate()
                    ->find($session->gpu_worker_id);
            } else {
                $worker = GpuWorker::query()
                    ->where('status', 'online')
                    ->whereColumn('active_sessions', '<', 'max_sessions')
                    ->orderBy('active_sessions')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->first();
            }

            if (!$worker) {
                throw new RuntimeException(
                    'No available GPU Worker was found.'
                );
            }

            if ($worker->status !== 'online') {
                throw new RuntimeException(
                    'Selected GPU Worker is not online.'
                );
            }

            if ($worker->active_sessions >= $worker->max_sessions) {
                throw new RuntimeException(
                    'Selected GPU Worker has reached its session capacity.'
                );
            }

            $worker->active_sessions++;
            $worker->save();

            $meta['_gpu_capacity_reserved'] = true;
            $meta['_gpu_capacity_released'] = false;

            $session->gpu_worker_id = $worker->id;
            $session->meta = $meta;
            $session->save();

            return $worker;
        });
    }

    public function failed(?Throwable $exception): void
    {
        Log::error('StartSessionJob failed after retries.', [
            'session_id' => $this->sessionId,
            'error' => $exception?->getMessage(),
        ]);

        /*
         * Không tự giải phóng GPU ở đây.
         *
         * Nếu HTTP timeout xảy ra sau khi runtime đã được tạo,
         * runtime có thể vẫn đang chạy. Giải phóng capacity ngay
         * có thể khiến hệ thống phân bổ quá số phiên thực tế.
         * Cần đối soát runtime trước khi giải phóng tài nguyên.
         */

        try {
            $session = LiveSession::find($this->sessionId);

            if ($session && $session->state === 'STARTING') {
                app(SessionStateMachine::class)->transition(
                    $session->id,
                    'FAILED',
                    [
                        'reason' => 'Runtime startup failed after retries.',
                    ]
                );
            }
        } catch (Throwable $transitionError) {
            Log::error('Could not mark session as FAILED.', [
                'session_id' => $this->sessionId,
                'error' => $transitionError->getMessage(),
            ]);
        }
    }
}