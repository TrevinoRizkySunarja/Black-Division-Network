<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\BoardItem;
use App\Models\Department;
use App\Rules\BoardFile;
use App\Rules\PlainText;
use App\Services\Departments\Board;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The board of a department. The routes ask for the level: view to read, edit to change. */
class BoardController extends Controller
{
    public function __construct(private readonly Board $board) {}

    public function index(Request $request, Department $department): JsonResponse
    {
        $request->validate(['deleted' => ['sometimes', 'boolean']]);
        if ($request->boolean('deleted')) {
            return $this->deleted($department);
        }

        $items = BoardItem::with('creator:id,name')->where('department', $department->key)->orderBy('position')->orderBy('id')->get();

        return response()->json(['data' => $items->map(fn (BoardItem $item) => $item->toItemArray())->all()]);
    }

    /** What can still be put back, so only for who may do that. */
    private function deleted(Department $department): JsonResponse
    {
        Gate::authorize('edit-department', $department);
        $items = BoardItem::onlyTrashed()->with('creator:id,name')->where('department', $department->key)
            ->orderByDesc('deleted_at')->orderByDesc('id')->limit(100)->get();

        return response()->json(['data' => $items->map(fn (BoardItem $item) => $item->toItemArray() + ['deleted_at' => $item->deleted_at->toJSON()])->all()]);
    }

    public function store(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(BoardItem::KINDS)],
            'title' => ['required', ...$this->title()],
            'body' => $this->body(),
            'url' => ['nullable', 'required_if:kind,link', 'prohibited_unless:kind,link', ...$this->url()],
            'file' => ['nullable', 'required_if:kind,file', 'prohibited_unless:kind,file', new BoardFile],
            'status' => ['sometimes', 'required', Rule::in(BoardItem::STATUSES)],
        ], [
            'file.uploaded' => 'Het uploaden lukte niet. Een bestand mag hooguit 8 MB zijn.',
            'file.required_if' => 'Kies een bestand.',
            'url.required_if' => 'Vul een link in.',
            'url.url' => 'Een link begint met http:// of https://.',
        ]);
        unset($data['file']);

        return response()->json(['data' => $this->board->add($department, $data, $request->file('file'), $request->user())->toItemArray()], 201);
    }

    public function update(Request $request, Department $department, int $item): JsonResponse
    {
        $item = $this->item($department, $item);
        $data = $request->validate([
            'title' => ['sometimes', 'required', ...$this->title()],
            'body' => ['sometimes', ...$this->body()],
            'url' => $item->kind === 'link' ? ['sometimes', 'required', ...$this->url()] : ['prohibited'],
            'status' => ['sometimes', 'required', Rule::in(BoardItem::STATUSES)],
            'position' => ['sometimes', 'required', 'integer', 'min:0', 'max:100000'],
        ], ['url.url' => 'Een link begint met http:// of https://.']);
        if (isset($data['position'])) {
            $data['position'] = (int) $data['position'];
        }

        return response()->json(['data' => $this->board->change($item, $data, $request->user())->toItemArray()]);
    }

    public function destroy(Request $request, Department $department, int $item): Response
    {
        $this->board->remove($this->item($department, $item), $request->user());

        return response()->noContent();
    }

    public function restore(Request $request, Department $department, int $item): JsonResponse
    {
        $item = BoardItem::withTrashed()->where('department', $department->key)->findOrFail($item);

        return response()->json(['data' => $this->board->restore($item, $request->user())->toItemArray()]);
    }

    /** Always a download: a browser never opens it inside our own domain. */
    public function file(Department $department, int $item): StreamedResponse
    {
        $item = $this->item($department, $item);
        $disk = Storage::disk(Board::DISK);
        abort_if($item->file_path === null || ! $disk->exists($item->file_path), 404);

        return $disk->download($item->file_path, $item->file_name, [
            'Content-Type' => $item->file_mime,
            'Cache-Control' => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Only within this department, so an id from another board is simply not found. */
    private function item(Department $department, int $id): BoardItem
    {
        return BoardItem::where('department', $department->key)->findOrFail($id);
    }

    private function title(): array
    {
        return ['string', 'max:160', new PlainText];
    }

    private function body(): array
    {
        return ['nullable', 'string', 'max:5000', new PlainText(lines: true)];
    }

    private function url(): array
    {
        return ['string', 'max:2048', 'url:http,https', new PlainText];
    }
}
