import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Clock3,
  Eye,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserX,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/common/Avatar';
import { EmptyState } from '../components/common/EmptyState';
import { ConfirmDeactivateModal } from '../components/employees/ConfirmDeactivateModal';
import { DepartmentFormModal } from '../components/employees/DepartmentFormModal';
import { EmployeeFormModal } from '../components/employees/EmployeeFormModal';
import { EmployeeProfileModal } from '../components/employees/EmployeeProfileModal';
import { Button, Skeleton, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_EMPLOYEES } from '../data/demoData';
import { useDatabaseStatus } from '../hooks/useDatabaseStatus';
import {
  deactivateEmployeeApi,
  deleteDepartmentApi,
  fetchDepartmentsApi,
  fetchEmployeesApi,
  type ApiEmployeeRecord,
  type DepartmentRecord,
} from '../services/employeesApi';

type ActiveTab = 'employees' | 'departments';
type SortKey = 'name' | 'code' | 'assets';
type StatusFilter = 'ALL' | 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'DEACTIVATED';

const DEPT_CODE_MAP: Record<string, { code: string; costCenter: string }> = {
  'Platform Engineering': { code: 'ENG', costCenter: 'CC-1010' },
  'Finance & Payroll': { code: 'FIN', costCenter: 'CC-2040' },
  'Product Design': { code: 'DSN', costCenter: 'CC-1080' },
  'Customer Success': { code: 'CSX', costCenter: 'CC-3020' },
  'Legal & Compliance': { code: 'LGL', costCenter: 'CC-2090' },
  'Workplace Operations': { code: 'OPS', costCenter: 'CC-4010' },
  'People & Talent': { code: 'PPL', costCenter: 'CC-2010' },
};

function deriveDemoData(): {
  employees: ApiEmployeeRecord[];
  departments: DepartmentRecord[];
} {
  const deptCounts = new Map<string, number>();
  for (const emp of DEMO_EMPLOYEES) {
    deptCounts.set(emp.department, (deptCounts.get(emp.department) ?? 0) + 1);
  }

  const departments: DepartmentRecord[] = Array.from(deptCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, memberCount], index) => {
      const meta = DEPT_CODE_MAP[name] ?? {
        code: name.slice(0, 3).toUpperCase(),
        costCenter: `CC-${5000 + index * 10}`,
      };
      return {
        id: `demo-dept-${meta.code.toLowerCase()}`,
        name,
        code: meta.code,
        costCenter: meta.costCenter,
        memberCount,
      };
    });

  const deptByName = new Map(departments.map((d) => [d.name, d]));

  const employees: ApiEmployeeRecord[] = DEMO_EMPLOYEES.map((emp) => {
    const dept = deptByName.get(emp.department) ?? null;
    return {
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      jobTitle: emp.jobTitle,
      location: emp.location,
      accountStatus: 'ACTIVE',
      isTechnician: false,
      isActive: true,
      department: dept ? { id: dept.id, name: dept.name, code: dept.code } : null,
      role: { id: 'demo-role-employee', name: 'Employee', code: 'EMPLOYEE' },
      assignedAssets: emp.assignedAssetNames.map((name, i) => ({
        id: `${emp.id}-ast-${i}`,
        assetTag: `AST-0${100 + i}`,
        deviceName: name,
        deviceType: 'HARDWARE',
        status: 'ASSIGNED',
        condition: 'GOOD',
      })),
    };
  });

  return { employees, departments };
}

function StatusLabel({ status }: { status: ApiEmployeeRecord['accountStatus'] }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-emerald-700 whitespace-nowrap dark:text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Active</span>
      </span>
    );
  }
  if (status === 'INVITED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-blue-700 whitespace-nowrap dark:text-blue-400">
        <Clock3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Invited</span>
      </span>
    );
  }
  if (status === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-amber-700 whitespace-nowrap dark:text-amber-400">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Suspended</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-slate-500 whitespace-nowrap dark:text-slate-400">
      <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Deactivated</span>
    </span>
  );
}

export function EmployeesPage() {
  const { dbHealth } = useDatabaseStatus();
  const { token, isAuthenticated, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const canManage = isLiveMode ? hasRole('ADMIN') : true;

  const [activeTab, setActiveTab] = useState<ActiveTab>('employees');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Modals state
  const [employeeModal, setEmployeeModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    employee: ApiEmployeeRecord | null;
  }>({ open: false, mode: 'create', employee: null });

  const [profileEmployee, setProfileEmployee] = useState<ApiEmployeeRecord | null>(null);

  const [departmentModal, setDepartmentModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    department: DepartmentRecord | null;
  }>({ open: false, mode: 'create', department: null });

  const [deactivateTarget, setDeactivateTarget] = useState<ApiEmployeeRecord | null>(null);
  const [deleteDeptTarget, setDeleteDeptTarget] = useState<DepartmentRecord | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const demoBundle = useMemo(() => deriveDemoData(), []);

  const employeesQuery = useQuery({
    queryKey: ['employees', 'list'],
    queryFn: async () => {
      const result = await fetchEmployeesApi(token, '?includeInactive=true&limit=100');
      if (!result.ok) {
        throw new Error(result.message);
      }
      return result.data;
    },
    enabled: isLiveMode,
  });

  const departmentsQuery = useQuery({
    queryKey: ['departments', 'list'],
    queryFn: async () => {
      const result = await fetchDepartmentsApi(token);
      if (!result.ok) {
        throw new Error(result.message);
      }
      return result.data;
    },
    enabled: isLiveMode,
  });

  const allEmployees = isLiveMode ? (employeesQuery.data ?? []) : demoBundle.employees;
  const allDepartments = isLiveMode ? (departmentsQuery.data ?? []) : demoBundle.departments;

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allEmployees.filter((emp) => {
      if (departmentFilter !== 'ALL' && emp.department?.id !== departmentFilter) return false;
      if (statusFilter !== 'ALL' && emp.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.department?.name ?? '').toLowerCase().includes(q) ||
        (emp.jobTitle ?? '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.fullName.localeCompare(b.fullName);
      } else if (sortBy === 'code') {
        cmp = a.employeeCode.localeCompare(b.employeeCode);
      } else {
        cmp = a.assignedAssets.length - b.assignedAssets.length;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [allEmployees, search, departmentFilter, statusFilter, sortBy, sortDir]);

  const toggleSort = (nextKey: SortKey) => {
    if (sortBy === nextKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(nextKey);
      setSortDir(nextKey === 'assets' ? 'desc' : 'asc');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setDepartmentFilter('ALL');
    setStatusFilter('ALL');
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['employees'] });
    queryClient.invalidateQueries({ queryKey: ['departments'] });
    queryClient.invalidateQueries({ queryKey: ['employee-detail'] });
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setConfirmError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved to Database',
        description:
          'Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to deactivate employee accounts.',
      });
      setDeactivateTarget(null);
      return;
    }

    setConfirmBusy(true);
    const result = await deactivateEmployeeApi(token, deactivateTarget.id);
    setConfirmBusy(false);

    if (!result.ok) {
      setConfirmError(result.message);
      return;
    }

    const warnings = result.data.warnings;
    const warningNote =
      warnings && (warnings.assignedAssetsCount > 0 || warnings.openTicketsCount > 0)
        ? ` Note: ${warnings.assignedAssetsCount} assigned asset(s) and ${warnings.openTicketsCount} open ticket(s) still linked.`
        : '';

    showToast({
      tone: 'success',
      title: 'Employee Deactivated',
      description: `${deactivateTarget.fullName} has been marked deactivated.${warningNote}`,
    });
    setDeactivateTarget(null);
    setProfileEmployee(null);
    invalidateAll();
  };

  const handleConfirmDeleteDepartment = async () => {
    if (!deleteDeptTarget) return;
    setConfirmError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved to Database',
        description:
          'Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to delete departments.',
      });
      setDeleteDeptTarget(null);
      return;
    }

    setConfirmBusy(true);
    const result = await deleteDepartmentApi(token, deleteDeptTarget.id);
    setConfirmBusy(false);

    if (!result.ok) {
      setConfirmError(result.message);
      return;
    }

    showToast({
      tone: 'success',
      title: 'Department Deleted',
      description: `${deleteDeptTarget.name} has been removed.`,
    });
    setDeleteDeptTarget(null);
    invalidateAll();
  };

  const hasFilters = Boolean(search || departmentFilter !== 'ALL' || statusFilter !== 'ALL');

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Employees &amp; Departments
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isLiveMode
              ? `Live PostgreSQL directory · ${allEmployees.length} employees across ${allDepartments.length} departments`
              : `Staff directory and department structure · ${allEmployees.length} records (DEMO DATA)`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage ? (
            activeTab === 'employees' ? (
              <Button
                onClick={() =>
                  setEmployeeModal({ open: true, mode: 'create', employee: null })
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Employee
              </Button>
            ) : (
              <Button
                onClick={() =>
                  setDepartmentModal({ open: true, mode: 'create', department: null })
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Department
              </Button>
            )
          ) : null}
        </div>
      </div>

      {/* Segmented tabs */}
      <div
        className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800"
        role="tablist"
        aria-label="Directory views"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'employees'}
          onClick={() => setActiveTab('employees')}
          className={`flex items-center gap-2 border-b-2 pb-2.5 text-xs font-medium transition-colors ${
            activeTab === 'employees'
              ? 'border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Employee Directory
          <span className="text-[11px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
            {allEmployees.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'departments'}
          onClick={() => setActiveTab('departments')}
          className={`flex items-center gap-2 border-b-2 pb-2.5 text-xs font-medium transition-colors ${
            activeTab === 'departments'
              ? 'border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
          Departments
          <span className="text-[11px] font-medium text-slate-400 tabular-nums dark:text-slate-500">
            {allDepartments.length}
          </span>
        </button>
      </div>

      {activeTab === 'employees' ? (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by employee ID, name, email, or department..."
                  aria-label="Search employees"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-800"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  aria-label="Filter by department"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
                >
                  <option value="ALL">All Departments</option>
                  {allDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  aria-label="Filter by account status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INVITED">Invited</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </select>

                {hasFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {isLiveMode && employeesQuery.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : isLiveMode && employeesQuery.isError ? (
              <div className="p-6 text-center text-xs text-red-700 dark:text-red-400">
                {(employeesQuery.error as Error).message}
              </div>
            ) : filteredEmployees.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No employees found"
                description="No directory records match your current search or filter selection."
                actionLabel={hasFilters ? 'Clear Filters' : undefined}
                onAction={hasFilters ? clearFilters : undefined}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('code')}
                          className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          Employee ID
                          <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('name')}
                          className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          Name
                          <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">Department</th>
                      <th className="py-3 px-3 whitespace-nowrap">Email</th>
                      <th className="py-3 px-3 whitespace-nowrap">Status</th>
                      <th className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleSort('assets')}
                          className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          Assets
                          <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </th>
                      <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                    {filteredEmployees.map((emp) => (
                      <tr
                        key={emp.id}
                        className="group cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
                        onClick={() => setProfileEmployee(emp)}
                      >
                        <td className="py-3.5 pl-5 pr-3 font-mono font-medium text-slate-700 whitespace-nowrap tabular-nums dark:text-slate-300">
                          {emp.employeeCode}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={emp.fullName} size="sm" />
                            <div>
                              <p className="font-medium text-slate-900 whitespace-nowrap dark:text-slate-100">
                                {emp.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500 whitespace-nowrap dark:text-slate-400">
                                {emp.jobTitle || emp.role.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap dark:text-slate-300">
                          <p>{emp.department?.name ?? 'Unassigned'}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.location || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap dark:text-slate-300">
                          {emp.email}
                        </td>
                        <td className="py-3.5 px-3 font-medium">
                          <StatusLabel status={emp.accountStatus} />
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap dark:text-slate-300">
                          <span className="font-medium text-slate-900 tabular-nums dark:text-slate-100">
                            {emp.assignedAssets.length}
                          </span>
                          {emp.assignedAssets.length > 0 ? (
                            <span className="ml-1.5 hidden text-slate-500 xl:inline dark:text-slate-400">
                              · {emp.assignedAssets.map((a) => a.deviceName).join(', ')}
                            </span>
                          ) : null}
                        </td>
                        <td
                          className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setProfileEmployee(emp)}
                              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                              aria-label={`View profile for ${emp.fullName}`}
                              title="View Profile"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {canManage ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEmployeeModal({
                                      open: true,
                                      mode: 'edit',
                                      employee: emp,
                                    })
                                  }
                                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                  aria-label={`Edit ${emp.fullName}`}
                                  title="Edit Employee"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                {emp.accountStatus !== 'DEACTIVATED' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmError(null);
                                      setDeactivateTarget(emp);
                                    }}
                                    className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                                    aria-label={`Deactivate ${emp.fullName}`}
                                    title="Deactivate Employee"
                                  >
                                    <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {isLiveMode && departmentsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : isLiveMode && departmentsQuery.isError ? (
            <div className="p-6 text-center text-xs text-red-700 dark:text-red-400">
              {(departmentsQuery.error as Error).message}
            </div>
          ) : allDepartments.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No departments yet"
              description="Create departments to organize staff, hardware assignments, and reporting."
              actionLabel={canManage ? 'Add Department' : undefined}
              onAction={
                canManage
                  ? () =>
                      setDepartmentModal({
                        open: true,
                        mode: 'create',
                        department: null,
                      })
                  : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3 whitespace-nowrap">Code</th>
                    <th className="py-3 px-3 whitespace-nowrap">Department Name</th>
                    <th className="py-3 px-3 whitespace-nowrap">Cost Center</th>
                    <th className="py-3 px-3 whitespace-nowrap">Members</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  {allDepartments.map((dept) => {
                    const hasMembers = dept.memberCount > 0;
                    return (
                      <tr key={dept.id} className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50">
                        <td className="py-3.5 pl-5 pr-3 font-mono font-medium text-slate-700 whitespace-nowrap tabular-nums dark:text-slate-300">
                          {dept.code}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-slate-900 whitespace-nowrap dark:text-slate-100">
                          {dept.name}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-slate-600 whitespace-nowrap tabular-nums dark:text-slate-400">
                          {dept.costCenter || '—'}
                        </td>
                        <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap tabular-nums dark:text-slate-300">
                          <span className="font-medium text-slate-900 dark:text-slate-100">{dept.memberCount}</span>{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            member{dept.memberCount === 1 ? '' : 's'}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {canManage ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setDepartmentModal({
                                    open: true,
                                    mode: 'edit',
                                    department: dept,
                                  })
                                }
                                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                aria-label={`Edit ${dept.name}`}
                                title="Edit Department"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={hasMembers}
                                onClick={() => {
                                  setConfirmError(null);
                                  setDeleteDeptTarget(dept);
                                }}
                                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400 dark:disabled:hover:text-slate-400"
                                aria-label={`Delete ${dept.name}`}
                                title={
                                  hasMembers
                                    ? 'Reassign members before deleting this department'
                                    : 'Delete Department'
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">Read-only</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <EmployeeFormModal
        isOpen={employeeModal.open}
        onClose={() => setEmployeeModal({ open: false, mode: 'create', employee: null })}
        mode={employeeModal.mode}
        employee={employeeModal.employee}
        departments={allDepartments}
        isLiveMode={isLiveMode}
        token={token}
        onSuccess={invalidateAll}
      />

      <EmployeeProfileModal
        isOpen={Boolean(profileEmployee)}
        onClose={() => setProfileEmployee(null)}
        employee={profileEmployee}
        isLiveMode={isLiveMode}
        token={token}
        canManage={canManage}
        onEdit={(emp) => {
          setProfileEmployee(null);
          setEmployeeModal({ open: true, mode: 'edit', employee: emp });
        }}
        onDeactivate={(emp) => {
          setConfirmError(null);
          setDeactivateTarget(emp);
        }}
      />

      <DepartmentFormModal
        isOpen={departmentModal.open}
        onClose={() => setDepartmentModal({ open: false, mode: 'create', department: null })}
        mode={departmentModal.mode}
        department={departmentModal.department}
        isLiveMode={isLiveMode}
        token={token}
        onSuccess={invalidateAll}
      />

      <ConfirmDeactivateModal
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        title="Deactivate Employee"
        description={`Are you sure you want to deactivate ${deactivateTarget?.fullName ?? 'this employee'} (${deactivateTarget?.employeeCode ?? ''})? They will no longer be able to sign in.`}
        warningText={
          deactivateTarget && deactivateTarget.assignedAssets.length > 0
            ? `This employee currently has ${deactivateTarget.assignedAssets.length} assigned hardware asset(s). Please arrange asset recovery.`
            : null
        }
        confirmLabel="Deactivate Account"
        isLoading={confirmBusy}
        error={confirmError}
        onConfirm={handleConfirmDeactivate}
      />

      <ConfirmDeactivateModal
        isOpen={Boolean(deleteDeptTarget)}
        onClose={() => setDeleteDeptTarget(null)}
        title="Delete Department"
        description={`Are you sure you want to delete ${deleteDeptTarget?.name ?? 'this department'} (${deleteDeptTarget?.code ?? ''})? This action cannot be undone.`}
        confirmLabel="Delete Department"
        isLoading={confirmBusy}
        error={confirmError}
        onConfirm={handleConfirmDeleteDepartment}
      />
    </div>
  );
}
