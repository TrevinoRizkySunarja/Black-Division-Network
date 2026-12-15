<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\ContactRequest;
use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Services\Agents\AgentClient;
use Illuminate\Http\JsonResponse;

class ContactController extends Controller
{
    public function store(ContactRequest $request, AgentClient $agents): JsonResponse
    {
        $submission = ContactSubmission::create([
            'name' => trim($request->string('name')),
            'email' => trim($request->string('email')),
            'message' => trim($request->string('message')),
            'consent_at' => now(),
        ]);

        AgentEvent::record('api', 'contact.submitted', "Contact form from {$submission->name}", ['contact_submission_id' => $submission->id]);

        $suggested = $agents->contact($submission);

        Action::create([
            'type' => 'email_reply',
            'proposed_by' => 'commander',
            'reason' => $suggested === null ? 'agents unavailable, write reply manually' : 'reply to contact form',
            'payload' => [
                'contact_submission_id' => $submission->id,
                'to' => $submission->email,
                'subject' => 'Re: je bericht aan '.config('blackdivision.business_name'),
                'suggested_reply' => $suggested ?? '',
            ],
        ]);

        return response()->json(['ok' => true], 201);
    }
}
