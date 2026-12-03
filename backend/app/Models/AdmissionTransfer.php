<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdmissionTransfer extends Model
{
    public const PENDING = 'pending';

    public const COMPLETED = 'completed';

    public const CANCELLED = 'cancelled';

    public $timestamps = false;
}
