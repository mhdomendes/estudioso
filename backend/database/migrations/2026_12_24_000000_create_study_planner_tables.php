<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('study_plans', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->date('period_start');
            $table->date('period_end');
            $table->json('schedule');
            $table->timestamps();
        });

        Schema::create('study_phases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('study_plan_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->unsignedInteger('order_index')->default(0);
            $table->string('color', 7)->default('#7c6cf2');
            $table->timestamps();
        });

        Schema::create('study_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('study_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('study_phase_id')->nullable()->constrained()->nullOnDelete();
            $table->date('scheduled_date');
            $table->unsignedInteger('duration_minutes');
            $table->string('topic');
            $table->string('focus')->nullable();
            $table->string('goal')->nullable();
            $table->text('activities')->nullable();
            $table->text('exercises')->nullable();
            $table->string('status')->default('pending');
            $table->timestamps();
        });

        Schema::create('study_materials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('study_plan_id')->constrained()->cascadeOnDelete();
            $table->foreignId('study_phase_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->text('url');
            $table->string('kind')->default('link');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('study_materials');
        Schema::dropIfExists('study_sessions');
        Schema::dropIfExists('study_phases');
        Schema::dropIfExists('study_plans');
    }
};
