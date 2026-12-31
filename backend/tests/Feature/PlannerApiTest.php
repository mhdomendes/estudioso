<?php

namespace Tests\Feature;

use App\Models\StudyMaterial;
use App\Models\StudyPhase;
use App\Models\StudyPlan;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PlannerApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_dashboard_reports_empty_state_without_a_plan(): void
    {
        $this->getJson('/api/dashboard')
            ->assertOk()
            ->assertExactJson(['plan' => null, 'stats' => null]);
    }

    public function test_database_backup_requires_postgresql(): void
    {
        $this->getJson('/api/backup')
            ->assertStatus(501)
            ->assertJsonPath('message', 'O download de backup .dump está disponível apenas para PostgreSQL.');
    }

    public function test_session_can_be_created_and_marked_complete(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano de teste',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $session = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 90,
            'topic' => 'Revisão de matemática',
        ])->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('topic', 'Revisão de matemática')
            ->json('id');

        $this->patchJson("/api/sessions/{$session}", ['status' => 'completed'])
            ->assertOk()
            ->assertJsonPath('status', 'completed');

        $this->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.sessions', 1)
            ->assertJsonPath('stats.completed_sessions', 1)
            ->assertJsonPath('stats.completed_hours', 1.5)
            ->assertJsonPath('stats.progress', 100);
    }

    public function test_plan_can_be_updated(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano original',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $this->patchJson("/api/plans/{$plan->id}", [
            'name' => 'Plano atualizado',
            'period_start' => '2026-01-10',
            'period_end' => '2026-03-10',
            'schedule' => ['Seg' => 3, 'Qua' => 2],
        ])
            ->assertOk()
            ->assertJsonPath('name', 'Plano atualizado')
            ->assertJsonPath('schedule.Seg', 3);

        $this->assertDatabaseHas('study_plans', [
            'id' => $plan->id,
            'name' => 'Plano atualizado',
            'period_start' => '2026-01-10 00:00:00',
            'period_end' => '2026-03-10 00:00:00',
        ]);
    }

    public function test_session_timer_and_notes_are_persisted_until_completion(): void
    {
        $this->travelTo(Carbon::parse('2026-12-25 09:00:00'));
        $plan = StudyPlan::create([
            'name' => 'Plano de teste',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-12-25',
            'duration_minutes' => 60,
            'topic' => 'Revisão',
        ])->assertCreated()->json('id');

        $this->postJson("/api/sessions/{$sessionId}/progress", ['action' => 'start'])
            ->assertOk()
            ->assertJsonPath('status', 'not_completed');

        $this->travel(90)->seconds();
        $this->postJson("/api/sessions/{$sessionId}/progress", ['action' => 'pause'])
            ->assertOk()
            ->assertJsonPath('elapsed_seconds', 90)
            ->assertJsonPath('timer_started_at', null);

        $this->patchJson("/api/sessions/{$sessionId}", ['notes' => 'Rever os exemplos'])
            ->assertOk()
            ->assertJsonPath('notes', 'Rever os exemplos');

        $this->postJson("/api/sessions/{$sessionId}/progress", ['action' => 'complete'])
            ->assertOk()
            ->assertJsonPath('status', 'completed')
            ->assertJsonPath('elapsed_seconds', 90)
            ->assertJsonPath('timer_started_at', null)
            ->assertJsonPath('notes', 'Rever os exemplos');
    }

    public function test_session_checklist_items_are_saved_and_validated(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano de teste',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Revisão',
        ])->assertCreated()->json('id');
        $checklist = [
            ['id' => 'task-1', 'text' => 'Ler o capítulo', 'completed' => true],
            ['id' => 'task-2', 'text' => 'Resolver exercícios', 'completed' => false],
        ];

        $this->patchJson("/api/sessions/{$sessionId}", ['checklist' => $checklist])
            ->assertOk()
            ->assertJsonPath('checklist', $checklist);

        $this->getJson('/api/sessions')
            ->assertOk()
            ->assertJsonPath('0.checklist', $checklist);

        $this->patchJson("/api/sessions/{$sessionId}", [
            'checklist' => [['id' => 'task-1', 'text' => '', 'completed' => false]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('checklist.0.text');

        $this->patchJson("/api/sessions/{$sessionId}", ['checklist' => []])
            ->assertOk()
            ->assertJsonPath('checklist', []);
    }

    public function test_session_progress_response_keeps_all_related_materials(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com materiais',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);
        $firstMaterial = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Primeiro material',
            'url' => 'https://example.com/first',
            'kind' => 'link',
        ]);
        $secondMaterial = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Segundo material',
            'url' => 'https://example.com/second',
            'kind' => 'link',
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Estudar com materiais',
            'material_ids' => [$firstMaterial->id, $secondMaterial->id],
            'study_material_id' => $firstMaterial->id,
        ])->assertCreated()->json('id');

        $this->postJson("/api/sessions/{$sessionId}/progress", ['action' => 'start'])
            ->assertOk()
            ->assertJsonCount(2, 'materials')
            ->assertJsonPath('materials.0.id', $firstMaterial->id)
            ->assertJsonPath('materials.1.id', $secondMaterial->id);
    }

    public function test_session_details_can_be_updated_without_changing_its_status(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano de teste',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 90,
            'topic' => 'Tema original',
        ])->assertCreated()->json('id');

        $this->patchJson("/api/sessions/{$sessionId}", [
            'study_plan_id' => $plan->id,
            'study_phase_id' => null,
            'scheduled_date' => '2026-01-06',
            'duration_minutes' => 45,
            'topic' => 'Tema atualizado',
            'focus' => 'História',
            'goal' => 'Revisar a matéria',
            'activities' => 'Leitura e resumo',
            'exercises' => 'Questões de revisão',
        ])->assertOk()
            ->assertJsonPath('topic', 'Tema atualizado')
            ->assertJsonPath('duration_minutes', 45)
            ->assertJsonPath('status', 'pending');

        $this->assertDatabaseHas('study_sessions', [
            'id' => $sessionId,
            'scheduled_date' => '2026-01-06 00:00:00',
            'focus' => 'História',
            'goal' => 'Revisar a matéria',
            'activities' => 'Leitura e resumo',
            'exercises' => 'Questões de revisão',
        ]);
    }

    public function test_replanning_redistributes_all_pending_sessions_on_planned_days(): void
    {
        $this->travelTo(Carbon::parse('2026-12-24 12:00:00'));
        $plan = StudyPlan::create([
            'name' => 'Plano semanal',
            'period_start' => '2026-12-01',
            'period_end' => '2027-01-31',
            'schedule' => ['Seg' => 2, 'Ter' => 1],
        ]);
        $createSession = fn (string $date, int $minutes, string $topic) => $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => $date,
            'duration_minutes' => $minutes,
            'topic' => $topic,
        ])->assertCreated()->json('id');

        $firstOverdueId = $createSession('2026-12-07', 60, 'Sessão atrasada 1');
        $secondOverdueId = $createSession('2026-12-08', 60, 'Sessão atrasada 2');
        $completedOverdueId = $createSession('2026-12-09', 30, 'Sessão concluída');
        $this->patchJson("/api/sessions/{$completedOverdueId}", ['status' => 'completed'])->assertOk();
        $futureSessionId = $createSession('2027-01-05', 60, 'Sessão futura');
        $notCompletedSessionId = $createSession('2026-12-28', 30, 'Sessão não finalizada');
        $this->patchJson("/api/sessions/{$notCompletedSessionId}", ['status' => 'not_completed'])->assertOk();

        $this->postJson('/api/sessions/replan', ['plan_ids' => [$plan->id]])
            ->assertOk()
            ->assertJsonPath('updated', 3)
            ->assertJsonPath('pending', 3);

        $this->assertDatabaseHas('study_sessions', ['id' => $firstOverdueId, 'scheduled_date' => '2026-12-28 00:00:00', 'status' => 'pending']);
        $this->assertDatabaseHas('study_sessions', ['id' => $secondOverdueId, 'scheduled_date' => '2026-12-29 00:00:00', 'status' => 'pending']);
        $this->assertDatabaseHas('study_sessions', ['id' => $completedOverdueId, 'scheduled_date' => '2026-12-09 00:00:00', 'status' => 'completed']);
        $this->assertDatabaseHas('study_sessions', ['id' => $futureSessionId, 'scheduled_date' => '2027-01-04 00:00:00', 'status' => 'pending']);
        $this->assertDatabaseHas('study_sessions', ['id' => $notCompletedSessionId, 'scheduled_date' => '2026-12-28 00:00:00', 'status' => 'not_completed']);
    }

    public function test_replanning_can_use_today_when_it_is_a_planned_study_day(): void
    {
        $this->travelTo(Carbon::parse('2026-12-28 08:00:00'));
        $plan = StudyPlan::create([
            'name' => 'Plano de segunda-feira',
            'period_start' => '2026-12-01',
            'period_end' => '2027-01-31',
            'schedule' => ['Seg' => 2],
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-12-07',
            'duration_minutes' => 60,
            'topic' => 'Sessão atrasada',
        ])->assertCreated()->json('id');

        $this->postJson('/api/sessions/replan', ['plan_ids' => [$plan->id]])
            ->assertOk()
            ->assertJsonPath('updated', 1);

        $this->assertDatabaseHas('study_sessions', [
            'id' => $sessionId,
            'scheduled_date' => '2026-12-28 00:00:00',
            'status' => 'pending',
        ]);
    }

    public function test_replanning_reports_sessions_that_exceed_daily_capacity_without_moving_them(): void
    {
        $this->travelTo(Carbon::parse('2026-12-24 12:00:00'));
        $plan = StudyPlan::create([
            'name' => 'Plano com limite menor',
            'period_start' => '2026-12-01',
            'period_end' => '2027-01-31',
            'schedule' => ['Seg' => 1],
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-12-07',
            'duration_minutes' => 90,
            'topic' => 'Sessão longa',
        ])->assertCreated()->json('id');

        $this->postJson('/api/sessions/replan', ['plan_ids' => [$plan->id]])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'A sessão "Sessão longa" excede as horas disponíveis por dia no plano "Plano com limite menor".');

        $this->assertDatabaseHas('study_sessions', ['id' => $sessionId, 'scheduled_date' => '2026-12-07 00:00:00', 'status' => 'pending']);
    }

    public function test_plan_phase_and_material_can_be_registered(): void
    {
        $planId = $this->postJson('/api/plans', [
            'name' => 'Plano de idiomas',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 1.5, 'Qua' => 2],
        ])->assertCreated()
            ->assertJsonPath('name', 'Plano de idiomas')
            ->json('id');

        $phaseId = $this->postJson('/api/phases', [
            'study_plan_id' => $planId,
            'name' => 'Vocabulário',
            'order_index' => 1,
        ])->assertCreated()
            ->assertJsonPath('name', 'Vocabulário')
            ->json('id');

        $this->postJson('/api/materials', [
            'study_plan_id' => $planId,
            'study_phase_id' => $phaseId,
            'title' => 'Dicionário online',
            'url' => 'https://example.com/dictionary',
            'kind' => 'link',
        ])->assertCreated()
            ->assertJsonPath('title', 'Dicionário online')
            ->assertJsonPath('phase.id', $phaseId);

        $this->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('plan.id', $planId)
            ->assertJsonPath('stats.weekly_hours', 3.5);
    }

    public function test_deleting_a_plan_also_deletes_its_related_data(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano para exclusão',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $phaseId = $this->postJson('/api/phases', [
            'study_plan_id' => $plan->id,
            'name' => 'Fase vinculada',
        ])->assertCreated()->json('id');

        $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phaseId,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Sessão vinculada',
        ])->assertCreated();

        $this->postJson('/api/materials', [
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phaseId,
            'title' => 'Material vinculado',
            'url' => 'https://example.com/material',
            'kind' => 'link',
        ])->assertCreated();

        $this->deleteJson("/api/plans/{$plan->id}")
            ->assertNoContent();

        $this->getJson('/api/plans')->assertExactJson([]);
        $this->getJson('/api/phases')->assertExactJson([]);
        $this->getJson('/api/sessions')->assertExactJson([]);
        $this->getJson('/api/materials')->assertExactJson([]);
    }

    public function test_sessions_can_be_deleted_for_selected_plans_without_deleting_other_data(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano para limpar sessões',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 2],
        ]);
        $otherPlan = StudyPlan::create([
            'name' => 'Plano preservado',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Ter' => 1],
        ]);
        $phase = StudyPhase::create([
            'study_plan_id' => $plan->id,
            'name' => 'Fase preservada',
            'order_index' => 1,
            'color' => '#7667e8',
        ]);
        $material = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Material preservado',
            'url' => 'https://example.com/material',
            'kind' => 'link',
        ]);

        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'study_material_id' => $material->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Sessão para excluir',
        ])->assertCreated()->json('id');
        $otherSessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $otherPlan->id,
            'scheduled_date' => '2026-01-06',
            'duration_minutes' => 60,
            'topic' => 'Sessão a preservar',
        ])->assertCreated()->json('id');

        $this->deleteJson('/api/sessions', ['plan_ids' => [$plan->id]])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        $this->assertDatabaseMissing('study_sessions', ['id' => $sessionId]);
        $this->assertDatabaseHas('study_sessions', ['id' => $otherSessionId, 'topic' => 'Sessão a preservar']);
        $this->assertDatabaseHas('study_phases', ['id' => $phase->id]);
        $this->assertDatabaseHas('study_materials', ['id' => $material->id]);
    }

    public function test_phases_can_be_imported_with_random_colors(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com fases',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 2],
        ]);

        $this->postJson('/api/phases/import', [
            'study_plan_id' => $plan->id,
            'phases' => [
                ['name' => 'Fundamentos', 'description' => 'Conceitos básicos'],
                ['name' => 'Prática'],
            ],
        ])->assertCreated()->assertJsonPath('created', 2);

        $phases = StudyPhase::where('study_plan_id', $plan->id)->orderBy('order_index')->get();
        $this->assertSame(['Fundamentos', 'Prática'], $phases->pluck('name')->all());
        $this->assertSame('Conceitos básicos', $phases[0]->description);
        foreach ($phases as $phase) {
            $this->assertMatchesRegularExpression('/^#[0-9a-fA-F]{6}$/', $phase->color);
        }

        $this->postJson('/api/phases/import', [
            'study_plan_id' => $plan->id,
            'phases' => [['description' => 'Nome ausente']],
        ])->assertUnprocessable()->assertJsonValidationErrors('phases.0.name');

        $this->assertDatabaseCount('study_phases', 2);
    }

    public function test_phase_can_be_updated_and_deleted_without_deleting_its_sessions(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com fase editável',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 2],
        ]);
        $phase = StudyPhase::create([
            'study_plan_id' => $plan->id,
            'name' => 'Fase original',
            'description' => 'Descrição original',
            'order_index' => 1,
            'color' => '#7667e8',
        ]);
        $sessionId = $this->postJson('/api/sessions', [
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Sessão preservada',
        ])->assertCreated()->json('id');

        $this->patchJson("/api/phases/{$phase->id}", [
            'name' => 'Fase atualizada',
            'description' => 'Descrição atualizada',
            'color' => '#22d3ee',
        ])->assertOk()
            ->assertJsonPath('name', 'Fase atualizada')
            ->assertJsonPath('description', 'Descrição atualizada')
            ->assertJsonPath('color', '#22d3ee');

        $this->deleteJson("/api/phases/{$phase->id}")->assertNoContent();
        $this->assertDatabaseMissing('study_phases', ['id' => $phase->id]);
        $this->assertDatabaseHas('study_sessions', [
            'id' => $sessionId,
            'topic' => 'Sessão preservada',
            'study_phase_id' => null,
        ]);
    }

    public function test_sessions_can_be_imported_with_optional_phase_and_material(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com sessões importadas',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 2],
        ]);
        $phase = StudyPhase::create([
            'study_plan_id' => $plan->id,
            'name' => 'Fundamentos',
            'order_index' => 1,
            'color' => '#7667e8',
        ]);
        $material = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Apostila',
            'url' => 'https://example.com/apostila',
            'kind' => 'link',
        ]);

        $this->postJson('/api/sessions/import', [
            'study_plan_id' => $plan->id,
            'sessions' => [
                [
                    'scheduled_date' => '2026-01-05',
                    'duration_minutes' => 60,
                    'topic' => 'Introdução',
                    'focus' => 'Matemática',
                    'study_phase_id' => $phase->id,
                    'goal' => 'Entender os conceitos',
                    'activities' => 'Leitura e revisão',
                    'study_material_id' => $material->id,
                ],
                [
                    'scheduled_date' => '2026-01-06',
                    'duration_minutes' => 45,
                    'topic' => 'Exercícios',
                    'notes' => 'Apostila ainda não cadastrada',
                ],
            ],
        ])->assertCreated()->assertJsonPath('created', 2);

        $this->assertDatabaseHas('study_sessions', [
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'study_material_id' => $material->id,
            'scheduled_date' => '2026-01-05',
            'duration_minutes' => 60,
            'topic' => 'Introdução',
            'focus' => 'Matemática',
            'goal' => 'Entender os conceitos',
            'activities' => 'Leitura e revisão',
        ]);
        $this->assertDatabaseHas('study_sessions', [
            'study_plan_id' => $plan->id,
            'topic' => 'Exercícios',
            'notes' => 'Apostila ainda não cadastrada',
            'study_material_id' => null,
            'status' => 'pending',
        ]);
        $this->assertDatabaseHas('study_sessions', [
            'study_plan_id' => $plan->id,
            'scheduled_date' => '2026-01-06',
            'topic' => 'Exercícios',
            'status' => 'pending',
        ]);

        $otherPlan = StudyPlan::create([
            'name' => 'Outro plano',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Ter' => 1],
        ]);
        $otherPhase = StudyPhase::create([
            'study_plan_id' => $otherPlan->id,
            'name' => 'Outra fase',
            'order_index' => 1,
            'color' => '#7667e8',
        ]);

        $this->postJson('/api/sessions/import', [
            'study_plan_id' => $plan->id,
            'sessions' => [[
                'scheduled_date' => '2026-01-07',
                'duration_minutes' => 60,
                'topic' => 'Fase inválida',
                'study_phase_id' => $otherPhase->id,
            ]],
        ])->assertUnprocessable()->assertJsonValidationErrors('sessions.0.study_phase_id');

        $this->assertDatabaseCount('study_sessions', 2);
    }

    public function test_pdf_material_can_be_uploaded_and_opened(): void
    {
        Storage::fake('public');
        $plan = StudyPlan::create([
            'name' => 'Plano com PDF',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $response = $this->post('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'Guia de revisão',
            'file' => UploadedFile::fake()->create('guia.pdf', 128, 'application/pdf'),
            'kind' => 'pdf',
        ]);

        $response->assertCreated()->assertJsonPath('kind', 'pdf');
        $path = $response->json('url');
        Storage::disk('public')->assertExists($path);

        $this->get("/api/materials/{$response->json('id')}/file")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
    }

    public function test_pdf_upload_limit_is_30_megabytes(): void
    {
        Storage::fake('public');
        $plan = StudyPlan::create([
            'name' => 'Plano com limite de PDF',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $this->post('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'PDF no limite',
            'file' => UploadedFile::fake()->create('limite.pdf', 30 * 1024, 'application/pdf'),
            'kind' => 'pdf',
        ])->assertCreated();

        $this->post('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'PDF acima do limite',
            'file' => UploadedFile::fake()->create('acima.pdf', 30 * 1024 + 1, 'application/pdf'),
            'kind' => 'pdf',
        ])->assertUnprocessable()->assertJsonValidationErrors('file');
    }

    public function test_material_can_be_updated_and_deleted_with_its_pdf(): void
    {
        Storage::fake('public');
        $plan = StudyPlan::create([
            'name' => 'Plano com PDF',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);
        $oldFile = UploadedFile::fake()->create('antigo.pdf', 128, 'application/pdf');
        $oldPath = $oldFile->store('materials', 'public');
        $material = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Material antigo',
            'url' => $oldPath,
            'kind' => 'pdf',
        ]);

        $this->post("/api/materials/{$material->id}", [
            '_method' => 'PATCH',
            'title' => 'Material atualizado',
            'kind' => 'pdf',
        ])->assertOk()->assertJsonPath('title', 'Material atualizado');
        Storage::disk('public')->assertExists($oldPath);

        $this->post("/api/materials/{$material->id}", [
            '_method' => 'PATCH',
            'title' => 'Material substituído',
            'kind' => 'pdf',
            'file' => UploadedFile::fake()->create('novo.pdf', 128, 'application/pdf'),
        ])->assertOk()->assertJsonPath('title', 'Material substituído');
        $newPath = $material->fresh()->url;
        Storage::disk('public')->assertMissing($oldPath);
        Storage::disk('public')->assertExists($newPath);

        $this->deleteJson("/api/materials/{$material->id}")->assertNoContent();
        $this->assertDatabaseMissing('study_materials', ['id' => $material->id]);
        Storage::disk('public')->assertMissing($newPath);
    }

    public function test_link_material_can_be_updated(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com link',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);
        $material = StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'title' => 'Link antigo',
            'url' => 'https://example.com/old',
            'kind' => 'link',
        ]);

        $this->patchJson("/api/materials/{$material->id}", [
            'title' => 'Link atualizado',
            'url' => 'https://example.com/new',
            'kind' => 'link',
        ])->assertOk()
            ->assertJsonPath('title', 'Link atualizado')
            ->assertJsonPath('url', 'https://example.com/new');
    }

    public function test_link_materials_can_be_imported_from_a_spreadsheet_payload(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano com materiais importados',
            'period_start' => '2026-01-01',
            'period_end' => '2026-02-01',
            'schedule' => ['Seg' => 2],
        ]);

        $this->postJson('/api/materials/import', [
            'study_plan_id' => $plan->id,
            'materials' => [
                ['title' => 'Guia de estudo', 'url' => 'https://example.com/guia'],
                ['title' => 'Aula de revisão', 'url' => 'https://example.com/aula'],
            ],
        ])->assertCreated()->assertJsonPath('created', 2);

        $this->assertDatabaseHas('study_materials', [
            'study_plan_id' => $plan->id,
            'title' => 'Guia de estudo',
            'url' => 'https://example.com/guia',
            'kind' => 'link',
        ]);
        $this->assertDatabaseHas('study_materials', [
            'study_plan_id' => $plan->id,
            'title' => 'Aula de revisão',
            'url' => 'https://example.com/aula',
            'kind' => 'link',
        ]);
    }

    public function test_material_requires_a_source_matching_its_type(): void
    {
        $plan = StudyPlan::create([
            'name' => 'Plano de materiais',
            'period_start' => '2026-01-01',
            'period_end' => '2026-06-01',
            'schedule' => ['Seg' => 2],
        ]);

        $this->postJson('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'PDF sem arquivo',
            'kind' => 'pdf',
        ])->assertUnprocessable()->assertJsonValidationErrors('file');

        $this->postJson('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'Link sem URL',
            'kind' => 'link',
        ])->assertUnprocessable()->assertJsonValidationErrors('url');

        $this->postJson('/api/materials', [
            'study_plan_id' => $plan->id,
            'title' => 'Vídeo não suportado',
            'url' => 'https://example.com/video',
            'kind' => 'video',
        ])->assertUnprocessable()->assertJsonValidationErrors('kind');
    }
}
