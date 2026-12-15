<?php

namespace App\Services\Agents;

final readonly class AgentChatResult
{
    /** @param list<string> $flags */
    public function __construct(
        public string $decision,
        public string $reply,
        public float $confidence,
        public array $flags,
        public ?string $suggestedReply,
    ) {}
}
