import { zodResolver } from '@hookform/resolvers/zod';
import { Database, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../../contexts/AuthContext';
import { analyzeTicketAiApi } from '../../services/aiApi';
import { createTicketApi, type TicketMetaOptions } from '../../services/ticketsApi';
import type { DbHealthResponse } from '../../types/helpdesk';
import { Button, Input, Modal, Select, Textarea, useToast } from '../ui';

const createTicketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(5, 'Please enter a descriptive subject (at least 5 characters).')
    .max(160, 'Subject must be 160 characters or fewer.'),
  category: z.enum([
    'Hardware Support',
    'Network & VPN',
    'Identity & Access',
    'Software Licensing',
    'Infrastructure',
    'Peripherals',
  ]),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  requesterEmail: z
    .string()
    .trim()
    .email('Please enter a valid corporate email address.')
    .optional()
    .or(z.literal('')),
  assigneeId: z.string().optional(),
  assetTag: z
    .string()
    .trim()
    .max(32, 'Asset tag must be 32 characters or fewer.')
    .optional(),
  description: z
    .string()
    .trim()
    .min(15, 'Please include technical details (at least 15 characters).')
    .max(4000, 'Description must be 4000 characters or fewer.'),
});

type CreateTicketFormValues = z.infer<typeof createTicketSchema>;

interface CreateTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  dbHealth: DbHealthResponse | null;
  metaOptions?: TicketMetaOptions | null;
  onCreated?: () => void;
}

const CATEGORY_OPTIONS = [
  { value: 'Hardware Support', label: 'Hardware Support' },
  { value: 'Network & VPN', label: 'Network & VPN' },
  { value: 'Identity & Access', label: 'Identity & Access' },
  { value: 'Software Licensing', label: 'Software Licensing' },
  { value: 'Infrastructure', label: 'Infrastructure' },
  { value: 'Peripherals', label: 'Peripherals' },
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

export function CreateTicketModal({
  isOpen,
  onClose,
  dbHealth,
  metaOptions,
  onCreated,
}: CreateTicketModalProps) {
  const { showToast } = useToast();
  const { token, user, isAuthenticated, hasRole } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submissionNotice, setSubmissionNotice] = useState<string | null>(null);
  const [aiSuggesting, setAiSuggesting] = useState(false);

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const isStaff = !isLiveMode || hasRole('ADMIN', 'TECHNICIAN');

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateTicketFormValues>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: {
      subject: '',
      category: 'Hardware Support',
      priority: 'MEDIUM',
      requesterEmail: '',
      assigneeId: '',
      assetTag: '',
      description: '',
    },
  });

  useEffect(() => {
    if (isOpen) {
      setServerError(null);
      setSubmissionNotice(null);
      if (isLiveMode && user?.email) {
        reset({
          subject: '',
          category: 'Hardware Support',
          priority: 'MEDIUM',
          requesterEmail: user.email,
          assigneeId: '',
          assetTag: '',
          description: '',
        });
      }
    }
  }, [isOpen, isLiveMode, user?.email, reset]);

  const onSubmit = async (values: CreateTicketFormValues) => {
    setServerError(null);
    setSubmissionNotice(null);

    if (!isLiveMode) {
      setSubmissionNotice(
        `Validated "${values.subject}". Live persistence requires PostgreSQL (DATABASE_URL) and signing in.`
      );
      showToast({
        title: 'Demo Preview Mode — Not Saved',
        description: 'Connect PostgreSQL to save tickets permanently.',
        tone: 'info',
      });
      return;
    }

    const result = await createTicketApi(token, {
      subject: values.subject,
      description: values.description,
      category: values.category,
      priority: values.priority,
      requesterEmail: isStaff && values.requesterEmail ? values.requesterEmail : undefined,
      assigneeId: isStaff && values.assigneeId ? values.assigneeId : null,
      assetTag: values.assetTag?.trim() ? values.assetTag.trim() : null,
    });

    if (!result.ok) {
      setServerError(result.message);
      return;
    }

    showToast({
      title: `Ticket ${result.data.ticketNumber} Created`,
      description: `"${result.data.subject}" has been logged to the support queue.`,
      tone: 'success',
    });
    reset();
    onCreated?.();
    onClose();
  };

  const handleReset = () => {
    reset();
    setServerError(null);
    setSubmissionNotice(null);
  };

  const technicianOptions = [
    { value: '', label: 'Unassigned (leave in Open queue)' },
    ...(metaOptions?.technicians ?? []).map((t) => ({
      value: t.id,
      label: `${t.fullName} (${t.employeeCode})`,
    })),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New Support Ticket"
      description="Log an IT incident or hardware service request"
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!isLiveMode ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <Database
              className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            <span>
              PostgreSQL is not connected (<strong>DEMO DATA</strong> preview). Submitting
              validates inputs without creating fake records.
            </span>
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
          label="Subject"
          placeholder="e.g., VPN client fails DNS lookup on macOS endpoint"
          error={errors.subject?.message}
          {...register('subject')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Category"
            options={CATEGORY_OPTIONS}
            error={errors.category?.message}
            {...register('category')}
          />

          <Select
            label="Priority"
            options={PRIORITY_OPTIONS}
            error={errors.priority?.message}
            {...register('priority')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isStaff ? (
            <Input
              label="Requester Email"
              type="email"
              placeholder="employee@northbridge.io"
              error={errors.requesterEmail?.message}
              {...register('requesterEmail')}
            />
          ) : null}

          <Input
            label="Linked Asset Tag (Optional)"
            placeholder="e.g., AST-0412"
            className="font-mono"
            error={errors.assetTag?.message}
            {...register('assetTag')}
          />
        </div>

        {isStaff && metaOptions && metaOptions.technicians.length > 0 ? (
          <Select
            label="Assign Technician (Optional)"
            options={technicianOptions}
            error={errors.assigneeId?.message}
            {...register('assigneeId')}
          />
        ) : null}

        <Textarea
          label="Technical Description"
          rows={4}
          placeholder="Steps to reproduce, affected device model, and error codes..."
          error={errors.description?.message}
          {...register('description')}
        />

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/50">
          <span className="text-slate-600 dark:text-slate-300">
            Let AI recommend category &amp; priority from your subject and description.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={aiSuggesting}
            onClick={async () => {
              const subject = getValues('subject')?.trim() ?? '';
              const description = getValues('description')?.trim() ?? '';
              if (subject.length < 3 || description.length < 10) {
                setServerError(
                  'Enter a short subject and description (10+ characters) before asking AI to classify.'
                );
                return;
              }
              setServerError(null);
              setAiSuggesting(true);
              const result = await analyzeTicketAiApi(token, { subject, description });
              setAiSuggesting(false);
              if (!result.ok) {
                setServerError(result.message);
                return;
              }
              const validCategory = CATEGORY_OPTIONS.find(
                (c) => c.value === result.data.suggestedCategory
              )?.value;
              if (validCategory) {
                setValue('category', validCategory as CreateTicketFormValues['category']);
              }
              setValue('priority', result.data.suggestedPriority);
              setSubmissionNotice(
                `AI suggested ${result.data.suggestedPriority} priority${validCategory ? ` and ${validCategory}` : ''}: ${result.data.priorityRationale}`
              );
            }}
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Suggest Priority
          </Button>
        </div>

        {submissionNotice ? (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
            {submissionNotice}
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <Button variant="ghost" size="sm" onClick={handleReset}>
            Reset Form
          </Button>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" isLoading={isSubmitting}>
              {isLiveMode ? 'Create Ticket' : 'Validate & Preview'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
