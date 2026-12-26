<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The text of a department's page on the website, when somebody wrote one in the portal. See App\Services\Departments\SiteText. */
class DepartmentPage extends Model
{
    protected $fillable = ['draft', 'published', 'previous', 'published_at', 'published_by'];

    protected $attributes = ['version' => 0];

    protected function casts(): array
    {
        return ['draft' => 'array', 'published' => 'array', 'previous' => 'array', 'published_at' => 'datetime', 'version' => 'integer'];
    }

    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}
