<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TeamStep extends Model
{
    public const VERDICTS = ['approved', 'revise'];

    public $timestamps = false;

    protected $fillable = ['position', 'role', 'agent', 'status', 'output', 'verdict', 'started_at', 'finished_at'];

    protected function casts(): array
    {
        return ['position' => 'integer', 'started_at' => 'datetime', 'finished_at' => 'datetime'];
    }

    public function toListArray(): array
    {
        return [
            'position' => $this->position,
            'role' => $this->role,
            'agent' => $this->agent,
            'status' => $this->status,
            'output' => $this->output,
            'verdict' => $this->verdict,
            'started_at' => $this->started_at?->toJSON(),
            'finished_at' => $this->finished_at?->toJSON(),
        ];
    }
}
