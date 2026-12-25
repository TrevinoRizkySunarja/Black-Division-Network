<?php

namespace App\Services\Trading;

use App\Models\AgentEvent;
use App\Models\LabResult;
use Illuminate\Support\Facades\DB;

/** Keeps the latest set of back tests. It describes what the tests showed on paper; it never recommends a trade. */
class StrategyLab
{
    public function __construct(private readonly LabContract $contract) {}

    /** Replaces the whole previous set. */
    public function replace(array $data): int
    {
        ['made_at' => $madeAt, 'results' => $results] = $this->contract->check($data);

        DB::transaction(function () use ($madeAt, $results) {
            LabResult::query()->delete();
            foreach ($results as $result) {
                $series = array_intersect_key($result, array_flip(LabContract::SERIES));
                LabResult::create(['key' => $result['id'], 'made_at' => $madeAt, 'summary' => array_diff_key($result, $series), 'series' => $series]);
            }
            AgentEvent::record('trading_reflector', 'trading.lab', 'Strategielab: '.$this->tally(), ['results' => count($results)]);
        });

        return count($results);
    }

    /** "12 getest: 0 tot nu toe sterk bewijs, 1 zwak bewijs, 11 geen bewijs", or null without results. */
    public function tally(): ?string
    {
        $verdicts = LabResult::query()->get(['summary'])->countBy(fn (LabResult $r) => $r->summary['verdict']);

        return $verdicts->isEmpty() ? null : sprintf('%d getest: %d tot nu toe sterk bewijs, %d zwak bewijs, %d geen bewijs',
            $verdicts->sum(), $verdicts['strong_so_far'] ?? 0, $verdicts['weak'] ?? 0, $verdicts['none'] ?? 0);
    }
}
