<?php

namespace App\Services\Documents;

use Symfony\Component\HttpKernel\Exception\HttpException;

/** The document is not in a state that allows this (409), or the offer is no longer open (410). */
class DocumentConflict extends HttpException
{
    public function __construct(string $message, int $status = 409)
    {
        parent::__construct($status, $message);
    }
}
