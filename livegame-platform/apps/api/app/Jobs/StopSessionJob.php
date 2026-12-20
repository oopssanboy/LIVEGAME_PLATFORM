<?php

namespace App\Jobs;

use App\Models\GpuWorker;
use App\Models\LiveSession;
use App\Services\GpuWorkerClient;
use App\Services\SessionStateMachine;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

class StopSessionJob implements ShouldQueue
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
        $session = LiveSession::find($this->sessionId);

        if (!$session) {
            Log::warning('StopSessionJob: session not found.', [
                'session_id' => $this->sessionId,
            ]);

            return;
        }

        if ($session->state !== 'STOPPING') {
            Log::info('StopSessionJob: skipped due to state mismatch.', [
                'session_id' => $session->id,
                'state' => $session->state,
            ]);

            return;
        }

        // Dừng runtime bên Worker Agent nếu runtime đã được tạo.
        if ($session->runtime_container_id) {
            if (!$session->gpu_worker_id) {
                throw new RuntimeException(
                    'Session has a runtime but no GPU Worker is assigned.'
                );
            }

            $workerClient->stopRuntime(
                $session->runtime_container_id
            );
        }

        DB::transaction(function () use ($stateMachine) {
            $session = LiveSession::query()
                ->lockForUpdate()
                ->findOrFail($this->sessionId);

            if ($session->state === 'STOPPING') {
                $stateMachine->transition(
                    $session->id,
                    'ENDED',
                    [
                        'runtime_id' => $session->runtime_container_id,
                        'worker_id' => $session->gpu_worker_id,
                    ]
                );

                $session->refresh();

                $session->ended_at = now();
                $session->save();
            }

            $meta = $session->meta ?? [];

            // Chỉ giải phóng tài nguyên đúng một lần.
            if (
                ($meta['_gpu_capacity_reserved'] ?? false) === true
                && ($meta['_gpu_capacity_released'] ?? false) !== true
                && $session->gpu_worker_id
            ) {
                $worker = GpuWorker::query()
                    ->lockForUpdate()
                    ->find($session->gpu_worker_id);

                if ($worker) {
                    $worker->active_sessions = max(
                        0,
                        $worker->active_sessions - 1
                    );

                    $worker->save();
                }

                $meta['_gpu_capacity_released'] = true;
                $session->meta = $meta;
                $session->save();
            }
        });

        Log::info('StopSessionJob: session stopped successfully.', [
            'session_id' => $this->sessionId,
        ]);
    }

    public function failed(?Throwable $exception): void
    {
        Log::error('StopSessionJob failed after retries.', [
            'session_id' => $this->sessionId,
            'error' => $exception?->getMessage(),
        ]);

        /*
         * Không giải phóng GPU khi Worker Agent chưa xác nhận
         * runtime đã dừng. Phiên sẽ giữ STOPPING để đối soát.
         */
    }
}