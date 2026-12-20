<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('gpu_workers', function (Blueprint $table) {
            $table->id();
            $table->string('code', 80)->unique();
            $table->string('hostname', 200);
            $table->string('status', 20)->default('online');
            $table->integer('max_sessions')->default(4);
            $table->integer('active_sessions')->default(0);
            $table->json('capabilities')->nullable();
            $table->timestamp('last_heartbeat_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('gpu_workers');
    }
};