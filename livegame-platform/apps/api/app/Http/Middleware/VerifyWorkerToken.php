<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyWorkerToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('services.worker_agent.token');
        $provided = (string) $request->bearerToken();

        if ($expected === '' || !hash_equals($expected, $provided)) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized internal worker request.',
            ], 401);
        }

        return $next($request);
    }
}