<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StudyMaterial;
use App\Models\StudyPhase;
use App\Models\StudyPlan;
use App\Models\StudySession;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\Process\Process;

class PlannerController extends Controller
{
    public function downloadDatabaseBackup(): BinaryFileResponse
    {
        $connection = DB::connection();
        if ($connection->getDriverName() !== 'pgsql') {
            abort(501, 'O download de backup .dump está disponível apenas para PostgreSQL.');
        }

        $config = $connection->getConfig();
        $path = tempnam(sys_get_temp_dir(), 'estudioso-backup-');
        if ($path === false) {
            throw new RuntimeException('Não foi possível preparar o arquivo de backup.');
        }

        $completed = false;
        try {
            $process = new Process([
                'pg_dump',
                '--format=custom',
                '--no-owner',
                '--no-acl',
                '--host='.(string) $config['host'],
                '--port='.(string) $config['port'],
                '--username='.(string) $config['username'],
                '--dbname='.(string) $config['database'],
                '--file='.$path,
            ], null, [
                'PGPASSWORD' => (string) ($config['password'] ?? ''),
                'PGSSLMODE' => (string) ($config['sslmode'] ?? 'prefer'),
            ]);
            $process->setTimeout(null);
            $exitCode = $process->run();

            if ($exitCode !== 0) {
                $reason = trim($process->getErrorOutput());
                throw new RuntimeException($reason === ''
                    ? 'O PostgreSQL não conseguiu gerar o backup.'
                    : "O PostgreSQL não conseguiu gerar o backup: {$reason}");
            }
            clearstatcache(true, $path);
            $fileSize = filesize($path);
            if ($fileSize === false || $fileSize === 0) {
                throw new RuntimeException('O arquivo de backup foi gerado vazio.');
            }

            $completed = true;
        } finally {
            if (! $completed) {
                unlink($path);
            }
        }

        $filename = 'estudioso-backup-'.now()->format('Ymd-His').'.dump';
        $response = response()->download($path, $filename, [
            'Cache-Control' => 'private, no-store',
            'Content-Type' => 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
        ]);
        $response->deleteFileAfterSend(true);

        return $response;
    }

    public function dashboard(): JsonResponse
    {
        $plan = StudyPlan::with(['phases', 'sessions.phase', 'sessions.materials', 'materials.phase'])->orderByDesc('id')->first();

        if (! $plan) {
            return response()->json(['plan' => null, 'stats' => null]);
        }

        $sessions = $plan->sessions;
        $completed = $sessions->where('status', 'completed');
        $plannedMinutes = $sessions->sum('duration_minutes');
        $completedMinutes = $completed->sum('duration_minutes');
        $schedule = $plan->schedule ?? [];

        return response()->json([
            'plan' => $plan,
            'stats' => [
                'sessions' => $sessions->count(),
                'completed_sessions' => $completed->count(),
                'pending_sessions' => $sessions->where('status', 'pending')->count(),
                'progress' => $sessions->isEmpty() ? 0 : (int) round($completed->count() / $sessions->count() * 100),
                'completed_hours' => round($completedMinutes / 60, 1),
                'remaining_hours' => round(max(0, $plannedMinutes - $completedMinutes) / 60, 1),
                'weekly_hours' => array_sum($schedule),
            ],
        ]);
    }

    public function plans(): JsonResponse
    {
        return response()->json(StudyPlan::with('phases')->orderByDesc('id')->get());
    }

    public function storePlan(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
            'schedule' => ['required', 'array'],
            'schedule.*' => ['nullable', 'numeric', 'min:0', 'max:24'],
        ]);

        return response()->json(StudyPlan::create($data), 201);
    }

    public function destroyPlan(StudyPlan $plan): JsonResponse
    {
        $plan->delete();

        return response()->json(null, 204);
    }

    public function updatePlan(Request $request, StudyPlan $plan): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'period_start' => ['sometimes', 'required', 'date'],
            'period_end' => ['sometimes', 'required', 'date', 'after_or_equal:period_start'],
            'schedule' => ['sometimes', 'required', 'array'],
            'schedule.*' => ['nullable', 'numeric', 'min:0', 'max:24'],
        ]);

        $plan->update($data);

        return response()->json($plan);
    }

    public function sessions(Request $request): JsonResponse
    {
        $query = StudySession::with(['phase', 'material', 'materials'])->orderBy('scheduled_date');
        if ($request->integer('plan_id')) {
            $query->where('study_plan_id', $request->integer('plan_id'));
        }

        return response()->json($query->get());
    }

    public function deleteSessions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'plan_ids' => ['required', 'array', 'min:1'],
            'plan_ids.*' => ['required', 'integer', 'distinct', 'exists:study_plans,id'],
        ]);

        $deleted = DB::transaction(fn () => StudySession::query()
            ->whereIn('study_plan_id', $data['plan_ids'])
            ->delete());

        return response()->json(['deleted' => $deleted]);
    }

    public function storeSession(Request $request): JsonResponse
    {
        $data = $request->validate([
            'study_plan_id' => ['required', 'exists:study_plans,id'],
            'study_phase_id' => ['nullable', 'exists:study_phases,id'],
            'scheduled_date' => ['required', 'date'],
            'duration_minutes' => ['required', 'integer', 'min:1', 'max:1440'],
            'topic' => ['required', 'string', 'max:255'],
            'focus' => ['nullable', 'string', 'max:255'],
            'goal' => ['nullable', 'string', 'max:255'],
            'activities' => ['nullable', 'string'],
            'exercises' => ['nullable', 'string'],
            'study_material_id' => ['nullable', 'exists:study_materials,id'],
            'material_ids' => ['nullable', 'array'],
            'material_ids.*' => ['integer', 'distinct', 'exists:study_materials,id'],
            'notes' => ['nullable', 'string'],
        ]);
        $materialIds = $data['material_ids'] ?? null;
        unset($data['material_ids']);

        $session = StudySession::create($data);
        if ($materialIds !== null) {
            $session->materials()->sync($materialIds);
        } elseif (! empty($data['study_material_id'])) {
            $session->materials()->sync([$data['study_material_id']]);
        }

        return response()->json($session->load(['phase', 'material', 'materials']), 201);
    }

    public function importSessions(Request $request): JsonResponse
    {
        $planId = $request->validate([
            'study_plan_id' => ['required', 'integer', 'exists:study_plans,id'],
        ])['study_plan_id'];
        $data = $request->validate([
            'sessions' => ['required', 'array', 'min:1'],
            'sessions.*.study_phase_id' => ['nullable', 'integer', Rule::exists('study_phases', 'id')->where('study_plan_id', $planId)],
            'sessions.*.study_material_id' => ['nullable', 'integer', Rule::exists('study_materials', 'id')->where('study_plan_id', $planId)],
            'sessions.*.scheduled_date' => ['required', 'date'],
            'sessions.*.duration_minutes' => ['required', 'integer', 'min:1', 'max:1440'],
            'sessions.*.topic' => ['required', 'string', 'max:255'],
            'sessions.*.focus' => ['nullable', 'string', 'max:255'],
            'sessions.*.goal' => ['nullable', 'string', 'max:255'],
            'sessions.*.activities' => ['nullable', 'string'],
            'sessions.*.notes' => ['nullable', 'string'],
        ]);

        $created = DB::transaction(function () use ($data, $planId): int {
            $timestamp = now();
            $sessions = array_map(fn (array $session) => [
                'study_plan_id' => $planId,
                'study_phase_id' => $session['study_phase_id'] ?? null,
                'study_material_id' => $session['study_material_id'] ?? null,
                'scheduled_date' => $session['scheduled_date'],
                'duration_minutes' => $session['duration_minutes'],
                'topic' => $session['topic'],
                'focus' => $session['focus'] ?? null,
                'goal' => $session['goal'] ?? null,
                'activities' => $session['activities'] ?? null,
                'notes' => $session['notes'] ?? null,
                'status' => 'pending',
                'elapsed_seconds' => 0,
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ], $data['sessions']);

            StudySession::insert($sessions);

            foreach ($sessions as $sessionData) {
                if (empty($sessionData['study_material_id'])) continue;

                StudySession::query()
                    ->where('study_plan_id', $planId)
                    ->where('scheduled_date', $sessionData['scheduled_date'])
                    ->where('topic', $sessionData['topic'])
                    ->where('study_material_id', $sessionData['study_material_id'])
                    ->get()
                    ->each(fn (StudySession $session) => $session->materials()->syncWithoutDetaching([$sessionData['study_material_id']]));
            }

            return count($sessions);
        });

        return response()->json(['created' => $created], 201);
    }

    public function replanSessions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'plan_ids' => ['required', 'array', 'min:1'],
            'plan_ids.*' => ['required', 'integer', 'distinct', 'exists:study_plans,id'],
        ]);

        $result = DB::transaction(function () use ($data): array {
            $today = CarbonImmutable::today();
            $weekdayKeys = [1 => 'Seg', 2 => 'Ter', 3 => 'Qua', 4 => 'Qui', 5 => 'Sex', 6 => 'Sáb', 7 => 'Dom'];
            $assignments = [];
            $pendingCount = 0;

            $plans = StudyPlan::query()->whereIn('id', $data['plan_ids'])->orderBy('id')->get();
            foreach ($plans as $plan) {
                $pendingSessions = $plan->sessions()
                    ->where('status', 'pending')
                    ->orderBy('scheduled_date')
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                if ($pendingSessions->isEmpty()) {
                    continue;
                }
                $pendingCount += $pendingSessions->count();

                $dailyCapacity = [];
                foreach ($weekdayKeys as $weekday => $key) {
                    $minutes = (int) round((float) ($plan->schedule[$key] ?? 0) * 60);
                    if ($minutes > 0) {
                        $dailyCapacity[$weekday] = $minutes;
                    }
                }

                if ($dailyCapacity === []) {
                    return ['error' => "O plano \"{$plan->name}\" não tem dias com horas definidas na agenda."];
                }

                $maxDailyCapacity = max($dailyCapacity);
                foreach ($pendingSessions as $session) {
                    if ($session->duration_minutes > $maxDailyCapacity) {
                        return ['error' => "A sessão \"{$session->topic}\" excede as horas disponíveis por dia no plano \"{$plan->name}\"."];
                    }
                }

                $futureSessions = $plan->sessions()
                    ->whereDate('scheduled_date', '>=', $today->toDateString())
                    ->where('status', '!=', 'pending')
                    ->lockForUpdate()
                    ->get(['scheduled_date', 'duration_minutes']);
                $occupiedMinutes = [];
                foreach ($futureSessions as $session) {
                    $date = $session->scheduled_date->toDateString();
                    $occupiedMinutes[$date] = ($occupiedMinutes[$date] ?? 0) + $session->duration_minutes;
                }

                $lastScheduledDate = $futureSessions->max(fn (StudySession $session) => $session->scheduled_date->toDateString());
                $daysAfterToday = $lastScheduledDate
                    ? (int) $today->diffInDays(CarbonImmutable::parse($lastScheduledDate))
                    : 0;
                $searchLimit = $daysAfterToday + (($pendingSessions->count() + 1) * 7);

                foreach ($pendingSessions as $session) {
                    $scheduledDate = null;
                    for ($offset = 0; $offset <= $searchLimit; $offset++) {
                        $candidate = $today->addDays($offset);
                        $capacity = $dailyCapacity[$candidate->dayOfWeekIso] ?? 0;
                        $candidateKey = $candidate->toDateString();
                        if ($capacity > 0 && ($occupiedMinutes[$candidateKey] ?? 0) + $session->duration_minutes <= $capacity) {
                            $scheduledDate = $candidateKey;
                            $occupiedMinutes[$candidateKey] = ($occupiedMinutes[$candidateKey] ?? 0) + $session->duration_minutes;
                            break;
                        }
                    }

                    if ($scheduledDate === null) {
                        return ['error' => "Não foi possível encontrar espaço na agenda do plano \"{$plan->name}\" para todas as sessões pendentes."];
                    }

                    if ($scheduledDate !== $session->scheduled_date->toDateString()) {
                        $assignments[] = ['session' => $session, 'date' => $scheduledDate];
                    }
                }
            }

            foreach ($assignments as $assignment) {
                $assignment['session']->update(['scheduled_date' => $assignment['date']]);
            }

            return ['updated' => count($assignments), 'pending' => $pendingCount];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], 422);
        }

        return response()->json($result);
    }

    public function updateSession(Request $request, StudySession $session): JsonResponse
    {
        $data = $request->validate([
            'study_plan_id' => ['sometimes', 'required', 'exists:study_plans,id'],
            'study_phase_id' => ['sometimes', 'nullable', 'exists:study_phases,id'],
            'scheduled_date' => ['sometimes', 'required', 'date'],
            'duration_minutes' => ['sometimes', 'required', 'integer', 'min:1', 'max:1440'],
            'topic' => ['sometimes', 'required', 'string', 'max:255'],
            'focus' => ['sometimes', 'nullable', 'string', 'max:255'],
            'goal' => ['sometimes', 'nullable', 'string', 'max:255'],
            'activities' => ['sometimes', 'nullable', 'string'],
            'exercises' => ['sometimes', 'nullable', 'string'],
            'study_material_id' => ['sometimes', 'nullable', 'exists:study_materials,id'],
            'material_ids' => ['sometimes', 'nullable', 'array'],
            'material_ids.*' => ['integer', 'distinct', 'exists:study_materials,id'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'checklist' => ['sometimes', 'array'],
            'checklist.*.id' => ['required', 'string', 'max:64', 'distinct'],
            'checklist.*.text' => ['required', 'string', 'max:255'],
            'checklist.*.completed' => ['required', 'boolean'],
            'status' => ['sometimes', 'required', Rule::in(['pending', 'not_completed', 'completed'])],
        ]);
        $materialIds = array_key_exists('material_ids', $data) ? $data['material_ids'] : null;
        unset($data['material_ids']);
        if (($data['status'] ?? null) === 'completed' && $session->timer_started_at) {
            $data['elapsed_seconds'] = $session->elapsed_seconds + max(0, (int) $session->timer_started_at->diffInSeconds(now()));
            $data['timer_started_at'] = null;
        }
        $session->update($data);
        if ($materialIds !== null) {
            $session->materials()->sync($materialIds);
        } elseif (array_key_exists('study_material_id', $data)) {
            $session->materials()->sync($data['study_material_id'] ? [$data['study_material_id']] : []);
        }

        return response()->json($session->load(['phase', 'material', 'materials']));
    }

    public function updateSessionProgress(Request $request, StudySession $session): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['start', 'pause', 'complete'])],
        ]);

        $session = DB::transaction(function () use ($session, $data): StudySession {
            $session = StudySession::query()->lockForUpdate()->findOrFail($session->id);
            $now = CarbonImmutable::now();

            if ($session->status === 'completed') {
                abort(422, 'Esta sessão já foi concluída.');
            }

            if ($data['action'] === 'start') {
                if (! $session->timer_started_at) {
                    $session->update([
                        'status' => 'not_completed',
                        'timer_started_at' => $now,
                    ]);
                }
            } elseif ($data['action'] === 'pause') {
                if ($session->timer_started_at) {
                    $session->update([
                        'elapsed_seconds' => $session->elapsed_seconds + max(0, (int) $session->timer_started_at->diffInSeconds($now)),
                        'timer_started_at' => null,
                    ]);
                }
            } else {
                $attributes = [
                    'status' => 'completed',
                    'timer_started_at' => null,
                ];
                if ($session->timer_started_at) {
                    $attributes['elapsed_seconds'] = $session->elapsed_seconds + max(0, (int) $session->timer_started_at->diffInSeconds($now));
                }
                $session->update($attributes);
            }

            return $session->fresh(['phase', 'material', 'materials']);
        });

        return response()->json($session);
    }

    public function phases(): JsonResponse
    {
        return response()->json(StudyPhase::withCount('sessions')->orderBy('order_index')->get());
    }

    public function storePhase(Request $request): JsonResponse
    {
        $data = $request->validate([
            'study_plan_id' => ['required', 'exists:study_plans,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'order_index' => ['nullable', 'integer', 'min:0'],
            'color' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);

        return response()->json(StudyPhase::create($data), 201);
    }

    public function updatePhase(Request $request, StudyPhase $phase): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
            'color' => ['sometimes', 'nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);

        $phase->update($data);

        return response()->json($phase);
    }

    public function destroyPhase(StudyPhase $phase): JsonResponse
    {
        $phase->delete();

        return response()->json(null, 204);
    }

    public function importPhases(Request $request): JsonResponse
    {
        $data = $request->validate([
            'study_plan_id' => ['required', 'exists:study_plans,id'],
            'phases' => ['required', 'array', 'min:1'],
            'phases.*.name' => ['required', 'string', 'max:255'],
            'phases.*.description' => ['nullable', 'string'],
        ]);

        $created = DB::transaction(function () use ($data) {
            $orderIndex = (int) StudyPhase::where('study_plan_id', $data['study_plan_id'])->max('order_index');
            $colors = ['#a78bfa', '#60a5fa', '#22d3ee', '#2dd4bf', '#4ade80', '#fbbf24', '#fb923c', '#818cf8'];
            $timestamp = now();
            $phases = [];

            foreach ($data['phases'] as $phase) {
                $orderIndex++;
                $phases[] = [
                    'study_plan_id' => $data['study_plan_id'],
                    'name' => $phase['name'],
                    'description' => $phase['description'] ?? null,
                    'order_index' => $orderIndex,
                    'color' => $colors[random_int(0, count($colors) - 1)],
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            }

            StudyPhase::insert($phases);

            return count($phases);
        });

        return response()->json(['created' => $created], 201);
    }

    public function materials(): JsonResponse
    {
        return response()->json(StudyMaterial::with('phase')->latest()->get());
    }

    public function importMaterials(Request $request): JsonResponse
    {
        $planId = $request->validate([
            'study_plan_id' => ['required', 'integer', 'exists:study_plans,id'],
        ])['study_plan_id'];
        $data = $request->validate([
            'materials' => ['required', 'array', 'min:1'],
            'materials.*.title' => ['required', 'string', 'max:255'],
            'materials.*.url' => ['required', 'url', 'max:2000'],
        ]);

        $created = DB::transaction(function () use ($data, $planId): int {
            $timestamp = now();
            $materials = array_map(fn (array $material) => [
                'study_plan_id' => $planId,
                'title' => $material['title'],
                'url' => $material['url'],
                'kind' => 'link',
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ], $data['materials']);

            StudyMaterial::insert($materials);

            return count($materials);
        });

        return response()->json(['created' => $created], 201);
    }

    public function showMaterialFile(StudyMaterial $material): StreamedResponse
    {
        abort_unless($material->kind === 'pdf' && Storage::disk('public')->exists($material->url), 404);

        $filename = (Str::slug($material->title) ?: 'material').'.pdf';

        return Storage::disk('public')->response(
            $material->url,
            $filename,
            ['Content-Type' => 'application/pdf', 'X-Content-Type-Options' => 'nosniff'],
        );
    }

    public function storeMaterial(Request $request): JsonResponse
    {
        $data = $request->validate([
            'study_plan_id' => ['required', 'exists:study_plans,id'],
            'study_phase_id' => ['nullable', 'exists:study_phases,id'],
            'title' => ['required', 'string', 'max:255'],
            'url' => ['nullable', 'required_if:kind,link', 'url', 'max:2000'],
            'file' => ['nullable', 'required_if:kind,pdf', 'file', 'mimes:pdf', 'max:30720'],
            'kind' => ['required', Rule::in(['link', 'pdf'])],
        ]);

        if ($request->hasFile('file')) {
            $path = $request->file('file')->store('materials', 'public');
            if ($path === false) {
                abort(500, 'Não foi possível salvar o arquivo PDF.');
            }

            $data['url'] = $path;
            $data['kind'] = 'pdf';
        }
        unset($data['file']);

        return response()->json(StudyMaterial::create($data)->load('phase'), 201);
    }

    public function updateMaterial(Request $request, StudyMaterial $material): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'url' => ['nullable', 'required_if:kind,link', 'url', 'max:2000'],
            'file' => [
                'nullable',
                Rule::requiredIf(fn () => $request->input('kind') === 'pdf' && $material->kind !== 'pdf'),
                'file',
                'mimes:pdf',
                'max:30720',
            ],
            'kind' => ['required', Rule::in(['link', 'pdf'])],
        ]);

        $oldFile = $material->kind === 'pdf' ? $material->url : null;
        if ($request->hasFile('file')) {
            $path = $request->file('file')->store('materials', 'public');
            if ($path === false) {
                abort(500, 'Não foi possível salvar o arquivo PDF.');
            }

            $data['url'] = $path;
        } elseif ($data['kind'] === 'pdf') {
            $data['url'] = $material->url;
        }
        unset($data['file']);

        $material->update($data);

        if ($oldFile && $oldFile !== $material->url && Storage::disk('public')->exists($oldFile)
            && ! Storage::disk('public')->delete($oldFile)) {
            throw new RuntimeException('O material foi atualizado, mas não foi possível remover o arquivo PDF anterior.');
        }

        return response()->json($material->load('phase'));
    }

    public function destroyMaterial(StudyMaterial $material): JsonResponse
    {
        $file = $material->kind === 'pdf' ? $material->url : null;
        $material->delete();

        if ($file && Storage::disk('public')->exists($file) && ! Storage::disk('public')->delete($file)) {
            throw new RuntimeException('O material foi excluído, mas não foi possível remover o arquivo PDF.');
        }

        return response()->json(null, 204);
    }
}
