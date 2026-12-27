import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createDepartmentApi,
  updateDepartmentApi,
  type DepartmentRecord,
} from '../../services/employeesApi';
import { Button, Input, Modal, useToast } from '../ui';

const departmentFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(100, 'Department name must be 100 characters or fewer'),
  code: z
    .string()
    .trim()
    .min(2, 'Department code must be at least 2 characters')
    .max(16, 'Department code must be 16 characters or fewer'),
  costCenter: z.string().trim().max(32, 'Cost center must be 32 characters or fewer').optional(),
});

type DepartmentFormValues = z.infer<typeof departmentFormSchema>;

export interface DepartmentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  department?: DepartmentRecord | null;
  isLiveMode: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function DepartmentFormModal({
  isOpen,
  onClose,
  mode,
  department,
  isLiveMode,
  token,
  onSuccess,
}: DepartmentFormModalProps) {
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentFormSchema),
    defaultValues: {
      name: '',
      code: '',
      costCenter: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    if (mode === 'edit' && department) {
      reset({
        name: department.name,
        code: department.code,
        costCenter: department.costCenter ?? '',
      });
    } else {
      reset({
        name: '',
        code: '',
        costCenter: '',
      });
    }
  }, [isOpen, mode, department, reset]);

  const onSubmit = async (values: DepartmentFormValues) => {
    setServerError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved to Database',
        description:
          'Validation succeeded. Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to persist departments.',
      });
      onClose();
      return;
    }

    const payload = {
      name: values.name,
      code: values.code.toUpperCase(),
      costCenter: values.costCenter?.trim() || null,
    };

    if (mode === 'create') {
      const result = await createDepartmentApi(token, payload);
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Department Created',
        description: `${result.data.name} (${result.data.code}) is now available for staff assignments.`,
      });
    } else if (department) {
      const result = await updateDepartmentApi(token, department.id, payload);
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Department Updated',
        description: `Saved changes for ${result.data.name}.`,
      });
    }

    onSuccess();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'Add Department' : 'Edit Department'}
      description={
        mode === 'create'
          ? 'Create an organizational department for staff and cost tracking.'
          : `Update details for ${department?.name ?? 'department'}.`
      }
      maxWidth="md"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!isLiveMode ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <p className="leading-relaxed">
              Running in <strong>DEMO DATA</strong> preview mode. Changes will not persist until
              PostgreSQL is connected.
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

        <Input
          label="Department Name"
          placeholder="Security Engineering"
          error={errors.name?.message}
          {...register('name')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Department Code"
            placeholder="SEC"
            helperText="Short uppercase identifier"
            error={errors.code?.message}
            {...register('code')}
          />
          <Input
            label="Cost Center (Optional)"
            placeholder="CC-4100"
            error={errors.costCenter?.message}
            {...register('costCenter')}
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {mode === 'create' ? 'Create Department' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
