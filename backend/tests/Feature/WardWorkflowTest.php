<?php

namespace Tests\Feature;

use App\Models\Admission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class WardWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        $this->mockConsoleOutput = false;
        parent::setUp();
    }

    public function test_login_limits_ward_and_admission_access(): void
    {
        $medicalWard = $this->wardId('MED');
        $surgicalWard = $this->wardId('SURG');
        $surgicalAdmission = $this->admissionId('005');

        $this->getJson('/api/session')->assertOk()->assertExactJson(['user' => null, 'wards' => []]);
        $this->getJson("/api/wards/$medicalWard/admissions")->assertUnauthorized();
        $this->postJson('/api/login', ['employee_id' => 'WARD001', 'password' => 'bad-password'])
            ->assertUnprocessable();
        $this->postJson('/api/login', ['employee_id' => 'ward001', 'password' => 'ward-demo-2026'])
            ->assertOk()->assertJsonPath('user.employee_id', 'WARD001')
            ->assertJsonCount(1, 'wards')->assertJsonPath('wards.0.id', $medicalWard);

        $this->getJson("/api/wards/$surgicalWard/admissions")->assertForbidden();
        $this->postJson("/api/admissions/$surgicalAdmission/receive")->assertForbidden();
        $this->getJson("/api/admissions/$surgicalAdmission/orders")->assertForbidden();
        $this->postJson("/api/admissions/$surgicalAdmission/orders")->assertForbidden();
        $this->postJson('/api/logout')->assertNoContent();
        $this->getJson("/api/wards/$medicalWard/admissions")->assertUnauthorized();
    }

    public function test_filter_and_search_only_return_matching_admissions_in_the_selected_ward(): void
    {
        $medicalWard = $this->wardId('MED');
        $this->actingAs(User::where('employee_id', 'WARD001')->firstOrFail());

        $this->getJson("/api/wards/$medicalWard/admissions?status=".Admission::READY)
            ->assertOk()->assertJsonCount(2, 'admissions')
            ->assertJsonPath('admissions.0.admission_number', 'ADM-260001')
            ->assertJsonPath('admissions.1.admission_number', 'ADM-260003');
        $this->getJson("/api/wards/$medicalWard/admissions?search=lim")
            ->assertOk()->assertJsonCount(1, 'admissions')
            ->assertJsonPath('admissions.0.status', Admission::UNDER_CARE);
        $this->getJson("/api/wards/$medicalWard/admissions?search=%25")
            ->assertOk()->assertJsonCount(0, 'admissions');
    }

    public function test_receiving_records_staff_and_time_once_and_unlocks_orders(): void
    {
        $staff = User::where('employee_id', 'WARD001')->firstOrFail();
        $medicalWard = $this->wardId('MED');
        $admission = $this->admissionId('001');
        $this->actingAs($staff);

        $this->getJson("/api/admissions/$admission/orders")->assertOk()->assertJsonCount(0, 'catalog');
        $this->postJson("/api/admissions/$admission/orders")->assertConflict();
        $this->postJson("/api/admissions/$admission/receive")->assertOk()
            ->assertJsonPath('admission.status', Admission::UNDER_CARE)
            ->assertJsonPath('admission.received_by', $staff->name)
            ->assertJsonStructure(['admission' => ['received_at']]);
        $this->postJson("/api/admissions/$admission/receive")->assertConflict();
        $this->assertSame(1, DB::table('admission_events')->where('admission_id', $admission)->count());

        $this->getJson("/api/wards/$medicalWard/admissions?search=260001")->assertOk()
            ->assertJsonPath('admissions.0.status', Admission::UNDER_CARE);
        $this->getJson("/api/admissions/$admission/orders")->assertOk()
            ->assertJsonPath('admission.id', $admission)
            ->assertJsonFragment(['type' => 'diagnostic'])
            ->assertJsonFragment(['type' => 'drug'])
            ->assertJsonFragment(['type' => 'supply']);
    }

    public function test_orders_use_the_selected_admission_and_are_safe_to_retry(): void
    {
        $this->actingAs(User::where('employee_id', 'WARD001')->firstOrFail());
        $admission = $this->admissionId('002');
        $drug = DB::table('catalog_items')->where('type', 'drug')->value('id');
        $supply = DB::table('catalog_items')->where('type', 'supply')->value('id');
        $diagnostic = DB::table('catalog_items')->where('type', 'diagnostic')->value('id');
        $url = "/api/admissions/$admission/orders";
        $payload = [
            'type' => 'drug',
            'request_key' => 'test-drug-order',
            'items' => [['catalog_item_id' => $drug, 'quantity' => 2, 'frequency' => 'Test frequency']],
        ];

        $invalid = $payload;
        $invalid['items'][] = ['catalog_item_id' => $supply, 'quantity' => 1, 'frequency' => 'Test frequency'];
        $this->postJson($url, $invalid)->assertUnprocessable()->assertJsonValidationErrors('items.1.catalog_item_id');
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);

        $saved = $this->postJson($url, $payload)->assertCreated()
            ->assertJsonPath('order.admission_id', $admission)
            ->assertJsonPath('order.items.0.instructions', null)
            ->assertJsonPath('order.items.0.quantity', 2)
            ->json('order.id');
        $this->postJson($url, $payload)->assertOk()->assertJsonPath('order.id', $saved);
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'orders')
            ->assertJsonPath('orders.0.items.0.frequency', 'Test frequency');

        $payload['items'][0]['quantity'] = 3;
        $this->postJson($url, $payload)->assertConflict();
        $this->assertDatabaseCount('orders', 1);

        $payload['request_key'] = 'test-drug-order-with-instructions';
        $payload['items'][0]['frequency'] = 'Twice daily';
        $payload['items'][0]['instructions'] = 'Synthetic instruction for testing';
        $this->postJson($url, $payload)->assertCreated();
        $this->getJson($url)->assertOk()
            ->assertJsonPath('orders.0.items.0.frequency', 'Twice daily')
            ->assertJsonPath('orders.0.items.0.quantity', 3)
            ->assertJsonPath('orders.0.items.0.instructions', 'Synthetic instruction for testing');

        $this->postJson($url, ['type' => 'diagnostic', 'request_key' => 'test-diagnostic-order', 'items' => [
            ['catalog_item_id' => $diagnostic],
        ]])->assertCreated()->assertJsonPath('order.items.0.quantity', 1);
        $this->postJson($url, ['type' => 'supply', 'request_key' => 'test-supply-order', 'items' => [
            ['catalog_item_id' => $supply, 'quantity' => 0],
        ]])->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
        $this->postJson($url, ['type' => 'supply', 'request_key' => 'test-supply-order', 'items' => [
            ['catalog_item_id' => $supply, 'quantity' => 3],
        ]])->assertCreated()->assertJsonPath('order.items.0.quantity', 3);

        $otherAdmission = $this->admissionId('004');
        $this->getJson("/api/admissions/$otherAdmission/orders")->assertOk()->assertJsonCount(0, 'orders');
    }

    public function test_diagnostic_services_from_different_catalog_groups_save_as_one_order(): void
    {
        $this->actingAs(User::where('employee_id', 'WARD001')->firstOrFail());
        $admission = $this->admissionId('002');
        $url = "/api/admissions/$admission/orders";
        $catalog = collect($this->getJson($url)->assertOk()
            ->assertJsonPath('frequency_options.0', 'Once')->json('catalog'))->keyBy('code');

        $this->assertSame('Laboratory', $catalog['LAB-CBC']['department']);
        $this->assertSame('Clinical Laboratory', $catalog['LAB-CBC']['service_center']);
        $this->assertSame('Ultrasound', $catalog['US-ABD']['service_center']);
        $this->assertSame('CT Scan', $catalog['CT-HEAD']['service_center']);

        $payload = ['type' => 'diagnostic', 'request_key' => 'test-multi-service-order', 'items' => [
            ['catalog_item_id' => $catalog['LAB-CBC']['id']],
            ['catalog_item_id' => $catalog['US-ABD']['id']],
        ]];
        $order = $this->postJson($url, $payload)->assertCreated()->json('order');
        $payload['items'] = array_reverse($payload['items']);
        $this->postJson($url, $payload)->assertOk()->assertJsonPath('order.id', $order['id']);

        $this->getJson($url)->assertOk()->assertJsonCount(1, 'orders')
            ->assertJsonCount(2, 'orders.0.items')
            ->assertJsonPath('orders.0.admission_id', $admission)
            ->assertJsonPath('orders.0.items.0.code', 'LAB-CBC')
            ->assertJsonPath('orders.0.items.1.code', 'US-ABD');
    }

    private function wardId(string $code): int
    {
        return DB::table('wards')->where('code', $code)->value('id');
    }

    private function admissionId(string $suffix): int
    {
        return DB::table('admissions')->where('admission_number', 'ADM-260'.$suffix)->value('id');
    }
}
