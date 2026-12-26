<?php

namespace App\Services\Departments;

use App\Models\AgentEvent;
use App\Models\BoardItem;
use App\Models\Department;
use App\Models\User;
use App\Rules\BoardFile;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/** The board of a department: three columns with notes, links and files. Events say who and what kind, never a title. */
class Board
{
    public const DISK = 'board';

    public const MAX_ITEMS = 500;

    /** A deleted item and its file can come back for this long; then the nightly prune removes them. */
    public const KEEP_DAYS = 30;

    private const KIND_NAMES = ['note' => 'notitie', 'link' => 'link', 'file' => 'bestand'];

    /** @param  array{kind: string, title: string, body?: ?string, url?: ?string, status?: string}  $data */
    public function add(Department $department, array $data, ?UploadedFile $file, User $by): BoardItem
    {
        if (BoardItem::where('department', $department->key)->count() >= self::MAX_ITEMS) {
            throw ValidationException::withMessages(['title' => 'Dit bord is vol ('.self::MAX_ITEMS.' items). Ruim eerst iets op.']);
        }

        $path = null;
        if ($file !== null) {
            // A random name without extension: nothing the uploader typed ends up in a path.
            $path = Storage::disk(self::DISK)->putFileAs('', $file, (string) Str::uuid());
            $data += ['file_path' => $path, 'file_name' => $file->getClientOriginalName(),
                'file_size' => $file->getSize(), 'file_mime' => BoardFile::type($file)];
        }

        try {
            return DB::transaction(function () use ($department, $data, $by) {
                $item = new BoardItem($data + ['department' => $department->key, 'created_by' => $by->id]);
                $item->position = ($this->column($item)->max('position') ?? -1) + 1;
                $item->save();
                $this->event($item, 'board.added', 'toegevoegd', $by);

                return $item;
            });
        } catch (Throwable $e) {
            if ($path !== null) {
                Storage::disk(self::DISK)->delete($path);
            }
            throw $e;
        }
    }

    /** @param  array{title?: string, body?: ?string, url?: string, status?: string, position?: int}  $data */
    public function change(BoardItem $item, array $data, User $by): BoardItem
    {
        return DB::transaction(function () use ($item, $data, $by) {
            $item->fill(array_diff_key($data, ['position' => 0]));
            $edited = $item->isDirty(['title', 'body', 'url']);
            if ($item->isDirty('status') || isset($data['position'])) {
                $this->place($item, $data['position'] ?? null);
            }
            if ($item->isDirty()) {
                $item->save();
                $this->event($item, $edited ? 'board.updated' : 'board.moved', $edited ? 'aangepast' : 'verplaatst', $by);
            }

            return $item;
        });
    }

    public function remove(BoardItem $item, User $by): void
    {
        DB::transaction(function () use ($item, $by) {
            $item->delete();
            $this->event($item, 'board.removed', 'verwijderd', $by);
        });
    }

    public function restore(BoardItem $item, User $by): BoardItem
    {
        if ($item->trashed()) {
            DB::transaction(function () use ($item, $by) {
                $item->restore();
                $this->event($item, 'board.restored', 'teruggezet', $by);
            });
        }

        return $item;
    }

    /** Removes what was deleted longer than 30 days ago, file first: a row whose file will not go is tried again tomorrow. */
    public function prune(): int
    {
        $removed = 0;
        foreach (BoardItem::onlyTrashed()->where('deleted_at', '<', now()->subDays(self::KEEP_DAYS))->lazyById(200) as $item) {
            try {
                if ($item->file_path !== null) {
                    Storage::disk(self::DISK)->delete($item->file_path);
                }
                $item->forceDelete();
                $removed++;
            } catch (Throwable $e) {
                report($e);
            }
        }

        return $removed;
    }

    /** Puts the item at a place in its column (the end without one) and numbers the rest again from 0. */
    private function place(BoardItem $item, ?int $position): void
    {
        $others = $this->column($item)->whereKeyNot($item->id)->orderBy('position')->orderBy('id')->lockForUpdate()->get(['id', 'position']);
        $item->position = min($position ?? $others->count(), $others->count());

        foreach ($others as $i => $other) {
            $place = $i < $item->position ? $i : $i + 1;
            if ($other->position !== $place) {
                // Without Eloquent: moving up a place is not a change of that item, so its updated_at stays.
                DB::table('board_items')->where('id', $other->id)->update(['position' => $place]);
            }
        }
    }

    private function column(BoardItem $item)
    {
        return BoardItem::where('department', $item->department)->where('status', $item->status);
    }

    private function event(BoardItem $item, string $type, string $what, User $by): void
    {
        AgentEvent::record('owner', $type, Access::name($item->department).', bord: '.self::KIND_NAMES[$item->kind]." #{$item->id} {$what}",
            ['department' => $item->department, 'item_id' => $item->id, 'kind' => $item->kind, 'user_id' => $by->id]);
    }
}
