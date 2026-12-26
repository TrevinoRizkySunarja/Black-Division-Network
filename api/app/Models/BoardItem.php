<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** A note, link or file on the board of a department. App\Services\Departments\Board is the only place that changes one. */
class BoardItem extends Model
{
    use SoftDeletes;

    public const KINDS = ['note', 'link', 'file'];

    public const STATUSES = ['idea', 'busy', 'done'];

    protected $fillable = [
        'department', 'kind', 'title', 'body', 'url', 'file_path', 'file_name', 'file_size', 'file_mime',
        'status', 'position', 'created_by',
    ];

    protected $attributes = ['status' => 'idea'];

    protected function casts(): array
    {
        return ['file_size' => 'integer', 'position' => 'integer'];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** What the portal and the app get. Where the file is stored stays on the server. */
    public function toItemArray(): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'title' => $this->title,
            'body' => $this->body,
            'url' => $this->url,
            'file' => $this->kind === 'file'
                ? ['name' => $this->file_name, 'size' => $this->file_size, 'mime' => $this->file_mime] : null,
            'status' => $this->status,
            'position' => $this->position,
            'created_by' => $this->creator?->name,
            'updated_at' => $this->updated_at?->toJSON(),
        ];
    }
}
