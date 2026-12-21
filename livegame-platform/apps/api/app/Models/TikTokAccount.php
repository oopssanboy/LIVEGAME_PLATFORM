<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TikTokAccount extends Model
{
    protected $table = 'tik_tok_accounts';
    protected $fillable = [
        'account_name',
        'unique_id',
        'platform_user_id',
        'status',
        'connection_status',
    ];
}