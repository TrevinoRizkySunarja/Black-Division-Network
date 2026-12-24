<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use LogicException;

/** One version of a document. Once it is sent (frozen) only its state may still go to "superseded". */
class DocumentVersion extends Model
{
    protected $fillable = ['document_id', 'number', 'state', 'content', 'sha256', 'valid_until', 'frozen_at', 'pdf_path', 'pdf_sha256'];

    protected static function booted(): void
    {
        static::updating(function (self $version) {
            if ($version->getOriginal('frozen_at') !== null && array_diff(array_keys($version->getDirty()), ['state', 'updated_at'])) {
                throw new LogicException('A sent version never changes; make a new version.');
            }
        });
        static::deleting(function (self $version) {
            if ($version->frozen_at !== null) {
                throw new LogicException('A sent version is never deleted.');
            }
        });
    }

    protected function casts(): array
    {
        return ['content' => 'array', 'valid_until' => 'date:Y-m-d', 'frozen_at' => 'datetime'];
    }

    /** The fingerprint of the content, independent of key order. */
    public static function fingerprint(array $content): string
    {
        $sort = function (array $value) use (&$sort): array {
            if (! array_is_list($value)) {
                ksort($value);
            }

            return array_map(fn ($v) => is_array($v) ? $sort($v) : $v, $value);
        };

        return hash('sha256', json_encode($sort($content), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    }

    public function assertIntact(): void
    {
        if (! hash_equals($this->sha256, self::fingerprint($this->content))) {
            throw new LogicException("Document version {$this->id} does not match its fingerprint.");
        }
    }

    /** An offer is open until the end of its last day in the Netherlands, not in UTC. */
    public function openUntil(): CarbonImmutable
    {
        return CarbonImmutable::parse($this->valid_until->toDateString(), config('blackdivision.timezone'))->endOfDay()->utc();
    }

    public function document(): BelongsTo
    {
        return $this->belongsTo(Document::class);
    }

    public function acceptance(): HasOne
    {
        return $this->hasOne(DocumentAcceptance::class, 'version_id');
    }

    public function link(): HasOne
    {
        return $this->hasOne(DocumentLink::class, 'version_id');
    }
}
