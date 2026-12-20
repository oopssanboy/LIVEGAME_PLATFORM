<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GpuWorker extends Model
{
    protected $table = 'gpu_workers';

    protected $fillable = [
        'code',
        'hostname',
        'status',
        'max_sessions',
        'active_sessions',
        'capabilities',
        'last_heartbeat_at',
    ];

    protected function casts(): array
    {
        return [
            'max_sessions' => 'integer',
            'active_sessions' => 'integer',
            'capabilities' => 'array',
            'last_heartbeat_at' => 'datetime',
        ];
    }
}
