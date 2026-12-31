<?php

use App\Http\Controllers\Api\PlannerController;
use Illuminate\Support\Facades\Route;

Route::get('/dashboard', [PlannerController::class, 'dashboard']);
Route::get('/backup', [PlannerController::class, 'downloadDatabaseBackup']);
Route::get('/plans', [PlannerController::class, 'plans']);
Route::post('/plans', [PlannerController::class, 'storePlan']);
Route::patch('/plans/{plan}', [PlannerController::class, 'updatePlan']);
Route::delete('/plans/{plan}', [PlannerController::class, 'destroyPlan']);
Route::get('/sessions', [PlannerController::class, 'sessions']);
Route::delete('/sessions', [PlannerController::class, 'deleteSessions']);
Route::post('/sessions', [PlannerController::class, 'storeSession']);
Route::post('/sessions/import', [PlannerController::class, 'importSessions']);
Route::post('/sessions/replan', [PlannerController::class, 'replanSessions']);
Route::patch('/sessions/{session}', [PlannerController::class, 'updateSession']);
Route::post('/sessions/{session}/progress', [PlannerController::class, 'updateSessionProgress']);
Route::get('/phases', [PlannerController::class, 'phases']);
Route::post('/phases/import', [PlannerController::class, 'importPhases']);
Route::post('/phases', [PlannerController::class, 'storePhase']);
Route::patch('/phases/{phase}', [PlannerController::class, 'updatePhase']);
Route::delete('/phases/{phase}', [PlannerController::class, 'destroyPhase']);
Route::get('/materials', [PlannerController::class, 'materials']);
Route::post('/materials/import', [PlannerController::class, 'importMaterials']);
Route::post('/materials', [PlannerController::class, 'storeMaterial']);
Route::patch('/materials/{material}', [PlannerController::class, 'updateMaterial']);
Route::delete('/materials/{material}', [PlannerController::class, 'destroyMaterial']);
Route::get('/materials/{material}/file', [PlannerController::class, 'showMaterialFile']);
