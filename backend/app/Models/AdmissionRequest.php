<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdmissionRequest extends Model
{
    public const PENDING = 'pending';

    public const ADMITTED = 'admitted';

    public const CANCELLED = 'cancelled';

    public $timestamps = false;
}
