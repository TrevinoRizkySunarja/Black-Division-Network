<?php

namespace App\Services\Trading;

use App\Models\PaperPosition;

/** What the lab and the pilot know. The six-agent desk has its own two pairs (PaperPosition::PAIRS) and no more. */
final class Markets
{
    public const CRYPTO = PaperPosition::PAIRS;

    /** Tokens on Kraken that follow a share or a fund. Not a share. */
    public const STOCKS = ['AAPLx/USD', 'NVDAx/USD', 'TSLAx/USD', 'SPYx/USD', 'QQQx/USD'];

    public const ALL = [...self::CRYPTO, ...self::STOCKS];

    /** From fast to slow. */
    public const TIMEFRAMES = ['15m', '1h', '4h', '1d'];

    public const STRATEGIES = [
        'ema_trend', 'donchian', 'momentum', 'rsi_pullback', 'bollinger', 'desk_entry', 'macd', 'supertrend', 'keltner',
        'opening_range', 'vwap_reversion', 'inside_bar', 'engulfing_trend', 'turtle',
    ];

    /** Rules about one day, so they only exist on 15m and 1h. */
    public const INTRADAY = ['opening_range', 'vwap_reversion'];

    public const INTRADAY_TIMEFRAMES = ['15m', '1h'];

    public static function isStock(string $market): bool
    {
        return in_array($market, self::STOCKS, true);
    }

    /** @return list<string> a stock token trades too thin for 15 minutes, and is only tested on hours and days */
    public static function timeframes(string $market): array
    {
        return self::isStock($market) ? ['1h', '1d'] : self::TIMEFRAMES;
    }

    /** How slow a timeframe is: 0 is the fastest. */
    public static function pace(string $timeframe): int
    {
        return (int) array_search($timeframe, self::TIMEFRAMES, true);
    }
}
