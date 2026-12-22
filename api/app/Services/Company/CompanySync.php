<?php

namespace App\Services\Company;

use App\Models\Agent;
use App\Models\CompanyTool;
use App\Models\Department;
use App\Services\Trading\Ledger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use RuntimeException;

/**
 * Writes the company register (departments, agents, tools) from the catalogue data file, and the one
 * paper trading account if it is missing. Idempotent: upserts on `key`, never deletes.
 *
 * It never touches `enabled` (Trevino's switch) and never overwrites a workflow he edited
 * (`workflow_edited_at` set). Used by `php artisan blackdivision:sync-company` and CompanySeeder.
 */
class CompanySync
{
    /**
     * @param  array|null  $data  the catalogue; defaults to the file at config('blackdivision.company_data')
     * @return array{departments: int, agents: int, tools: int, paper_account: bool}
     */
    public function run(?array $data = null): array
    {
        $data ??= $this->load();
        $this->validate($data);

        return DB::transaction(function () use ($data) {
            foreach (array_values($data['tools']) as $i => $tool) {
                CompanyTool::updateOrCreate(['key' => $tool['key']], [
                    'name' => $tool['name'],
                    'status' => $tool['status'],
                    'note' => $tool['note'] ?? null,
                    'sort' => $i + 1,
                ]);
            }

            $agents = 0;
            foreach ($data['departments'] as $i => $row) {
                $department = Department::updateOrCreate(['key' => $row['key']], [
                    'name' => $row['name'],
                    'mission' => $row['mission'],
                    'sort' => $row['sort'] ?? $i + 1,
                ]);

                foreach (array_values($row['agents']) as $j => $agentRow) {
                    $this->syncAgent($department, $agentRow, $j + 1);
                    $agents++;
                }
            }

            return [
                'departments' => count($data['departments']),
                'agents' => $agents,
                'tools' => count($data['tools']),
                'paper_account' => $this->ensurePaperAccount(),
            ];
        });
    }

    private function syncAgent(Department $department, array $row, int $sort): void
    {
        $agent = Agent::firstOrNew(['key' => $department->key.'.'.$row['slug']]);

        $agent->fill([
            'department_id' => $department->id,
            'name' => $row['name'],
            'job' => $row['job'],
            'trigger' => $row['trigger'],
            'tools' => array_values($row['tools'] ?? []),
            'needs_approval' => (bool) ($row['needs_approval'] ?? false),
            'status' => $row['status'],
            'locked' => array_key_exists($row['slug'], Agent::LOCKED),
            'sort' => $sort,
        ]);

        if (! $agent->exists || $agent->workflow_edited_at === null) {
            $agent->workflow = $row['workflow'];
        }
        if (! $agent->exists) {
            $agent->enabled = true;
        }

        $agent->save();
    }

    /**
     * Spec decision 7: the sync also creates the one paper account if it is missing. It goes through the ledger's
     * own account() (first row, else create), so there is one creation path and never a second account.
     * Skipped while the ledger tables do not exist; the register itself never depends on them.
     */
    private function ensurePaperAccount(): bool
    {
        if (! Schema::hasTable('paper_accounts')) {
            return false;
        }

        app(Ledger::class)->account();

        return true;
    }

    private function load(): array
    {
        $path = (string) config('blackdivision.company_data');
        if ($path === '' || ! is_file($path)) {
            throw new RuntimeException("Company data file not found: {$path}");
        }

        $data = require $path;
        if (! is_array($data)) {
            throw new RuntimeException("Company data file must return an array: {$path}");
        }

        return $data;
    }

    /** App-level checks for the string enums and lengths the columns cannot enforce. */
    private function validate(array $data): void
    {
        if (! isset($data['tools'], $data['departments']) || ! is_array($data['tools']) || ! is_array($data['departments'])) {
            throw new InvalidArgumentException('Company data needs "tools" and "departments".');
        }

        foreach ($data['tools'] as $tool) {
            if (! in_array($tool['status'] ?? null, CompanyTool::STATUSES, true)) {
                throw new InvalidArgumentException("Tool {$tool['key']}: unknown status.");
            }
        }

        $slugs = [];
        foreach ($data['departments'] as $department) {
            foreach ($department['agents'] ?? [] as $agent) {
                $slug = (string) ($agent['slug'] ?? '');
                if (! preg_match('/^[a-z][a-z0-9_]*$/', $slug)) {
                    throw new InvalidArgumentException("Agent slug \"{$slug}\" must be lower-case letters, digits or _.");
                }
                if (isset($slugs[$slug])) {
                    throw new InvalidArgumentException("Agent slug \"{$slug}\" is used twice; slugs are unique across the company.");
                }
                $slugs[$slug] = true;

                if (! in_array($agent['status'] ?? null, Agent::STATUSES, true)) {
                    throw new InvalidArgumentException("Agent {$slug}: unknown status.");
                }
                if (mb_strlen((string) ($agent['job'] ?? '')) > Agent::JOB_MAX) {
                    throw new InvalidArgumentException("Agent {$slug}: job is longer than ".Agent::JOB_MAX.' characters.');
                }
                if (mb_strlen((string) ($agent['workflow'] ?? '')) > Agent::WORKFLOW_MAX) {
                    throw new InvalidArgumentException("Agent {$slug}: workflow is longer than ".Agent::WORKFLOW_MAX.' characters.');
                }
            }
        }
    }
}
