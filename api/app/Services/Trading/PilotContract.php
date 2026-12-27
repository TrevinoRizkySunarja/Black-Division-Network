<?php

namespace App\Services\Trading;

use App\Http\Controllers\Owner\TradingController;
use Illuminate\Support\Carbon;

/**
 * Checks a report of the pilot against docs/api-contract.md: the shape, the sums, and that it claims nothing its
 * settings do not allow. The engine has the same rules; this is the second lock.
 */
class PilotContract extends Contract
{
    public const ID = '/^[A-Za-z0-9][A-Za-z0-9:._-]{0,79}$/';

    public const STATUSES = ['trading', 'waiting', 'day_stop', 'stopped'];

    public const CHANGES = ['switch_rule', 'lower_risk', 'raise_risk', 'pause_market', 'resume_market', 'fewer_trades'];

    public const CHANGE_STATUSES = ['applied', 'proposed', 'accepted', 'rejected'];

    private const FIELDS = [
        'disclaimer', 'from', 'to', 'currency', 'settings', 'start', 'equity', 'cash', 'net_return', 'benchmark_return', 'benchmark', 'max_drawdown',
        'costs', 'trades_count', 'win_rate', 'mean_trade', 'interval', 'verdict', 'why', 'status', 'now', 'risk', 'markets', 'positions', 'trades',
        'equity_curve', 'reviews', 'log',
    ];

    /** Prices move after a position opened and the curve skips points, so a limit on money has this much room. */
    private const ROOM = 1.25;

    /**
     * After new settings or a start the engine needs one closed candle, at most a day, before everything fits again, and an
     * order that was already waiting may still go through. Refusing its reports in the meantime would only hide them.
     */
    private const GRACE_DAYS = 2;

    /**
     * @param  array  $settings  the settings Laravel has
     * @param  ?Carbon  $since  the last time a person changed them or pressed start; null for a trial, where they always held
     */
    public function check(mixed $report, array $settings, ?Carbon $since = null, string $at = 'report'): void
    {
        $trial = $since === null;
        $from = $trial ? 0 : $since->copy()->addDays(self::GRACE_DAYS)->getTimestamp(); // from here on the settings always held
        $settled = $from <= now()->getTimestamp();
        $this->at = '';
        $this->that(is_array($report), $at, 'must be an object');
        $this->at = "{$at}.";
        $r = $report;
        $this->keys($r, self::FIELDS);

        $this->text($r['disclaimer'], 'disclaimer', 300);
        $this->that(str_contains($r['disclaimer'], TradingController::DISCLAIMER), 'disclaimer', 'must hold "'.TradingController::DISCLAIMER.'"');
        $this->that($this->date($r['from'], 'from')->lessThanOrEqualTo($this->date($r['to'], 'to')), 'to', 'lies before from');
        $this->oneOf($r, 'currency', ['EUR']);
        $this->that(is_array($r['settings']) && PilotSettings::same($settings, $r['settings']), 'settings', 'are not the settings of this pilot');
        foreach (['benchmark' => 120, 'why' => 600, 'now' => 600] as $field => $max) {
            $this->text($r[$field], $field, $max);
        }
        $this->oneOf($r, 'status', self::STATUSES);

        $this->figures($r);
        $this->risk($r, $settings, $settled);
        $this->markets($this->objects($r, 'markets', count(Markets::ALL), ['market', 'timeframe', 'rule', 'rule_name', 'params', 'state', 'why', 'price', 'trades', 'net']), $settings, $settled);
        $this->positions($r, $settings, $from);
        $this->trades($r, $settings, $trial);
        $this->curve($this->rows($r, 'equity_curve', 400));
        $this->reviews($r, $trial);
        $this->log($this->objects($r, 'log', 200, ['ts', 'market', 'kind', 'text']));
    }

    private function figures(array $r): void
    {
        $this->number($r['start'], 'start', PilotSettings::RANGES['budget']['min'], PilotSettings::RANGES['budget']['max']);
        $this->number($r['equity'], 'equity', 0);
        $this->number($r['cash'], 'cash');
        $this->number($r['net_return'], 'net_return', -1);
        $this->that(abs($r['equity'] / $r['start'] - 1 - $r['net_return']) <= 0.001, 'net_return', 'does not fit start and equity');
        $this->number($r['benchmark_return'], 'benchmark_return', -1);
        $this->number($r['max_drawdown'], 'max_drawdown', 0, 1);
        $this->number($r['costs'], 'costs', 0);
        $this->count($r, 'trades_count', 0);
        $this->number($r['win_rate'], 'win_rate', 0, 1, nullable: true);
        $this->number($r['mean_trade'], 'mean_trade', nullable: true);
        $this->interval($r['interval']);
        foreach (['win_rate', 'mean_trade', 'interval'] as $field) {
            $this->that($r['trades_count'] > 0 || $r[$field] === null, $field, 'does not exist without trades');
        }
        $this->verdict($r, $r['trades_count']);
    }

    private function risk(array $r, array $settings, bool $settled): void
    {
        $risk = $r['risk'];
        $this->that(is_array($risk), 'risk', 'must be an object');
        $this->keys($risk, ['per_trade', 'setting', 'exposure', 'day_loss', 'drawdown'], 'risk.');
        $this->that($this->finite($risk['setting']) && abs($risk['setting'] - $settings['risk_per_trade']) < 1e-9, 'risk.setting', 'is not the setting');
        $this->number($risk['per_trade'], 'risk.per_trade', 0, $settings['risk_per_trade'] + 1e-9);
        $this->number($risk['exposure'], 'risk.exposure', 0, 10); // can grow after a position opened; positions() looks at what was put in
        $this->number($risk['day_loss'], 'risk.day_loss', 0, 1);
        $this->number($risk['drawdown'], 'risk.drawdown', 0, 1);
        if (! $settled) {
            return;
        }
        $this->that($risk['drawdown'] <= $settings['max_drawdown'] + 1e-4 || $r['status'] === 'stopped', 'status', 'must be stopped above the drawdown limit');
        $this->that($risk['day_loss'] <= $settings['daily_loss'] + 1e-4 || in_array($r['status'], ['day_stop', 'stopped'], true), 'status', 'must be day_stop above the loss limit of a day');
    }

    private function markets(array $rows, array $settings, bool $settled): void
    {
        $seen = [];
        foreach ($rows as $i => $row) {
            $where = "markets.{$i}.";
            $this->oneOf($row, 'market', Markets::ALL, $where);
            $this->that(! isset($seen[$row['market']]), $where.'market', 'is used twice');
            $seen[$row['market']] = true;
            $this->oneOf($row, 'timeframe', Markets::timeframes($row['market']), $where);
            $this->oneOf($row, 'state', ['active', 'paused', 'cash'], $where);
            $this->text($row['why'], $where.'why', 600);
            $this->text($row['rule_name'], $where.'rule_name', 80, nullable: true);
            $this->params($row['params'], $where.'params');
            if ($row['price'] !== null) {
                $this->price($row['price'], $where.'price');
            }
            $this->count($row, 'trades', 0, $where);
            $this->number($row['net'], $where.'net');
            $this->that($row['rule'] === null || in_array($row['rule'], Markets::STRATEGIES, true), $where.'rule', 'is not a known rule');

            if ($row['state'] === 'active' && $settled) {
                $this->that(in_array($row['market'], $settings['markets'], true), $where.'market', 'was not chosen');
                $this->that(in_array($row['rule'], $settings['strategies'], true), $where.'rule', 'was not chosen');
                $fastest = PilotSettings::STYLES[$settings['style']][Markets::isStock($row['market']) ? 1 : 0];
                $this->that(Markets::pace($row['timeframe']) >= Markets::pace($fastest), $where.'timeframe', 'is faster than the style');
                $this->that(! in_array($row['rule'], Markets::INTRADAY, true) || in_array($row['timeframe'], Markets::INTRADAY_TIMEFRAMES, true),
                    $where.'timeframe', 'is too slow for this rule');
            }
        }
    }

    private function positions(array $r, array $settings, int $from): void
    {
        $rows = $this->objects($r, 'positions', PilotSettings::RANGES['max_positions']['max'], ['market', 'side', 'rule', 'opened_ts', 'entry', 'stop', 'target', 'size', 'value', 'pnl']);
        $peak = max([$r['start'], $r['equity'], ...array_map(fn ($row) => is_array($row) && $this->finite($row[1] ?? null) ? $row[1] : 0, $this->rows($r, 'equity_curve', 400))]);
        $sum = $r['cash'];
        $put = 0;
        $new = 0;
        foreach ($rows as $i => $row) {
            $where = "positions.{$i}.";
            $opened = $this->time($row['opened_ts'], $where.'opened_ts', 1);
            $isNew = $opened >= $from;
            $this->trade($row, $where, $settings, $isNew);
            foreach (['entry', 'stop', 'size'] as $field) {
                $this->price($row[$field], $where.$field); // a position always has a stop
            }
            if ($row['target'] !== null) {
                $this->price($row['target'], $where.'target');
            }
            $this->number($row['value'], $where.'value');
            $this->number($row['pnl'], $where.'pnl');
            $sum += $row['value'];
            $money = $row['entry'] * $row['size'];
            $put += $money;
            if ($isNew) {
                $new++;
                $this->that($money <= $settings['max_exposure'] * $peak * self::ROOM, $where.'size', 'is more than max_exposure allows');
                $loss = ($row['side'] === 'long' ? 1 : -1) * ($row['entry'] - $row['stop']) * $row['size'];
                $this->that($loss <= $settings['risk_per_trade'] * $peak * self::ROOM, $where.'stop', 'risks more than risk_per_trade allows');
            }
        }
        // Every amount is rounded on its own, so half a cent each.
        $this->that(abs($sum - $r['equity']) <= 0.005 * (count($rows) + 2) + 1e-6, 'equity', 'is not cash plus the value of the positions');
        if ($new > 0) {
            $this->that(count($rows) <= $settings['max_positions'], 'positions', 'are more than max_positions allows');
        }
        if ($new > 0 && $new === count($rows)) {
            $this->that($put <= $settings['max_exposure'] * $peak * self::ROOM, 'positions', 'are more than max_exposure allows');
        }
    }

    private function trades(array $r, array $settings, bool $all): void
    {
        $rows = $this->objects($r, 'trades', 200, ['market', 'side', 'rule', 'in_ts', 'in_price', 'out_ts', 'out_price', 'size', 'costs', 'pnl', 'net', 'reason']);
        $this->that(count($rows) <= $r['trades_count'], 'trades_count', 'is less than the trades in the list');
        foreach ($rows as $i => $row) {
            $where = "trades.{$i}.";
            $this->trade($row, $where, $settings, $all);
            $this->time($row['out_ts'], $where.'out_ts', $this->time($row['in_ts'], $where.'in_ts', 1));
            foreach (['in_price', 'out_price', 'size'] as $field) {
                $this->price($row[$field], $where.$field);
            }
            $this->number($row['costs'], $where.'costs', 0);
            $this->number($row['pnl'], $where.'pnl');
            $this->number($row['net'], $where.'net');
            $this->text($row['reason'], $where.'reason', 400);
        }
    }

    /** Market, side and rule. $chosen: made under these settings, so they must have been allowed. */
    private function trade(array $row, string $where, array $settings, bool $chosen): void
    {
        $this->oneOf($row, 'market', $chosen ? $settings['markets'] : Markets::ALL, $where);
        $this->oneOf($row, 'rule', $chosen ? $settings['strategies'] : Markets::STRATEGIES, $where);
        $this->oneOf($row, 'side', ['long', 'short'], $where);
        $this->that($row['side'] === 'long' || (! Markets::isStock($row['market']) && (! $chosen || $settings['shorts'])), $where.'side', 'may not be short');
    }

    private function curve(array $rows): void
    {
        $before = 0;
        foreach ($rows as $i => $row) {
            $where = "equity_curve.{$i}";
            $this->row($row, $where, 3);
            $before = $this->time($row[0], $where, $before + 1);
            $this->number($row[1], $where, 0);
            $this->number($row[2], $where, 0);
        }
    }

    private function reviews(array $r, bool $trial): void
    {
        $seen = [];
        $id = function (mixed $value, string $where) use (&$seen) {
            $this->that(is_string($value) && preg_match(self::ID, $value) === 1, $where, 'must be letters, digits and : . _ - (at most 80)');
            $this->that(! isset($seen[$value]), $where, 'is used twice');
            $seen[$value] = true;
        };
        foreach ($this->objects($r, 'reviews', 60, ['id', 'ts', 'by', 'summary', 'good', 'bad', 'numbers', 'changes']) as $i => $review) {
            $where = "reviews.{$i}.";
            $id($review['id'], $where.'id');
            $this->time($review['ts'], $where.'ts', 1);
            $this->oneOf($review, 'by', $trial ? ['rules'] : ['rules', 'claude'], $where);
            $this->text($review['summary'], $where.'summary', 2000);
            foreach (['good', 'bad'] as $field) {
                $this->that(is_array($review[$field]) && array_is_list($review[$field]) && count($review[$field]) <= 10, $where.$field, 'must be a list of at most 10 texts');
                foreach ($review[$field] as $j => $text) {
                    $this->text($text, "{$where}{$field}.{$j}", 600);
                }
            }
            $numbers = $review['numbers'];
            $this->that(is_array($numbers), $where.'numbers', 'must be an object');
            $this->keys($numbers, ['net', 'costs', 'benchmark', 'trades'], $where.'numbers.');
            foreach (['net', 'benchmark'] as $field) {
                $this->number($numbers[$field], "{$where}numbers.{$field}");
            }
            $this->number($numbers['costs'], $where.'numbers.costs', 0);
            $this->count($numbers, 'trades', 0, $where.'numbers.');

            foreach ($this->objects(["{$where}changes" => $review['changes']], "{$where}changes", 2, ['id', 'kind', 'market', 'before', 'after', 'reason', 'status', 'effect']) as $j => $change) {
                $id($change['id'], "{$where}changes.{$j}.id");
                $this->change($change, "{$where}changes.{$j}.");
            }
        }
    }

    private function change(array $change, string $where): void
    {
        $this->oneOf($change, 'kind', self::CHANGES, $where);
        $this->oneOf($change, 'status', self::CHANGE_STATUSES, $where);
        $this->that($change['market'] === null || in_array($change['market'], Markets::ALL, true), $where.'market', 'is not a known market');
        foreach (['before', 'after'] as $field) {
            $this->plain($change[$field], $where.$field);
        }
        $this->text($change['reason'], $where.'reason', 1000);
        $this->text($change['effect'], $where.'effect', 1000, nullable: true);
        $this->that($change['kind'] !== 'raise_risk' || ! $this->finite($change['after']) || $change['after'] <= PilotSettings::RANGES['risk_per_trade']['max'] + 1e-9,
            $where.'after', 'is above every setting');
    }

    /** A number, a short text, or a small object with those: what a change was about. */
    private function plain(mixed $value, string $where, bool $deep = true): void
    {
        if ($deep && is_array($value)) {
            $this->that(count($value) <= 14, $where, 'holds too much');
            foreach ($value as $key => $part) {
                $this->plain($part, "{$where}.{$key}", $key === 'params');
            }

            return;
        }
        $this->that($value === null || is_bool($value) || $this->finite($value) || (is_string($value) && mb_strlen($value) <= 300), $where, 'must be a number or a short text');
    }

    private function log(array $rows): void
    {
        foreach ($rows as $i => $row) {
            $where = "log.{$i}.";
            $this->time($row['ts'], $where.'ts', 1);
            $this->that($row['market'] === null || in_array($row['market'], Markets::ALL, true), $where.'market', 'is not a known market');
            $this->oneOf($row, 'kind', ['look', 'skip', 'open', 'close', 'stop', 'review', 'change', 'halt'], $where);
            $this->text($row['text'], $where.'text', 1000);
        }
    }
}
