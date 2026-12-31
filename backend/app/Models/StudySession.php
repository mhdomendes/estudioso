<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class StudySession extends Model
{
    protected $attributes = ['status' => 'pending'];

    protected $fillable = [
        'study_plan_id', 'study_phase_id', 'scheduled_date', 'duration_minutes',
        'topic', 'focus', 'goal', 'activities', 'exercises', 'study_material_id', 'notes',
        'checklist', 'status', 'elapsed_seconds', 'timer_started_at',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_date' => 'date',
            'checklist' => 'array',
            'elapsed_seconds' => 'integer',
            'timer_started_at' => 'datetime',
        ];
    }

    public function plan(): BelongsTo
    {
        return $this->belongsTo(StudyPlan::class, 'study_plan_id');
    }

    public function phase(): BelongsTo
    {
        return $this->belongsTo(StudyPhase::class, 'study_phase_id');
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(StudyMaterial::class, 'study_material_id');
    }

    public function materials(): BelongsToMany
    {
        return $this->belongsToMany(StudyMaterial::class, 'study_material_study_session');
    }
}
