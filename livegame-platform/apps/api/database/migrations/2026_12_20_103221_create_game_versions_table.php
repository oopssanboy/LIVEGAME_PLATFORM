<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('game_versions', function (Blueprint $table) {
            $table->id();

            $table->foreignId('game_id')
                ->constrained()
                ->cascadeOnDelete();

            $table->string('version', 40);
            $table->string('image_ref', 200);
            $table->json('config')->nullable();
            $table->string('status', 20)->default('active');

            $table->timestamps();

            $table->unique(['game_id', 'version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_versions');
    }
};