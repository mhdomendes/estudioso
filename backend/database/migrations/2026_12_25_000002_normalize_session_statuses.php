<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('study_sessions')
            ->whereIn('status', ['in_progress', 'partial'])
            ->update(['status' => 'not_completed']);
    }

    public function down(): void
    {
        DB::table('study_sessions')
            ->where('status', 'not_completed')
            ->update(['status' => 'pending']);
    }
};
