<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Game extends Model
{
    protected $table = 'games';

    protected $fillable = [
        'code',
        'name',
        'engine_type',
        'status',
    ];

    public function versions(): HasMany
    {
        return $this->hasMany(GameVersion::class);
    }
}