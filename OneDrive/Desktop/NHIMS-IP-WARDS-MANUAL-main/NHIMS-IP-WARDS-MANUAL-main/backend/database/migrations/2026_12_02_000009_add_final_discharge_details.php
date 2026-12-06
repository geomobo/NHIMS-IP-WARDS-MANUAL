<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const STATUSES = ['ready_for_admission', 'under_ip_care'];

    public function up(): void
    {
        $this->allowStatuses([...self::STATUSES, 'discharged']);

        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->timestampTz('discharge_date')->nullable();
            $table->timestampTz('discharged_at')->nullable();
            $table->foreignId('discharged_by')->nullable()->constrained('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('discharge_records', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('discharged_by');
            $table->dropColumn(['discharge_date', 'discharged_at']);
        });

        $this->allowStatuses(self::STATUSES);
    }

    /**
     * Replace the allowed values of admissions.status.
     */
    private function allowStatuses(array $statuses): void
    {
        // Laravel stores this enum as a varchar with a check constraint. PostgreSQL cannot
        // change that constraint through a column change, so replace it directly.
        if (DB::getDriverName() === 'pgsql') {
            $allowed = implode(', ', array_map(fn (string $status) => "'$status'", $statuses));
            DB::statement('alter table admissions drop constraint if exists admissions_status_check');
            DB::statement("alter table admissions add constraint admissions_status_check check (status in ($allowed))");

            return;
        }

        Schema::table('admissions', function (Blueprint $table) use ($statuses): void {
            $table->enum('status', $statuses)->default('ready_for_admission')->change();
        });
    }
};
