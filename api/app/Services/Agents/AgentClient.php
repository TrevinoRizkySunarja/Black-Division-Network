<?php

namespace App\Services\Agents;

use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\TeamRun;
use App\Models\TradingJob;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/** HTTP client for the Python agent service (see docs/api-contract.md). */
class AgentClient
{
    public function chat(Conversation $conversation, string $message): AgentChatResult
    {
        $data = $this->post('/v1/chat', [
            'conversation_id' => $conversation->id,
            'session_id' => $conversation->session_id,
            'message' => $message,
        ]);

        if (! in_array($data['decision'] ?? null, ['answer', 'handoff'], true) || ! is_string($data['reply'] ?? null)) {
            throw new AgentUnavailable('malformed chat response');
        }

        return new AgentChatResult(
            decision: $data['decision'],
            reply: $data['reply'],
            confidence: (float) ($data['confidence'] ?? 0),
            flags: array_values(array_map('strval', (array) ($data['flags'] ?? []))),
            suggestedReply: isset($data['suggested_reply']) ? (string) $data['suggested_reply'] : null,
        );
    }

    public function contact(ContactSubmission $submission): ?string
    {
        try {
            $data = $this->post('/v1/contact', [
                'submission_id' => $submission->id,
                'name' => $submission->name,
                'email' => $submission->email,
                'message' => $submission->message,
            ]);
        } catch (AgentUnavailable $e) {
            Log::warning('agents unavailable for contact', ['error' => $e->getMessage()]);

            return null;
        }

        return is_string($data['suggested_reply'] ?? null) ? $data['suggested_reply'] : null;
    }

    public function report(CarbonImmutable $date): string
    {
        $data = $this->post('/v1/report', ['date' => $date->toDateString()]);

        if (! is_string($data['markdown'] ?? null)) {
            throw new AgentUnavailable('malformed report response');
        }

        return $data['markdown'];
    }

    /**
     * Hands over an assignment. The service answers 202 and reports back on /api/service/team-runs.
     *
     * @param  array<string, string>  $workflows  role => workflow
     */
    public function teamRun(TeamRun $run, array $workflows): void
    {
        $this->post('/v1/team-runs', [
            'run_id' => $run->uuid,
            'department' => $run->department,
            'title' => $run->title,
            'brief' => $run->brief,
            'workflows' => $workflows,
        ]);
    }

    /** Hands over a trial or a test. 202, or 429 while two already run; the agents report on /api/service/trading/jobs. */
    public function tradingJob(TradingJob $job): void
    {
        $this->post('/v1/trading/jobs', ['job_id' => $job->uuid, 'kind' => $job->kind, 'input' => $job->input]);
    }

    /** @return array<string, mixed> */
    private function post(string $path, array $body): array
    {
        try {
            $data = $this->http()->post($path, $body)->throw()->json();
        } catch (ConnectionException|RequestException $e) {
            throw new AgentUnavailable($e->getMessage(), previous: $e);
        }

        if (! is_array($data)) {
            throw new AgentUnavailable('agent service returned something that is not a JSON object');
        }

        return $data;
    }

    private function http(): PendingRequest
    {
        return Http::baseUrl(config('blackdivision.agents_url'))
            ->withHeaders(['X-Service-Token' => (string) config('blackdivision.service_token')])
            ->acceptJson()
            ->timeout(config('blackdivision.agents_timeout'));
    }
}
