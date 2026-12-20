<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // 1. TikTok Accounts
        Schema::table('tik_tok_accounts', function (Blueprint $table) {
            $table->string('account_name', 120);
            $table->string('unique_id', 120)->index();
            $table->string('platform_user_id', 120)->nullable();
            $table->string('status', 20)->default('active');
            $table->string('connection_status', 30)->default('disconnected');
        });

        // 2. Games
        Schema::table('games', function (Blueprint $table) {
            $table->string('code', 80)->unique();
            $table->string('name', 160);
            $table->string('engine_type', 40);
            $table->string('status', 20)->default('active');
        });

        // 3. Game Versions
        Schema::table('game_versions', function (Blueprint $table) {
            $table->foreignId('game_id');
            $table->string('version', 40);
            $table->string('image_ref', 200);
            $table->json('config')->nullable();
            $table->string('status', 20)->default('active');

            $table->unique(['game_id', 'version']);
        });

        Schema::table('game_versions', function (Blueprint $table) {
            $table->foreign('game_id')
                ->references('id')
                ->on('games')
                ->cascadeOnDelete();
        });

        // 4. GPU Workers
        Schema::table('gpu_workers', function (Blueprint $table) {
            $table->string('code', 80)->unique();
            $table->string('hostname', 200);
            $table->string('status', 20)->default('online');
            $table->integer('max_sessions')->default(4);
            $table->integer('active_sessions')->default(0);
            $table->json('capabilities')->nullable();
            $table->timestamp('last_heartbeat_at')->nullable();
        });

        // 5. Live Sessions
        Schema::table('live_sessions', function (Blueprint $table) {
            $table->uuid('uuid')->unique();

            $table->foreignId('tiktok_account_id');
            $table->foreignId('game_version_id');
            $table->foreignId('gpu_worker_id')->nullable();

            $table->string('state', 30)->default('CREATED')->index();
            $table->string('runtime_container_id', 120)->nullable();
            $table->string('stream_url', 200)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->json('meta')->nullable();
        });

        Schema::table('live_sessions', function (Blueprint $table) {
            $table->foreign('tiktok_account_id')
                ->references('id')
                ->on('tik_tok_accounts');

            $table->foreign('game_version_id')
                ->references('id')
                ->on('game_versions');

            $table->foreign('gpu_worker_id')
                ->references('id')
                ->on('gpu_workers');
        });

        // 6. Live Events
        Schema::table('live_events', function (Blueprint $table) {
            $table->uuid('event_id')->unique();
            $table->foreignId('live_session_id');
            $table->string('type', 80)->index();
            $table->json('payload');
            $table->timestamp('occurred_at');

            $table->index(['live_session_id', 'type']);
        });

        Schema::table('live_events', function (Blueprint $table) {
            $table->foreign('live_session_id')
                ->references('id')
                ->on('live_sessions')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('live_events', function (Blueprint $table) {
            $table->dropForeign(['live_session_id']);
            $table->dropColumn([
                'event_id',
                'live_session_id',
                'type',
                'payload',
                'occurred_at',
            ]);
        });

        Schema::table('live_sessions', function (Blueprint $table) {
            $table->dropForeign(['tiktok_account_id']);
            $table->dropForeign(['game_version_id']);
            $table->dropForeign(['gpu_worker_id']);

            $table->dropColumn([
                'uuid',
                'tiktok_account_id',
                'game_version_id',
                'gpu_worker_id',
                'state',
                'runtime_container_id',
                'stream_url',
                'started_at',
                'ended_at',
                'meta',
            ]);
        });

        Schema::table('gpu_workers', function (Blueprint $table) {
            $table->dropColumn([
                'code',
                'hostname',
                'status',
                'max_sessions',
                'active_sessions',
                'capabilities',
                'last_heartbeat_at',
            ]);
        });

        Schema::table('game_versions', function (Blueprint $table) {
            $table->dropForeign(['game_id']);
            $table->dropColumn([
                'game_id',
                'version',
                'image_ref',
                'config',
                'status',
            ]);
        });

        Schema::table('games', function (Blueprint $table) {
            $table->dropColumn([
                'code',
                'name',
                'engine_type',
                'status',
            ]);
        });

        Schema::table('tik_tok_accounts', function (Blueprint $table) {
            $table->dropColumn([
                'account_name',
                'unique_id',
                'platform_user_id',
                'status',
                'connection_status',
            ]);
        });
    }
};
