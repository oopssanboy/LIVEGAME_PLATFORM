<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GpuWorker;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class WorkerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = GpuWorker::query();

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $workers = $query
            ->orderBy('id')
            ->paginate(min(max((int) $request->input('per_page', 15), 1), 100));

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách GPU Worker thành công.',
            'data' => $workers,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => ['required', 'string', 'max:80', 'unique:gpu_workers,code'],
            'hostname' => ['required', 'string', 'max:200'],
            'status' => ['nullable', 'in:online,offline,maintenance'],
            'max_sessions' => ['nullable', 'integer', 'min:1', 'max:64'],
            'capabilities' => ['nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $worker = GpuWorker::create([
            'code' => $request->input('code'),
            'hostname' => $request->input('hostname'),
            'status' => $request->input('status', 'online'),
            'max_sessions' => $request->input('max_sessions', 4),
            'active_sessions' => 0,
            'capabilities' => $request->input('capabilities'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tạo GPU Worker thành công.',
            'data' => $worker,
        ], 201);
    }

    public function update(Request $request, GpuWorker $worker): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => ['sometimes', 'required', 'string', 'max:80', 'unique:gpu_workers,code,' . $worker->id],
            'hostname' => ['sometimes', 'required', 'string', 'max:200'],
            'status' => ['sometimes', 'in:online,offline,maintenance'],
            'max_sessions' => ['sometimes', 'integer', 'min:1', 'max:64'],
            'capabilities' => ['sometimes', 'nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Dữ liệu đầu vào không hợp lệ.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $worker->update($validator->validated());

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật GPU Worker thành công.',
            'data' => $worker->fresh(),
        ]);
    }

    public function destroy(GpuWorker $worker): JsonResponse
    {
        if ($worker->active_sessions > 0) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể xóa worker đang có session hoạt động.',
            ], 409);
        }

        $worker->delete();

        return response()->json([
            'success' => true,
            'message' => 'Xóa GPU Worker thành công.',
        ]);
    }
}