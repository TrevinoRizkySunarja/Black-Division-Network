<?php

namespace App\Services\Trading;

use App\Models\AgentEvent;
use App\Models\CandleStat;
use Illuminate\Support\Facades\DB;

/** Keeps the latest count of candle patterns: what the book claims next to what happened. Always a whole set. */
class CandleStats extends Contract
{
    private const MAX_RESULTS = 400;

    public function replace(array $data): int
    {
        $this->at = '';
        $this->keys($data, ['made_at', 'results']);
        $madeAt = $this->madeAt($data['made_at']);
        $rows = $this->objects($data, 'results', self::MAX_RESULTS, ['pattern', 'timeframe', 'count', 'mean_move', 'baseline', 'difference', 'interval', 'verdict', 'why']);
        $this->that($rows !== [], 'results', 'must hold 1 to '.self::MAX_RESULTS.' results');
        $seen = [];
        foreach ($rows as $i => $row) {
            $this->at = "results.{$i}.";
            $this->stat($row);
            $this->that(! isset($seen["{$row['pattern']}:{$row['timeframe']}"]), 'pattern', 'is used twice for this timeframe');
            $seen["{$row['pattern']}:{$row['timeframe']}"] = true;
        }

        DB::transaction(function () use ($madeAt, $rows) {
            CandleStat::query()->delete();
            foreach ($rows as $row) {
                CandleStat::create(['pattern' => $row['pattern'], 'timeframe' => $row['timeframe'], 'made_at' => $madeAt, 'stat' => $row]);
            }
            AgentEvent::record('trading_reflector', 'trading.candle_stats', 'Candle-patronen geteld: '.count($rows).' metingen', ['results' => count($rows)]);
        });

        return count($rows);
    }

    private function stat(array $r): void
    {
        $this->that(is_string($r['pattern']) && preg_match('/^[a-z][a-z0-9_]{1,39}$/', $r['pattern']) === 1, 'pattern', 'must be a short lower-case name');
        $this->oneOf($r, 'timeframe', Markets::TIMEFRAMES);
        $this->count($r, 'count', 0);
        foreach (['mean_move', 'baseline', 'difference'] as $field) {
            $this->number($r[$field], $field, nullable: true);
        }
        $this->that($r['count'] > 0 || $r['mean_move'] === null, 'mean_move', 'does not exist without a single case');
        $this->interval($r['interval']);
        $this->verdict($r, $r['count']);
        $this->text($r['why'], 'why', 600);
    }
}
