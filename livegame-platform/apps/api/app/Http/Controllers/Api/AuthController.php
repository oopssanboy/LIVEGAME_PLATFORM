<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
{
    $validator = Validator::make($request->all(), [
        'email' => ['required', 'email'],
        'password' => ['required', 'string'],
    ]);

    if ($validator->fails()) {
        return response()->json([
            'success' => false,
            'message' => 'Dữ liệu đầu vào không hợp lệ.',
            'errors' => $validator->errors(),
        ], 422);
    }

    // TEMPORARY DATABASE DIAGNOSTIC
    // Phải chạy trước Auth::attempt()
    $dbDiagnostic = 'unknown';

    try {
        \Illuminate\Support\Facades\DB::purge('pgsql');

        \Illuminate\Support\Facades\DB::connection('pgsql')
            ->table('users')
            ->where('email', $validator->validated()['email'])
            ->exists();

        $dbDiagnostic = 'HTTP_QUERY_OK';
    } catch (\Throwable $e) {
        $dbDiagnostic = 'HTTP_QUERY_FAILED: '
            . get_class($e)
            . ' code=' . $e->getCode();
    }

    \Illuminate\Support\Facades\Log::debug(
        'AUTH_HTTP_DB_DIAGNOSTIC',
        [
            'pid' => getmypid(),
            'connection' => config('database.default'),
            'host' => config('database.connections.pgsql.host'),
            'username' => config('database.connections.pgsql.username'),
            'password_length' => strlen(
                (string) config('database.connections.pgsql.password')
            ),
            'password_fingerprint' => substr(
                hash(
                    'sha256',
                    (string) config('database.connections.pgsql.password')
                ),
                0,
                16
            ),
            'query_test' => $dbDiagnostic,
        ]
    );

    // AUTHENTICATION
    if (!Auth::guard('web')->attempt(
        $validator->validated(),
        $request->boolean('remember')
    )) {
        return response()->json([
            'success' => false,
            'message' => 'Email hoặc mật khẩu không đúng.',
        ], 401);
    }

    $request->session()->regenerate();

    return response()->json([
        'success' => true,
        'message' => 'Đăng nhập thành công.',
        'data' => $request->user(),
    ]);
}

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $request->user(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'success' => true,
            'message' => 'Đăng xuất thành công.',
        ]);
    }
}