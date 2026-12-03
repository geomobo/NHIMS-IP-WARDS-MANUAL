<?php

namespace App\Support;

use Illuminate\Contracts\Database\Query\Builder;

final class Search
{
    /**
     * Keep rows where any of the columns contains the term, ignoring case.
     *
     * @param  list<string>  $columns  Qualified column names from code, never from the request.
     */
    public static function apply(Builder $query, ?string $term, array $columns): void
    {
        if ($term === null || $term === '') {
            return;
        }

        $pattern = '%'.strtr(mb_strtolower($term), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $query->where(function ($query) use ($columns, $pattern): void {
            foreach ($columns as $column) {
                $query->orWhereRaw("LOWER($column) LIKE ? ESCAPE '!'", [$pattern]);
            }
        });
    }
}
