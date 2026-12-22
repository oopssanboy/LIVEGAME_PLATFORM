<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tik_tok_accounts', function (Blueprint $table) {
            $table->id();
            $table->string('account_name', 120);
            $table->string('unique_id', 120)->index();
            $table->string('platform_user_id', 120)->nullable();
            $table->string('status', 20)->default('active');
            $table->string('connection_status', 30)->default('disconnected');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tik_tok_accounts');
    }
};