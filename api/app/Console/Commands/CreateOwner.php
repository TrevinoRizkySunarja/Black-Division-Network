<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/** Creates (or promotes) an owner account; used in production, where the demo seed is skipped. */
class CreateOwner extends Command
{
    protected $signature = 'blackdivision:owner {email} {--name=Owner}';

    protected $description = 'Create an owner account with a strong password';

    public function handle(): int
    {
        $password = (string) $this->secret('Password (12+ characters, letters and numbers)');
        $validator = Validator::make(
            ['email' => $this->argument('email'), 'password' => $password],
            ['email' => ['required', 'email', 'max:190'], 'password' => ['required', Password::min(12)->letters()->numbers()]],
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $user = User::updateOrCreate(
            ['email' => $this->argument('email')],
            ['name' => (string) $this->option('name'), 'password' => $password, 'role' => 'owner'],
        );
        $this->info("Owner {$user->email} is ready.");

        return self::SUCCESS;
    }
}
