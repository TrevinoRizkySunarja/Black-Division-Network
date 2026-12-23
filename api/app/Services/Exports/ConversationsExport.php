<?php

namespace App\Services\Exports;

use App\Models\ChatMessage;
use App\Models\Conversation;

class ConversationsExport implements Exporter
{
    public function headers(): array
    {
        return ['Nr', 'Gestart', 'Status', 'Berichten', 'Naam bezoeker', 'E-mail bezoeker', 'Laatste vraag'];
    }

    public function rows(ExportRange $range): iterable
    {
        $lastQuestion = ChatMessage::select('text')->whereColumn('conversation_id', 'conversations.id')
            ->where('role', 'visitor')->orderByDesc('id')->limit(1);

        $query = Conversation::query()
            ->where('created_at', '>=', $range->since())->where('created_at', '<', $range->until())
            ->select('conversations.*')->selectSub($lastQuestion, 'last_question');

        // lazyById pages by id and orders by id itself. An extra orderBy('created_at') would make it skip rows
        // whenever created_at and id disagree, so the order is left to lazyById alone.

        foreach ($query->lazyById(500) as $c) {
            yield [
                $c->id,
                $range->dateTimeCell($c->created_at),
                CellSanitizer::text($c->status),
                (int) $c->message_count,
                CellSanitizer::text($c->visitor_name),
                CellSanitizer::text($c->visitor_email),
                CellSanitizer::text($c->last_question),
            ];
        }
    }
}
