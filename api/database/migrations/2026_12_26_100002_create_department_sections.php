<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** A section per department: handbook, board, site text, knowledge of its own, and events that know where they belong. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('departments', function (Blueprint $table) {
            $table->mediumText('handbook')->nullable();
            // Microseconds: this is also how a save notices that somebody else was first.
            $table->dateTime('handbook_updated_at', 6)->nullable();
            $table->foreignId('handbook_updated_by')->nullable()->constrained('users')->nullOnDelete();
        });

        Schema::table('knowledge_entries', function (Blueprint $table) {
            $table->string('department', 40)->nullable()->index(); // null = general
        });

        Schema::create('board_items', function (Blueprint $table) {
            $table->id();
            $table->string('department', 40)->index();
            $table->string('kind', 10);
            $table->string('title', 160);
            $table->text('body')->nullable();
            $table->string('url', 2048)->nullable();
            $table->string('file_path', 100)->nullable(); // random name on the private "board" disk
            $table->string('file_name', 200)->nullable();
            $table->unsignedInteger('file_size')->nullable();
            $table->string('file_mime', 100)->nullable();
            $table->string('status', 10)->default('idea');
            $table->unsignedInteger('position')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes()->index();
        });

        Schema::create('department_pages', function (Blueprint $table) {
            $table->id();
            $table->string('department', 40)->unique();
            $table->json('draft')->nullable();
            $table->json('published')->nullable();
            $table->json('previous')->nullable(); // what a revert took off the site, so it is never gone for good
            $table->timestamp('published_at')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('version')->default(0);
            $table->timestamps();
        });

        Schema::table('agent_events', function (Blueprint $table) {
            $table->string('department', 40)->nullable()->index(); // null = about the company as a whole
        });
        $this->placeOldEvents();
    }

    /** Uploaded files stay in storage/app/private/board: a rollback is not the moment to throw work away (docs/otap.md). */
    public function down(): void
    {
        // Without the column these entries would count as general, and the public chat reads those.
        DB::table('knowledge_entries')->whereNotNull('department')->update(['is_active' => false]);

        Schema::table('agent_events', function (Blueprint $table) {
            $table->dropIndex(['department']);
            $table->dropColumn('department');
        });
        Schema::dropIfExists('department_pages');
        Schema::dropIfExists('board_items');
        Schema::table('knowledge_entries', function (Blueprint $table) {
            $table->dropIndex(['department']);
            $table->dropColumn('department');
        });
        Schema::table('departments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('handbook_updated_by');
            $table->dropColumn(['handbook', 'handbook_updated_at']);
        });
    }

    /** The same rules as AgentEvent::place, for what was already in the log. */
    private function placeOldEvents(): void
    {
        DB::table('agent_events')->where(fn ($q) => $q->where('type', 'like', 'team.%')->orWhere('type', 'agent.updated'))
            ->select(['id', 'payload'])->orderBy('id')->chunkById(500, function ($events) {
                foreach ($events as $event) {
                    $payload = json_decode((string) $event->payload, true) ?: [];
                    $key = $payload['department'] ?? strstr((string) ($payload['agent'] ?? ''), '.', true);
                    if (is_string($key) && $key !== '') {
                        DB::table('agent_events')->where('id', $event->id)->update(['department' => mb_substr($key, 0, 40)]);
                    }
                }
            });
        DB::table('agent_events')->whereNull('department')->where('type', 'like', 'trading.%')->update(['department' => 'trading']);

        // Archived agents first, so an active one with the same slug wins.
        $agents = DB::table('agents')->join('departments', 'departments.id', '=', 'agents.department_id')
            ->orderByRaw('agents.archived_at is null')->get(['agents.key', 'departments.key as department']);
        $places = $agents->mapWithKeys(fn ($agent) => [substr($agent->key, (int) strrpos($agent->key, '.') + 1) => $agent->department]);
        foreach ($places as $slug => $department) {
            DB::table('agent_events')->whereNull('department')->where('agent', $slug)->update(['department' => $department]);
        }
    }
};
