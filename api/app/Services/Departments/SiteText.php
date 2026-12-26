<?php

namespace App\Services\Departments;

use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\DepartmentPage;
use App\Models\User;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The text of a department's page on the website: a draft, and what is published. Without a published text the site
 * shows the one it was built with. What is a promise or the law (status, prices, disclaimer, "wat we nooit doen") is
 * not part of a text, so nobody can change it here.
 */
class SiteText
{
    public function read(Department $department): array
    {
        return $this->present($this->find($department) ?? new DepartmentPage);
    }

    /** @return array{published_at: ?string, has_draft: bool}|null null while there is no text of our own */
    public function summary(Department $department): ?array
    {
        $page = $this->find($department);

        return $page === null || ($page->draft === null && $page->published === null) ? null
            : ['published_at' => $page->published_at?->toJSON(), 'has_draft' => $page->draft !== null];
    }

    /** What every visitor may read. */
    public function published(Department $department): ?array
    {
        return $this->find($department)?->published;
    }

    public function save(Department $department, array $text, ?int $seen, User $by): array
    {
        return $this->write($department, $seen, $by, 'page.saved', 'concept opgeslagen', fn () => ['draft' => $text]);
    }

    public function publish(Department $department, ?int $seen, User $by): array
    {
        return $this->write($department, $seen, $by, 'page.published', 'websitetekst gepubliceerd', function (DepartmentPage $page) use ($by) {
            if ($page->draft === null) {
                throw ValidationException::withMessages(['text' => 'Er is geen concept om te publiceren.']);
            }

            return ['published' => $page->draft, 'draft' => null, 'published_at' => now(), 'published_by' => $by->id];
        });
    }

    /** Back to the text that came with the site. What was written is set aside in `previous`, not thrown away. */
    public function revert(Department $department, ?int $seen, User $by): array
    {
        return $this->write($department, $seen, $by, 'page.reverted', 'websitetekst teruggezet naar het origineel', fn (DepartmentPage $page) => [
            'previous' => $page->draft === null && $page->published === null ? $page->previous
                : ['draft' => $page->draft, 'published' => $page->published],
            'published' => null, 'draft' => null, 'published_at' => null, 'published_by' => null,
        ]);
    }

    /** @param  ?int  $seen  the version the person had on the screen; null skips the check */
    private function write(Department $department, ?int $seen, User $by, string $type, string $what, Closure $changes): array
    {
        return DB::transaction(function () use ($department, $seen, $by, $type, $what, $changes) {
            // First a write, so on SQLite two saves at once wait for each other as well.
            DepartmentPage::insertOrIgnore(['department' => $department->key, 'version' => 0, 'created_at' => now(), 'updated_at' => now()]);
            $page = DepartmentPage::where('department', $department->key)->lockForUpdate()->firstOrFail();
            if ($seen !== null && $seen !== $page->version) {
                throw new EditConflict;
            }

            $page->fill($changes($page));
            if ($page->isDirty()) {
                $page->version++;
                $page->save();
                AgentEvent::record('owner', $type, "{$department->name}: {$what}",
                    ['department' => $department->key, 'version' => $page->version, 'user_id' => $by->id]);
            }

            return $this->present($page);
        });
    }

    private function find(Department $department): ?DepartmentPage
    {
        return DepartmentPage::where('department', $department->key)->first();
    }

    private function present(DepartmentPage $page): array
    {
        return [
            'draft' => $page->draft,
            'published' => $page->published,
            'published_at' => $page->published_at?->toJSON(),
            'published_by' => $page->publisher?->name,
            'version' => $page->version,
        ];
    }
}
