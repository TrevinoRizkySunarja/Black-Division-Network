<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\AgentUpdateRequest;
use App\Models\Agent;
use App\Models\AgentEvent;
use Illuminate\Http\JsonResponse;

/** One agent with its workflow and recent events; PATCH switches it or edits its workflow (can:manage-agents). */
class AgentController extends Controller
{
    public function show(Agent $agent): JsonResponse
    {
        // agent_events.agent holds the slug (spec decision 4). Payloads stay out: they can hold visitor data.
        $events = AgentEvent::where('agent', $agent->slug())
            ->latest('id')
            ->limit(20)
            ->get(['id', 'type', 'summary', 'created_at']);

        return response()->json(['agent' => $agent->toDetailArray(), 'events' => $events]);
    }

    public function update(AgentUpdateRequest $request, Agent $agent): JsonResponse
    {
        $data = $request->validated();
        $changed = [];

        // The boolean rule accepts true/false/1/0/"1"/"0"; a cast turns all of them into a real bool.
        if (array_key_exists('enabled', $data) && (bool) $data['enabled'] !== $agent->enabled) {
            $agent->enabled = (bool) $data['enabled'];
            $changed[] = 'enabled';
        }
        // TrimStrings trims the request, so compare trimmed: sending the same text back is not an edit.
        if (array_key_exists('workflow', $data) && trim($data['workflow']) !== trim((string) $agent->workflow)) {
            $agent->workflow = $data['workflow'];
            $agent->workflow_edited_at = now(); // from now on blackdivision:sync-company keeps this text
            $changed[] = 'workflow';
        }

        if ($changed !== []) {
            $agent->save();
            AgentEvent::record('owner', 'agent.updated', $this->summary($agent, $changed), [
                'agent' => $agent->key,
                'changed' => $changed,
                'enabled' => $agent->enabled,
                'user_id' => $request->user()->id,
            ]);
        }

        return response()->json(['agent' => $agent->fresh()->toDetailArray()]);
    }

    /** @param  list<string>  $changed */
    private function summary(Agent $agent, array $changed): string
    {
        $parts = [];
        if (in_array('enabled', $changed, true)) {
            $parts[] = $agent->enabled ? 'aangezet' : 'uitgezet';
        }
        if (in_array('workflow', $changed, true)) {
            $parts[] = 'workflow aangepast';
        }

        return "{$agent->name}: ".implode(', ', $parts);
    }
}
