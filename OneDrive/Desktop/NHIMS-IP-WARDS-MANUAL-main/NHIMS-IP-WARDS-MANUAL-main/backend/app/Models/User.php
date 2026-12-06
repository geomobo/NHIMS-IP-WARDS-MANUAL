<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;

#[Fillable(['name', 'employee_id', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
        ];
    }

    public function wards(): BelongsToMany
    {
        return $this->belongsToMany(Ward::class, 'user_wards');
    }

    /** Allow the request when the user is assigned to at least one of the given wards. */
    public function authorizeWard(int ...$wards): void
    {
        abort_unless($this->wards()->whereKey($wards)->exists(), 403, 'You do not have access to this ward.');
    }
}
