<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('live_events', function (Blueprint $table) {
            $table->id();
            $table->uuid('event_id')->unique();

            $table->foreignId('live_session_id')
                ->constrained()
                ->cascadeOnDelete();

            $table->string('type', 80)->index();
            $table->json('payload');
            $table->timestamp('occurred_at');

            $table->timestamps();

            $table->index(['live_session_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('live_events');
    }
};