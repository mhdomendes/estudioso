<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudyMaterial extends Model
{
    protected $fillable = ['study_plan_id', 'study_phase_id', 'title', 'url', 'kind'];

    public function plan(): BelongsTo
    {
        return $this->belongsTo(StudyPlan::class, 'study_plan_id');
    }

    public function phase(): BelongsTo
    {
        return $this->belongsTo(StudyPhase::class, 'study_phase_id');
    }
}
