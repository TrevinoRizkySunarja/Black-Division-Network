<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_entries', function (Blueprint $table) {
            $table->id();
            $table->string('title', 200);
            $table->text('body');
            $table->string('category');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->string('session_id', 64)->index();
            $table->string('status')->default('open');
            $table->string('visitor_name')->nullable();
            $table->string('visitor_email')->nullable();
            $table->timestamp('consent_at')->nullable();
            $table->unsignedInteger('message_count')->default(0);
            $table->timestamps();
        });

        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->string('role');
            $table->text('text');
            $table->timestamps();
        });

        Schema::create('contact_submissions', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('email', 190);
            $table->text('message');
            $table->timestamp('consent_at');
            $table->string('status')->default('new');
            $table->timestamps();
        });

        Schema::create('actions', function (Blueprint $table) {
            $table->id();
            $table->string('type');
            $table->json('payload');
            $table->string('proposed_by');
            $table->string('reason')->nullable();
            $table->string('status')->default('pending')->index();
            $table->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();
        });

        Schema::create('agent_events', function (Blueprint $table) {
            $table->id();
            $table->string('agent');
            $table->string('type')->index();
            $table->string('summary', 500);
            $table->json('payload')->nullable();
            $table->timestamp('created_at')->index();
        });

        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->date('date')->unique();
            $table->longText('body');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['reports', 'agent_events', 'actions', 'contact_submissions', 'chat_messages', 'conversations', 'knowledge_entries'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
