import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createEmployeeApi,
  updateEmployeeApi,
  type ApiEmployeeRecord,
  type DepartmentRecord,
} from '../../services/employeesApi';
import { Button, Input, Modal, Select, useToast } from '../ui';

const employeeFormSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, 'Employee code must be at least 2 characters')
    .max(24, 'Employee code must be 24 characters or fewer'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be 120 characters or fewer'),
  email: z.string().trim().email('Enter a valid work email address').max(160),
  departmentId: z.string().optional(),
  roleCode: z.enum(['EMPLOYEE', 'TECHNICIAN', 'ADMIN']),
  jobTitle: z.string().trim().max(100, 'Job title must be 100 characters or fewer').optional(),
  location: z.string().trim().max(120, 'Location must be 120 characters or fewer').optional(),
  accountStatus: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED', 'DEACTIVATED']).optional(),
});

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

export interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  employee?: ApiEmployeeRecord | null;
  departments: DepartmentRecord[];
  isLiveMode: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function EmployeeFormModal({
  isOpen,
  onClose,
  mode,
  employee,
  departments,
  isLiveMode,
  token,
  onSuccess,
}: EmployeeFormModalProps) {
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: {
      employeeCode: '',
      fullName: '',
      email: '',
      departmentId: '',
      roleCode: 'EMPLOYEE',
      jobTitle: '',
      location: '',
      accountStatus: 'ACTIVE',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    if (mode === 'edit' && employee) {
      reset({
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        email: employee.email,
        departmentId: employee.department?.id ?? '',
        roleCode:
          employee.role.code === 'ADMIN' || employee.role.code === 'TECHNICIAN'
            ? employee.role.code
            : 'EMPLOYEE',
        jobTitle: employee.jobTitle ?? '',
        location: employee.location ?? '',
        accountStatus: employee.accountStatus,
      });
    } else {
      reset({
        employeeCode: '',
        fullName: '',
        email: '',
        departmentId: '',
        roleCode: 'EMPLOYEE',
        jobTitle: '',
        location: '',
        accountStatus: 'INVITED',
      });
    }
  }, [isOpen, mode, employee, reset]);

  const onSubmit = async (values: EmployeeFormValues) => {
    setServerError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved to Database',
        description:
          'Validation succeeded. Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to persist employee records.',
      });
      onClose();
      return;
    }

    if (mode === 'create') {
      const result = await createEmployeeApi(token, {
        employeeCode: values.employeeCode,
        fullName: values.fullName,
        email: values.email,
        departmentId: values.departmentId ? values.departmentId : null,
        roleCode: values.roleCode,
        jobTitle: values.jobTitle?.trim() || null,
        location: values.location?.trim() || null,
      });
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Employee Created',
        description: `${result.data.fullName} (${result.data.employeeCode}) has been added to the directory.`,
      });
    } else if (employee) {
      const result = await updateEmployeeApi(token, employee.id, {
        fullName: values.fullName,
        departmentId: values.departmentId ? values.departmentId : null,
        roleCode: values.roleCode,
        jobTitle: values.jobTitle?.trim() || null,
        location: values.location?.trim() || null,
        accountStatus: values.accountStatus,
      });
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Employee Updated',
        description: `Saved changes for ${result.data.fullName}.`,
      });
    }

    onSuccess();
    onClose();
  };

  const departmentOptions = [
    { value: '', label: 'Unassigned' },
    ...departments.map((dept) => ({ value: dept.id, label: `${dept.name} (${dept.code})` })),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'Add Employee' : 'Edit Employee'}
      description={
        mode === 'create'
          ? 'Create a new staff profile with role and department assignment.'
          : `Update directory profile for ${employee?.employeeCode ?? 'employee'}.`
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!isLiveMode ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <p className="leading-relaxed">
              Running in <strong>DEMO DATA</strong> preview mode. Form validation is active, but
              changes will not persist until PostgreSQL is connected.
            </p>
          </div>
        ) : null}

        {serverError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {serverError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Employee Code"
            placeholder="EMP-204"
            disabled={mode === 'edit'}
            error={errors.employeeCode?.message}
            {...register('employeeCode')}
          />
          <Select
            label="Role"
            error={errors.roleCode?.message}
            options={[
              { value: 'EMPLOYEE', label: 'Employee' },
              { value: 'TECHNICIAN', label: 'Technician' },
              { value: 'ADMIN', label: 'Administrator' },
            ]}
            {...register('roleCode')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            placeholder="Jordan Lee"
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <Input
            label="Work Email"
            type="email"
            placeholder="jordan.lee@northbridge.io"
            disabled={mode === 'edit'}
            error={errors.email?.message}
            {...register('email')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Department"
            error={errors.departmentId?.message}
            options={departmentOptions}
            {...register('departmentId')}
          />
          <Input
            label="Job Title"
            placeholder="Senior Systems Analyst"
            error={errors.jobTitle?.message}
            {...register('jobTitle')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Location"
            placeholder="New York HQ · Floor 3"
            error={errors.location?.message}
            {...register('location')}
          />
          {mode === 'edit' ? (
            <Select
              label="Account Status"
              error={errors.accountStatus?.message}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INVITED', label: 'Invited' },
                { value: 'SUSPENDED', label: 'Suspended' },
                { value: 'DEACTIVATED', label: 'Deactivated' },
              ]}
              {...register('accountStatus')}
            />
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {mode === 'create' ? 'Add Employee' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
