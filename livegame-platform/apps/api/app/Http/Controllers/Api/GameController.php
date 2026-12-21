<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Game;
use App\Models\GameVersion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class GameController extends Controller
{
    public function index(): JsonResponse
    {
        $games = Game::with('versions')->orderBy('id')->get();

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách game thành công.',
            'data' => $games,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => ['required', 'string', 'max:80', 'unique:games,code'],
            'name' => ['required', 'string', 'max:160'],
            'engine_type' => ['required', 'string', 'max:40'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $game = Game::create([
            'code' => $request->input('code'),
            'name' => $request->input('name'),
            'engine_type' => $request->input('engine_type'),
            'status' => $request->input('status', 'active'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tạo game thành công.',
            'data' => $game->load('versions'),
        ], 201);
    }

    public function update(Request $request, Game $game): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => ['sometimes', 'required', 'string', 'max:80', 'unique:games,code,' . $game->id],
            'name' => ['sometimes', 'required', 'string', 'max:160'],
            'engine_type' => ['sometimes', 'required', 'string', 'max:40'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $game->update($validator->validated());

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật game thành công.',
            'data' => $game->fresh()->load('versions'),
        ]);
    }

    public function destroy(Game $game): JsonResponse
    {
        $game->delete();

        return response()->json([
            'success' => true,
            'message' => 'Xóa game thành công.',
        ]);
    }

    public function storeVersion(Request $request, Game $game): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'version' => ['required', 'string', 'max:40'],
            'image_ref' => ['required', 'string', 'max:200'],
            'config' => ['nullable', 'array'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $exists = GameVersion::where('game_id', $game->id)
            ->where('version', $request->input('version'))
            ->exists();

        if ($exists) {
            return response()->json([
                'success' => false,
                'message' => 'Phiên bản này đã tồn tại cho game.',
            ], 422);
        }

        $version = GameVersion::create([
            'game_id' => $game->id,
            'version' => $request->input('version'),
            'image_ref' => $request->input('image_ref'),
            'config' => $request->input('config'),
            'status' => $request->input('status', 'active'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Thêm phiên bản game thành công.',
            'data' => $version,
        ], 201);
    }

    public function updateVersion(Request $request, GameVersion $version): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'version' => ['sometimes', 'required', 'string', 'max:40'],
            'image_ref' => ['sometimes', 'required', 'string', 'max:200'],
            'config' => ['sometimes', 'nullable', 'array'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $version->update($validator->validated());

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật phiên bản game thành công.',
            'data' => $version->fresh(),
        ]);
    }

    public function destroyVersion(GameVersion $version): JsonResponse
    {
        $inUse = \App\Models\LiveSession::where('game_version_id', $version->id)->exists();
        if ($inUse) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể xóa phiên bản đang được dùng trong session.',
            ], 409);
        }

        $version->delete();

        return response()->json([
            'success' => true,
            'message' => 'Xóa phiên bản game thành công.',
        ]);
    }
}