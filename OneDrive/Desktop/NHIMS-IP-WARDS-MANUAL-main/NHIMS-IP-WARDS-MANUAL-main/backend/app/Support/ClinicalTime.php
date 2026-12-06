<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

final class ClinicalTime
{
    /** Validation rule for a datetime-local value entered in Philippine time. */
    public const INPUT_RULE = 'date_format:Y-m-d\TH:i';

    /** Allowance for a workstation clock that runs slightly ahead of the server. */
    private const CLOCK_ALLOWANCE_MINUTES = 5;

    public static function fromInput(string $value): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('!Y-m-d\TH:i', $value, 'Asia/Manila')->utc();
    }

    /**
     * Reject an entered time that is in the future or before the minute of an earlier event.
     */
    public static function ensureBetween(
        string $field,
        CarbonInterface $value,
        CarbonInterface|string $earliest,
        string $label,
        string $earliestLabel,
    ): void {
        if ($value->greaterThan(now()->addMinutes(self::CLOCK_ALLOWANCE_MINUTES))) {
            throw ValidationException::withMessages([$field => "The $label cannot be in the future."]);
        }

        if ($value->lessThan(Carbon::parse($earliest)->startOfMinute())) {
            throw ValidationException::withMessages([$field => "The $label cannot be earlier than the $earliestLabel."]);
        }
    }

    public static function iso(mixed $value): ?string
    {
        return $value === null ? null : Carbon::parse($value)->toISOString();
    }
}
