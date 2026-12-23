<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Module 4: price book, clients and proposals. Money is whole cents, VAT in basis points (2100 = 21%). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('price_items', function (Blueprint $table) {
            $table->id();
            $table->string('key', 40)->unique();
            $table->string('name', 120);
            $table->string('unit', 10); // once | month
            $table->unsignedInteger('cents');
            $table->unsignedSmallInteger('vat_bp')->default(2100);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('clients', function (Blueprint $table) {
            $table->id();
            $table->string('company', 160);
            $table->string('contact_name', 120);
            $table->string('email', 190);
            $table->string('address', 160)->nullable();
            $table->string('postcode', 12)->nullable();
            $table->string('city', 80)->nullable();
            $table->string('kvk', 8)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->uuid()->unique();
            $table->foreignId('client_id')->constrained()->restrictOnDelete();
            $table->string('kind', 20);
            $table->string('status', 20)->index(); // draft | sent | agreed | withdrawn
            $table->unsignedBigInteger('current_version_id')->nullable();
            $table->timestamps();
        });

        Schema::create('document_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('number');
            $table->string('state', 12); // draft | frozen | superseded
            $table->longText('content');
            $table->char('sha256', 64);
            $table->date('valid_until');
            $table->timestamp('frozen_at')->nullable();
            $table->timestamps();
            $table->unique(['document_id', 'number']);
        });

        Schema::create('document_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('version_id')->unique()->constrained('document_versions')->restrictOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
        });

        Schema::create('document_acceptances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('version_id')->unique()->constrained('document_versions')->restrictOnDelete();
            $table->char('sha256', 64);
            $table->string('name', 120);
            $table->string('company', 160);
            $table->timestamp('accepted_at');
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
        });

        Schema::create('document_log', function (Blueprint $table) {
            $table->id();
            $table->foreignId('document_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 40);
            $table->string('summary', 255);
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        foreach (['document_log', 'document_acceptances', 'document_links', 'document_versions', 'documents', 'clients', 'price_items'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
