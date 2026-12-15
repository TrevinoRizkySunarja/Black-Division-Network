<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** Plain-text reply to a customer; only ever sent after an owner approved it. */
class ReplyMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $body, public string $subjectLine) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->subjectLine);
    }

    public function content(): Content
    {
        return new Content(text: 'mail.reply', with: ['text' => $this->body, 'business' => config('blackdivision.business_name')]);
    }
}
