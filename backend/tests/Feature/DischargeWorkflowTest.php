<?php

namespace Tests\Feature;

use App\Models\Admission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DischargeWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        $this->mockConsoleOutput = false;
        parent::setUp();
    }

    public function test_discharge_requires_ward_access_and_receipt(): void
    {
        $pending = $this->admissionId('001');
        $otherWard = $this->admissionId('006');

        $this->getJson("/api/admissions/$pending/discharge")->assertUnauthorized();
        $this->actingAs(User::where('employee_id', 'WARD001')->firstOrFail());

        $this->getJson("/api/admissions/$otherWard/discharge")->assertForbidden();
        $this->postJson("/api/admissions/$otherWard/discharge/advice")->assertForbidden();
        $this->postJson("/api/admissions/$otherWard/discharge/mark")->assertForbidden();

        $this->getJson("/api/admissions/$pending/discharge")->assertOk()
            ->assertJsonPath('admission.status', Admission::READY)
            ->assertJsonPath('admission.discharge_status', null)
            ->assertJsonPath('discharge', null)
            ->assertJsonCount(0, 'physicians')
            ->assertJsonCount(0, 'discharge_types');
        $this->postJson("/api/admissions/$pending/discharge/advice")->assertConflict();
        $this->postJson("/api/admissions/$pending/discharge/mark")->assertConflict();
        $this->assertDatabaseCount('discharge_records', 0);
    }

    public function test_marking_preserves_advice_and_audits_the_two_staff_actions_separately(): void
    {
        $admission = $this->admissionId('002');
        $uri = "/api/admissions/$admission/discharge";
        $ward = DB::table('wards')->where('code', 'MED')->value('id');
        $adviser = User::where('employee_id', 'WARD001')->firstOrFail();
        $marker = User::where('employee_id', 'WARD002')->firstOrFail();
        $marker->wards()->attach($ward);
        $doctor = DB::table('physicians')->where('code', 'DEMO-PHYS-01')->first();
        $type = DB::table('discharge_types')->where('code', 'REGULAR')->first();
        $mark = ['consulting_doctor_id' => $doctor->id, 'discharge_type_id' => $type->id];

        $this->actingAs($adviser);
        $this->getJson($uri)->assertOk()->assertJsonPath('discharge', null)
            ->assertJsonFragment(['id' => $doctor->id, 'name' => $doctor->name])
            ->assertJsonFragment(['id' => $type->id, 'name' => $type->name]);
        $this->postJson("$uri/mark", $mark)->assertConflict();
        $this->travelTo(now()->setMicrosecond(0));
        $advisedAt = now()->toISOString();
        $this->postJson("$uri/advice")->assertOk()
            ->assertJsonPath('admission.discharge_status', 'advised')
            ->assertJsonPath('discharge.advised_at', $advisedAt)
            ->assertJsonPath('discharge.advised_by', $adviser->name)
            ->assertJsonPath('discharge.marked_at', null);

        $this->travel(2)->minutes();
        $this->actingAs($marker);
        $this->postJson("$uri/advice")->assertOk()
            ->assertJsonPath('discharge.advised_at', $advisedAt)
            ->assertJsonPath('discharge.advised_by', $adviser->name);
        $this->postJson("$uri/mark")->assertUnprocessable()
            ->assertJsonValidationErrors(['consulting_doctor_id', 'discharge_type_id']);
        $this->postJson("$uri/mark", ['consulting_doctor_id' => 9999, 'discharge_type_id' => 9999])
            ->assertUnprocessable()->assertJsonValidationErrors(['consulting_doctor_id', 'discharge_type_id']);

        $markedAt = now()->toISOString();
        $this->postJson("$uri/mark", $mark)->assertOk()
            ->assertJsonPath('admission.discharge_status', 'marked')
            ->assertJsonPath('admission.status', Admission::UNDER_CARE)
            ->assertJsonPath('discharge.advised_by', $adviser->name)
            ->assertJsonPath('discharge.advised_at', $advisedAt)
            ->assertJsonPath('discharge.marked_at', $markedAt)
            ->assertJsonPath('discharge.marked_by', $marker->name)
            ->assertJsonPath('discharge.consulting_doctor_name', $doctor->name)
            ->assertJsonPath('discharge.discharge_type_name', $type->name);

        $this->travel(1)->minute();
        $this->postJson("$uri/mark", $mark)->assertOk()->assertJsonPath('discharge.marked_at', $markedAt);
        $differentType = DB::table('discharge_types')->where('code', 'TRANSFER')->value('id');
        $this->postJson("$uri/mark", array_replace($mark, ['discharge_type_id' => $differentType]))->assertConflict();
        $this->getJson($uri)->assertOk()
            ->assertJsonPath('discharge.marked_at', $markedAt)
            ->assertJsonPath('discharge.discharge_type_id', $type->id);
        $this->getJson("/api/wards/$ward/admissions?search=ADM-260002")->assertOk()
            ->assertJsonPath('admissions.0.discharge_status', 'marked');
        $this->assertDatabaseCount('discharge_records', 1);
        $this->assertDatabaseHas('discharge_records', [
            'admission_id' => $admission,
            'advised_by' => $adviser->id,
            'marked_by' => $marker->id,
        ] + $mark);
    }

    private function admissionId(string $suffix): int
    {
        return DB::table('admissions')->where('admission_number', 'ADM-260'.$suffix)->value('id');
    }
}
