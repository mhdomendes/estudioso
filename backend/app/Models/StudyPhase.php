<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StudyPhase extends Model
{
    protected $fillable = ['study_plan_id', 'name', 'description', 'order_index', 'color'];

    public function plan(): BelongsTo
    {
        return $this->belongsTo(StudyPlan::class, 'study_plan_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(StudySession::class);
    }
}
