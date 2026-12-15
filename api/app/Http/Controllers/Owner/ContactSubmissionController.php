<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\ContactSubmission;
use Illuminate\Http\JsonResponse;

class ContactSubmissionController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(ContactSubmission::latest('id')->paginate(20));
    }
}
