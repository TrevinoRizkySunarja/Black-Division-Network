<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable(['name', 'email', 'password', 'role'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** Roles from least to most rights. */
    public const ROLES = ['viewer', 'manager', 'director', 'owner'];

    /** What each role may do (checked with Gates, see AppServiceProvider). */
    public const ABILITIES = [
        'viewer' => [],
        'manager' => ['approve-actions', 'manage-knowledge', 'manage-forms', 'run-teams'],
        'director' => ['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'export-data', 'manage-agents', 'send-documents', 'run-teams'],
        'owner' => ['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'manage-users', 'export-data', 'manage-agents', 'send-documents', 'run-teams'],
    ];

    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /** @return list<string> */
    public function abilities(): array
    {
        return self::ABILITIES[$this->role] ?? [];
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }
}
