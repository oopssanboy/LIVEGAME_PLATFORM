<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

/**
 * REST API quản trị Province War.
 *
 * - Danh sách/chi tiết trận, tỉnh thành, đóng góp, snapshot, audit.
 * - Tạo trận thủ công (manual) và gửi lệnh điều khiển tới War Engine
 *   qua Redis list pw:{session_id}:commands (đặc tả mục 9.3).
 *
 * Mỗi lệnh đều có command_id (UUID) để engine chống trùng và được
 * ghi vào bảng war_admin_audits.
 */
class WarController extends Controller
{
    private const COMMAND_TYPES = [
        'war.match.start',
        'war.match.pause',
        'war.match.resume',
        'war.match.cancel',
        'war.config.update',
        'war.viewer.ban',
    ];

    private const WRITE_ROLES = ['super_admin', 'admin'];
    private const OPERATE_ROLES = ['super_admin', 'admin', 'operator'];

    public function regions(): JsonResponse
    {
        $regions = DB::table('regions')
            ->orderBy('name')
            ->get();

        return response()->json([
            'success' => true,
            'message' => 'Lay danh sach tinh thanh thanh cong.',
            'data' => $regions,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $query = DB::table('war_matches as m')
            ->join('regions as ra', 'ra.id', '=', 'm.region_a_id')
            ->join('regions as rb', 'rb.id', '=', 'm.region_b_id')
            ->select([
                'm.*',
                'ra.name as region_a_name',
                'ra.code as region_a_code',
                'rb.name as region_b_name',
                'rb.code as region_b_code',
            ]);

        if ($request->filled('status')) {
            $query->where('m.status', strtoupper($request->input('status')));
        }
        if ($request->filled('session_id')) {
            $query->where('m.session_id', $request->input('session_id'));
        }

        $matches = $query->orderByDesc('m.created_at')
            ->paginate(min(max((int) $request->input('per_page', 15), 1), 100));

        return response()->json([
            'success' => true,
            'message' => 'Lay danh sach tran dau thanh cong.',
            'data' => $matches,
        ]);
    }

    public function show(string $match): JsonResponse
    {
        $row = $this->findMatch($match);
        if (!$row) {
            return $this->notFound();
        }

        return response()->json([
            'success' => true,
            'message' => 'Lay chi tiet tran dau thanh cong.',
            'data' => $row,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        if (!$this->hasRole($request, self::WRITE_ROLES)) {
            return $this->forbidden();
        }

        $validator = Validator::make($request->all(), [
            'session_id' => ['required', 'uuid'],
            'region_a_id' => ['required', 'integer', 'exists:regions,id'],
            'region_b_id' => ['required', 'integer', 'exists:regions,id', 'different:region_a_id'],
            'mode' => ['nullable', 'in:manual,auto,season'],
            'config_snapshot' => ['nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Du lieu dau vao khong hop le.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $sessionExists = DB::table('live_sessions')
            ->where('id', $request->input('session_id'))
            ->exists();
        if (!$sessionExists) {
            return response()->json([
                'success' => false,
                'message' => 'Khong tim thay live session.',
            ], 422);
        }

        $matchId = (string) Str::uuid();
        DB::transaction(function () use ($request, $matchId) {
            DB::table('war_matches')->insert([
                'id' => $matchId,
                'session_id' => $request->input('session_id'),
                'mode' => $request->input('mode', 'manual'),
                'status' => 'LOBBY',
                'region_a_id' => $request->input('region_a_id'),
                'region_b_id' => $request->input('region_b_id'),
                'config_snapshot' => json_encode($request->input('config_snapshot', [])),
                'created_at' => now(),
            ]);

            foreach (['A' => $request->input('region_a_id'), 'B' => $request->input('region_b_id')] as $side => $regionId) {
                DB::table('war_match_sides')->insert([
                    'match_id' => $matchId,
                    'side' => $side,
                    'region_id' => $regionId,
                ]);
            }
        });

        $this->audit($request, $matchId, $request->input('session_id'), 'war.match.create', $request->except(['_token']));

        return response()->json([
            'success' => true,
            'message' => 'Tao tran dau thanh cong.',
            'data' => $this->findMatch($matchId),
        ], 201);
    }

    public function command(Request $request, string $match): JsonResponse
    {
        if (!$this->hasRole($request, self::OPERATE_ROLES)) {
            return $this->forbidden();
        }

        $row = $this->findMatch($match);
        if (!$row) {
            return $this->notFound();
        }

        $validator = Validator::make($request->all(), [
            'type' => ['required', 'in:' . implode(',', self::COMMAND_TYPES)],
            'payload' => ['nullable', 'array'],
            'command_id' => ['nullable', 'string', 'max:80'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Du lieu dau vao khong hop le.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $type = $request->input('type');
        if ($type === 'war.config.update' && !$this->hasRole($request, self::WRITE_ROLES)) {
            return $this->forbidden();
        }

        $payload = $request->input('payload', []);
        if ($type === 'war.config.update') {
            // Chỉ cho phép các khóa cấu hình thực sự
            $allowed = [
                'tick_ms', 'rope_max', 'step_max', 'smooth',
                'like_cap_per_viewer_tick', 'cheer_points', 'cheer_cooldown_s',
                'handicap_k', 'handicap_min', 'handicap_max', 'handicap_power',
                'comeback_threshold', 'comeback_factor',
                'golden_hour_seconds', 'golden_hour_factor', 'overtime_multiplier',
                'skill_budget_per_side', 'last_seconds_skill_damp',
                'last_seconds_skill_factor', 'lobby_s', 'countdown_s',
                'fight_s', 'overtime_s', 'result_s', 'intermission_s',
                'max_win_streak', 'min_active_viewers',
            ];
            $config = $payload['config'] ?? $payload;
            $payload = ['config' => array_intersect_key($config, array_flip($allowed))];
        }

        $commandId = $request->input('command_id') ?: (string) Str::uuid();
        $command = [
            'command_id' => $commandId,
            'type' => $type,
            'payload' => $payload,
            'issued_by' => $request->user()?->id,
            'issued_at' => now()->toIso8601String(),
        ];

        Redis::connection()->rpush(
            'pw:' . $row->session_id . ':commands',
            json_encode($command, JSON_UNESCAPED_UNICODE)
        );

        $this->audit($request, $row->id, $row->session_id, $type, $payload, $commandId);

        return response()->json([
            'success' => true,
            'message' => 'Da gui lenh toi War Engine.',
            'data' => ['command_id' => $commandId, 'command' => $command],
        ], 202);
    }

    public function banViewer(Request $request, string $match): JsonResponse
    {
        if (!$this->hasRole($request, self::OPERATE_ROLES)) {
            return $this->forbidden();
        }

        $row = $this->findMatch($match);
        if (!$row) {
            return $this->notFound();
        }

        $validator = Validator::make($request->all(), [
            'viewer_id' => ['required', 'string', 'max:160'],
        ]);
        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Du lieu dau vao khong hop le.',
                'errors' => $validator->errors(),
            ], 422);
        }

        return $this->command($request->merge([
            'type' => 'war.viewer.ban',
            'payload' => ['viewer_id' => $request->input('viewer_id')],
        ]), $match);
    }

    public function contributions(string $match): JsonResponse
    {
        $row = $this->findMatch($match);
        if (!$row) {
            return $this->notFound();
        }

        $rows = DB::table('war_contributions as c')
            ->leftJoin('live_viewers as v', 'v.id', '=', 'c.viewer_id')
            ->where('c.match_id', $match)
            ->orderByDesc('c.points')
            ->limit(100)
            ->get([
                'c.viewer_id', 'v.platform_user_id', 'v.display_name',
                'c.side', 'c.likes', 'c.cheers', 'c.gifts', 'c.gift_coins', 'c.points',
            ]);

        return response()->json([
            'success' => true,
            'message' => 'Lay bang dong gop thanh cong.',
            'data' => $rows,
        ]);
    }

    public function snapshot(string $match): JsonResponse
    {
        $row = $this->findMatch($match);
        if (!$row) {
            return $this->notFound();
        }

        $snapshot = DB::table('war_match_snapshots')
            ->where('match_id', $match)
            ->value('snapshot');

        return response()->json([
            'success' => true,
            'message' => 'Lay snapshot thanh cong.',
            'data' => $snapshot ? json_decode($snapshot, true) : null,
        ]);
    }

    public function audits(Request $request): JsonResponse
    {
        $query = DB::table('war_admin_audits as a')
            ->leftJoin('users as u', 'u.id', '=', 'a.user_id')
            ->select(['a.*', 'u.name as user_name', 'u.email as user_email'])
            ->orderByDesc('a.created_at');

        if ($request->filled('match_id')) {
            $query->where('a.match_id', $request->input('match_id'));
        }

        return response()->json([
            'success' => true,
            'message' => 'Lay lich su thao tac thanh cong.',
            'data' => $query->paginate(min(max((int) $request->input('per_page', 20), 1), 100)),
        ]);
    }

    private function findMatch(string $matchId): ?object
    {
        if (!Str::isUuid($matchId)) {
            return null;
        }

        return DB::table('war_matches as m')
            ->join('regions as ra', 'ra.id', '=', 'm.region_a_id')
            ->join('regions as rb', 'rb.id', '=', 'm.region_b_id')
            ->where('m.id', $matchId)
            ->first([
                'm.*',
                'ra.name as region_a_name', 'ra.code as region_a_code',
                'rb.name as region_b_name', 'rb.code as region_b_code',
            ]);
    }

    private function audit(Request $request, ?string $matchId, ?string $sessionId,
                           string $commandType, array $payload, ?string $commandId = null): void
    {
        DB::table('war_admin_audits')->insert([
            'match_id' => $matchId,
            'session_id' => $sessionId,
            'user_id' => $request->user()?->id,
            'command_id' => $commandId ?: (string) Str::uuid(),
            'command_type' => $commandType,
            'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE),
            'result' => 'queued',
            'created_at' => now(),
        ]);
    }

    private function hasRole(Request $request, array $roles): bool
    {
        $role = $request->user()?->role;
        return in_array($role, $roles, true);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Ban khong co quyen truy cap chuc nang nay.',
        ], 403);
    }

    private function notFound(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' => 'Khong tim thay tran dau.',
        ], 404);
    }
}
