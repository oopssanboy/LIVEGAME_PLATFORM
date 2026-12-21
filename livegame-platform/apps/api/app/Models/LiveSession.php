<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LiveSession extends Model
{
    protected $table = 'live_sessions';

    protected $fillable = [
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
    ];

    protected function casts(): array
    {
        return [
            'meta' => 'array',
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function tiktokAccount(): BelongsTo
    {
        return $this->belongsTo(TikTokAccount::class);
    }

    public function gameVersion(): BelongsTo
    {
        return $this->belongsTo(GameVersion::class);
    }

    public function gpuWorker(): BelongsTo
    {
        return $this->belongsTo(GpuWorker::class);
    }
    public function events(): HasMany
    {
        return $this->hasMany(LiveEvent::class)->orderByDesc('id');
    }
}
