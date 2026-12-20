<?php

namespace App\Services;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GpuWorkerClient
{
    private function request(): PendingRequest
    {
        $url = rtrim(
            (string) config('services.worker_agent.url'),
            '/'
        );

        $token = (string) config('services.worker_agent.token');

        if ($url === '' || $token === '') {
            throw new RuntimeException(
                'Worker Agent URL or token is not configured.'
            );
        }

        return Http::baseUrl($url)
            ->withToken($token)
            ->acceptJson()
            ->timeout((int) config('services.worker_agent.timeout', 20));
    }

    public function createRuntime(array $payload): array
    {
        $response = $this->request()
            ->retry(2, 500)
            ->post('/internal/v1/runtimes', $payload);

        $response->throw();

        $result = $response->json();

        if (
            !is_array($result)
            || ($result['success'] ?? false) !== true
            || empty($result['data']['runtime_id'])
        ) {
            throw new RuntimeException(
                'Worker Agent returned an invalid runtime creation response.'
            );
        }

        return $result['data'];
    }

    public function stopRuntime(string $runtimeId): array
    {
        $response = $this->request()
            ->post(
                '/internal/v1/runtimes/' . rawurlencode($runtimeId) . '/stop'
            );

        $response->throw();

        $result = $response->json();

        if (
            !is_array($result)
            || ($result['success'] ?? false) !== true
            || ($result['data']['status'] ?? null) !== 'STOPPED'
        ) {
            throw new RuntimeException(
                'Worker Agent did not confirm that the runtime stopped.'
            );
        }

        return $result['data'];
    }
}