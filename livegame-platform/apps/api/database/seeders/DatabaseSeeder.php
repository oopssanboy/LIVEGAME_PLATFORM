<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => env('ADMIN_EMAIL', 'quan@gmail.com')],
            [
                'name' => 'Admin QUAN',
                'password' => Hash::make(env('ADMIN_PASSWORD', 'root')),
                'role' => 'super_admin',
                'is_active' => true,
            ]
        );
    }
}
