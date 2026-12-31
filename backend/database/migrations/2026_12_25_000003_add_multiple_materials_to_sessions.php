<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('study_material_study_session', function (Blueprint $table) {
            $table->foreignId('study_session_id')->constrained('study_sessions')->cascadeOnDelete();
            $table->foreignId('study_material_id')->constrained('study_materials')->cascadeOnDelete();
            $table->primary(['study_session_id', 'study_material_id']);
        });

        if (Schema::hasColumn('study_sessions', 'study_material_id')) {
            $rows = DB::table('study_sessions')
                ->whereNotNull('study_material_id')
                ->get(['id', 'study_material_id']);

            foreach ($rows as $row) {
                DB::table('study_material_study_session')->insert([
                    'study_session_id' => $row->id,
                    'study_material_id' => $row->study_material_id,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('study_material_study_session');
    }
};
