<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\FormIndexRequest;
use App\Http\Requests\FormUpdateRequest;
use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

/** The form inbox: every submitted form with a status and an owner. See the form inbox design doc. */
class FormController extends Controller
{
    private const OPEN = ['new', 'in_progress'];

    public function index(FormIndexRequest $request): JsonResponse
    {
        $query = ContactSubmission::with('assignee:id,name');

        if ($status = $request->input('status')) {
            // "open" = everything that still needs work (new + in_progress)
            $status === 'open' ? $query->whereIn('status', self::OPEN) : $query->where('status', $status);
        }
        if ($form = $request->input('form')) {
            $query->where('form', $form);
        }
        if ($assigned = $request->input('assigned')) {
            match ($assigned) {
                'me' => $query->where('assigned_to', $request->user()->id),
                'unassigned' => $query->whereNull('assigned_to'),
                default => $query->where('assigned_to', (int) $assigned),
            };
        }
        if (($q = trim((string) $request->input('q'))) !== '') {
            // "!" is the ESCAPE character, so %, _ and ! in the search text match literally.
            $like = '%'.preg_replace('/([!%_])/', '!$1', mb_strtolower($q)).'%';
            $query->where(fn (Builder $w) => $w
                ->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$like])
                ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$like])
                ->orWhereRaw("LOWER(message) LIKE ? ESCAPE '!'", [$like]));
        }

        $page = $query->orderByDesc('created_at')->orderByDesc('id')->paginate(20);
        $page->getCollection()->transform(fn (ContactSubmission $s) => $this->present($s));

        return response()->json($page->toArray() + ['counts' => $this->counts($request->user())]);
    }

    public function show(int $id): JsonResponse
    {
        $submission = ContactSubmission::with('assignee:id,name')->findOrFail($id);

        $actions = Action::query()
            ->where(fn (Builder $q) => $q
                ->where(fn (Builder $e) => $e->where('type', 'email_reply')->where('payload->contact_submission_id', $submission->id))
                ->when($submission->conversation_id, fn (Builder $q) => $q->orWhere(fn (Builder $h) => $h->where('type', 'chat_handoff')->where('payload->conversation_id', $submission->conversation_id))))
            ->orderBy('id')
            ->get(['id', 'type', 'status'])
            ->map(fn (Action $a) => ['id' => $a->id, 'type' => $a->type, 'status' => $a->status])
            ->all();

        return response()->json(['data' => $this->present($submission) + ['actions' => $actions]]);
    }

    public function update(FormUpdateRequest $request, int $id): JsonResponse
    {
        $submission = ContactSubmission::findOrFail($id);
        $data = $request->validated();

        $statusChanged = array_key_exists('status', $data) && $data['status'] !== $submission->status;
        $newAssignee = array_key_exists('assigned_to', $data) && $data['assigned_to'] !== null ? (int) $data['assigned_to'] : null;
        $assignChanged = array_key_exists('assigned_to', $data) && $newAssignee !== $submission->assigned_to;
        $from = $submission->status;
        $before = $submission->assigned_to;

        if ($statusChanged || $assignChanged) {
            $submission->update($data);
        }

        // Summaries carry ids only: no names, emails or message text.
        if ($statusChanged) {
            AgentEvent::record('owner', 'form.status_changed', "Form #{$submission->id} status {$from} -> {$submission->status}",
                ['form_id' => $submission->id, 'by' => $request->user()->id, 'from' => $from, 'to' => $submission->status]);
        }
        if ($assignChanged) {
            $to = $submission->assigned_to === null ? 'nobody' : "user #{$submission->assigned_to}";
            AgentEvent::record('owner', 'form.assigned', "Form #{$submission->id} assigned to {$to}",
                ['form_id' => $submission->id, 'by' => $request->user()->id, 'from' => $before, 'to' => $submission->assigned_to]);
        }

        return response()->json(['data' => $this->present($submission->load('assignee:id,name'))]);
    }

    public function assignees(): JsonResponse
    {
        $roles = collect(User::ABILITIES)->filter(fn (array $a) => in_array('manage-forms', $a, true))->keys()->all();

        return response()->json(['data' => User::whereIn('role', $roles)->orderBy('name')->orderBy('id')->get(['id', 'name'])
            ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])->all()]);
    }

    /** Team-wide numbers: they ignore every filter. */
    private function counts(User $me): array
    {
        $byStatus = ContactSubmission::selectRaw('status, COUNT(*) as n')->groupBy('status')->pluck('n', 'status');
        $counts = [];
        foreach (ContactSubmission::STATUSES as $status) {
            $counts[$status] = (int) ($byStatus[$status] ?? 0);
        }

        $open = fn () => ContactSubmission::whereIn('status', self::OPEN);
        $counts['mine'] = $open()->where('assigned_to', $me->id)->count();
        $counts['unassigned'] = $open()->whereNull('assigned_to')->count();

        return $counts;
    }

    private function present(ContactSubmission $s): array
    {
        return [
            'id' => $s->id,
            'form' => $s->form,
            'status' => $s->status,
            'name' => $s->name,
            'email' => $s->email,
            'message' => $s->message,
            'created_at' => $s->created_at,
            'updated_at' => $s->updated_at,
            'conversation_id' => $s->conversation_id,
            'assigned_to' => $s->assignee ? ['id' => $s->assignee->id, 'name' => $s->assignee->name] : null,
        ];
    }
}
