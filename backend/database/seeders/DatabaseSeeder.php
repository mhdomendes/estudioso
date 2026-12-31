<?php

namespace Database\Seeders;

use App\Models\StudyMaterial;
use App\Models\StudyPhase;
use App\Models\StudyPlan;
use App\Models\StudySession;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $plan = StudyPlan::firstOrCreate(
            ['name' => 'Preparação para o vestibular'],
            [
                'period_start' => now()->startOfMonth()->toDateString(),
                'period_end' => now()->addMonths(3)->endOfMonth()->toDateString(),
                'schedule' => ['Seg' => 2, 'Ter' => 1.5, 'Qua' => 2, 'Qui' => 1.5, 'Sex' => 2, 'Sáb' => 3],
            ],
        );

        if ($plan->phases()->exists()) {
            return;
        }

        $phase = StudyPhase::create([
            'study_plan_id' => $plan->id,
            'name' => 'Fundamentos',
            'description' => 'Revisão dos conceitos essenciais.',
            'order_index' => 1,
            'color' => '#7667e8',
        ]);

        StudySession::create([
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'scheduled_date' => now()->startOfWeek()->addDays(1)->toDateString(),
            'duration_minutes' => 90,
            'topic' => 'Funções e gráficos',
            'focus' => 'Matemática',
            'goal' => 'Resolver 12 questões de funções',
            'activities' => 'Revisar domínio e imagem; montar resumo visual.',
            'exercises' => 'Lista de exercícios 1, questões 1 a 12.',
        ]);

        StudySession::create([
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'scheduled_date' => now()->startOfWeek()->addDays(3)->toDateString(),
            'duration_minutes' => 120,
            'topic' => 'Interpretação de texto',
            'focus' => 'Português',
            'goal' => 'Analisar 2 textos e identificar argumentos',
            'activities' => 'Leitura ativa e anotações.',
            'exercises' => 'Questões de provas anteriores.',
        ]);

        StudyMaterial::create([
            'study_plan_id' => $plan->id,
            'study_phase_id' => $phase->id,
            'title' => 'Khan Academy — Funções',
            'url' => 'https://pt.khanacademy.org/math',
            'kind' => 'link',
        ]);
    }
}
