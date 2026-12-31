<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StudyPlan extends Model
{
    protected $fillable = ['name', 'period_start', 'period_end', 'schedule'];

    protected function casts(): array
    {
        return ['period_start' => 'date', 'period_end' => 'date', 'schedule' => 'array'];
    }

    public function phases(): HasMany
    {
        return $this->hasMany(StudyPhase::class)->orderBy('order_index');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(StudySession::class);
    }

    public function materials(): HasMany
    {
        return $this->hasMany(StudyMaterial::class);
    }
}
