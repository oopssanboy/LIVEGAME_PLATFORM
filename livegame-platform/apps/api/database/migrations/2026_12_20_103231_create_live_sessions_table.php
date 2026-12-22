<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('live_sessions', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();

            $table->foreignId('tiktok_account_id')
                ->constrained('tik_tok_accounts');

            $table->foreignId('game_version_id')
                ->constrained();

            $table->foreignId('gpu_worker_id')
                ->nullable()
                ->constrained();

            $table->string('state', 30)->default('CREATED')->index();
            $table->string('runtime_container_id', 120)->nullable();
            $table->string('stream_url', 200)->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->json('meta')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('live_sessions');
    }
};