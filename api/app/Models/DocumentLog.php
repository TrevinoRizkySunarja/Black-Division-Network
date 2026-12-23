<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The audit trail of a document. Append-only, and outside the 90-day clean-up. */
class DocumentLog extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'document_log';

    protected $fillable = ['document_id', 'user_id', 'type', 'summary'];
}
