<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One level of one person at one department. Read it through App\Services\Departments\Access, never directly. */
class DepartmentAccess extends Model
{
    protected $table = 'department_access';

    protected $fillable = ['user_id', 'department', 'level'];
}
