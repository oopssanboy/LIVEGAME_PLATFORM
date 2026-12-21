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

    $user = \App\Models\User::where('email', $request->input('email'))->first();

    if ($user && !$user->is_active) {
        return response()->json([
            'success' => false,
            'message' => 'Tài khoản đã bị khóa.',
        ], 403);
    }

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