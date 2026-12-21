<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TikTokAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class TikTokAccountController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = TikTokAccount::query();

        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(function ($q) use ($s) {
                $q->where('account_name', 'like', "%{$s}%")
                  ->orWhere('unique_id', 'like', "%{$s}%");
            });
        }

        $accounts = $query->orderByDesc('id')
            ->paginate(min(max((int) $request->input('per_page', 20), 1), 100));

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách TikTok Account thành công.',
            'data' => $accounts,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'account_name' => ['required', 'string', 'max:120'],
            'unique_id' => ['required', 'string', 'max:120', 'unique:tik_tok_accounts,unique_id'],
            'platform_user_id' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'in:active,inactive,banned'],
            'connection_status' => ['nullable', 'in:connected,disconnected,error'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $account = TikTokAccount::create([
            'account_name' => $request->input('account_name'),
            'unique_id' => $request->input('unique_id'),
            'platform_user_id' => $request->input('platform_user_id'),
            'status' => $request->input('status', 'active'),
            'connection_status' => $request->input('connection_status', 'disconnected'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tạo TikTok Account thành công.',
            'data' => $account,
        ], 201);
    }

    public function update(Request $request, TikTokAccount $account): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'account_name' => ['sometimes', 'required', 'string', 'max:120'],
            'unique_id' => ['sometimes', 'required', 'string', 'max:120', 'unique:tik_tok_accounts,unique_id,' . $account->id],
            'platform_user_id' => ['sometimes', 'nullable', 'string', 'max:120'],
            'status' => ['sometimes', 'in:active,inactive,banned'],
            'connection_status' => ['sometimes', 'in:connected,disconnected,error'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $account->update($validator->validated());

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật TikTok Account thành công.',
            'data' => $account->fresh(),
        ]);
    }

    public function destroy(TikTokAccount $account): JsonResponse
    {
        $inUse = \App\Models\LiveSession::where('tiktok_account_id', $account->id)->exists();
        if ($inUse) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể xóa tài khoản đang được dùng trong session.',
            ], 409);
        }

        $account->delete();

        return response()->json([
            'success' => true,
            'message' => 'Xóa TikTok Account thành công.',
        ]);
    }
}