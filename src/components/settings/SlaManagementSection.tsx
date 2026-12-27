import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BellRing, CheckCircle2, Clock, Pencil, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../../contexts/AuthContext';
import { DEMO_SLA_CONFIGS, DEMO_TICKETS } from '../../data/demoData';
import { scanSlaAlertsApi } from '../../services/notificationsApi';
import {
  fetchSlaConfigurationsApi,
  fetchSlaSummaryApi,
  updateSlaConfigurationApi,
  type SlaConfigItem,
} from '../../services/slaApi';
import type { TicketPriority } from '../../types/helpdesk';
import { computeClientSlaStatus, formatMinutesDuration } from '../../utils/sla';
import { PriorityIndicator, SlaStatusIndicator } from '../common/StatusDisplay';
import { Button, Input, Modal, Skeleton, useToast } from '../ui';

const slaFormSchema = z
  .object({
    firstResponseMinutes: z
      .number({ message: 'Enter minutes' })
      .int()
      .min(1, 'Minimum 1 minute')
      .max(43200),
    resolutionMinutes: z
      .number({ message: 'Enter minutes' })
      .int()
      .min(5, 'Minimum 5 minutes')
      .max(86400),
    escalationMinutes: z
      .number({ message: 'Enter minutes' })
      .int()
      .min(1, 'Minimum 1 minute')
      .max(86400),
    isActive: z.boolean(),
  })
  .refine((v) => v.firstResponseMinutes <= v.resolutionMinutes, {
    message: 'First response cannot exceed resolution target.',
    path: ['firstResponseMinutes'],
  })
  .refine((v) => v.escalationMinutes <= v.resolutionMinutes, {
    message: 'Escalation threshold cannot exceed resolution target.',
    path: ['escalationMinutes'],
  });

type SlaFormValues = z.infer<typeof slaFormSchema>;

export function SlaManagementSection({ isDbConnected }: { isDbConnected: boolean }) {
  const { token, isAuthenticated, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(isDbConnected && isAuthenticated && token);
  const canEdit = !isLiveMode || hasRole('ADMIN');
  const isStaff = !isLiveMode || hasRole('ADMIN', 'TECHNICIAN');

  const [editingPolicy, setEditingPolicy] = useState<SlaConfigItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);

  const configsQuery = useQuery({
    queryKey: ['sla', 'configurations'],
    queryFn: async () => {
      const result = await fetchSlaConfigurationsApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: isLiveMode,
  });

  const summaryQuery = useQuery({
    queryKey: ['sla', 'summary'],
    queryFn: async () => {
      const result = await fetchSlaSummaryApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data;
    },
    enabled: Boolean(isLiveMode && isStaff),
  });

  const form = useForm<SlaFormValues>({
    resolver: zodResolver(slaFormSchema),
    defaultValues: {
      firstResponseMinutes: 60,
      resolutionMinutes: 240,
      escalationMinutes: 180,
      isActive: true,
    },
  });

  const policies: SlaConfigItem[] = isLiveMode
    ? configsQuery.data ?? []
    : DEMO_SLA_CONFIGS;

  const demoMetrics = (() => {
    let onTrack = 0;
    let atRisk = 0;
    let breached = 0;
    let met = 0;
    let paused = 0;
    for (const t of DEMO_TICKETS) {
      const sla = computeClientSlaStatus({
        status: t.status,
        priority: t.priority,
        createdAt: t.createdAt,
      });
      if (sla.state === 'ON_TRACK') onTrack += 1;
      else if (sla.state === 'AT_RISK') atRisk += 1;
      else if (sla.state === 'BREACHED') breached += 1;
      else if (sla.state === 'MET') met += 1;
      else if (sla.state === 'PAUSED') paused += 1;
    }
    const measured = onTrack + atRisk + breached + met + paused;
    const complianceRate =
      measured > 0 ? Math.round(((onTrack + met + paused) / measured) * 100) : 100;
    return { onTrack, atRisk, breached, met, paused, complianceRate };
  })();

  const stats = isLiveMode && summaryQuery.data ? summaryQuery.data.summary : demoMetrics;

  const openEditor = (policy: SlaConfigItem) => {
    setEditingPolicy(policy);
    form.reset({
      firstResponseMinutes: policy.firstResponseMinutes,
      resolutionMinutes: policy.resolutionMinutes,
      escalationMinutes: policy.escalationMinutes,
      isActive: policy.isActive,
    });
  };

  const handleSave = async (values: SlaFormValues) => {
    if (!editingPolicy) return;
    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Preview Mode',
        description: 'Connect PostgreSQL DATABASE_URL to persist custom SLA targets.',
      });
      setEditingPolicy(null);
      return;
    }

    setSaving(true);
    const result = await updateSlaConfigurationApi(
      token,
      editingPolicy.priority as TicketPriority,
      values
    );
    setSaving(false);

    if (!result.ok) {
      showToast({ tone: 'error', title: 'Update Failed', description: result.message });
      return;
    }

    showToast({
      tone: 'success',
      title: 'SLA Policy Updated',
      description: `${result.data.priority} targets saved to PostgreSQL.`,
    });
    setEditingPolicy(null);
    void queryClient.invalidateQueries({ queryKey: ['sla'] });
  };

  const handleScanAlerts = async () => {
    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'SLA Alert Scan (Preview)',
        description:
          'Connect PostgreSQL to generate persisted SLA warning notifications for technicians and admins.',
      });
      return;
    }
    setScanning(true);
    const result = await scanSlaAlertsApi(token);
    setScanning(false);
    if (!result.ok) {
      showToast({ tone: 'error', title: 'SLA Scan Failed', description: result.message });
      return;
    }
    showToast({
      tone: 'success',
      title: 'SLA Check Complete',
      description: `Evaluated ${result.data.evaluatedTickets} open tickets · ${result.data.notificationsCreated} new warning(s) sent.`,
    });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['sla', 'summary'] });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-400">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              SLA Policies &amp; Compliance
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isLiveMode
                ? 'Live PostgreSQL SLAConfiguration targets and real-time compliance'
                : 'Default SLA policy targets (DEMO DATA · Connect PostgreSQL to edit live)'}
            </p>
          </div>
        </div>

        {isStaff ? (
          <Button
            variant="secondary"
            size="sm"
            isLoading={scanning}
            onClick={() => void handleScanAlerts()}
          >
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            Run SLA Alert Scan
          </Button>
        ) : null}
      </div>

      {/* Compliance Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Compliance Rate</p>
          <p className="mt-1 font-display text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {stats.complianceRate}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            On Track / Met
          </p>
          <p className="mt-1 font-display text-lg font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {stats.onTrack + stats.met}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Clock className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            At Risk
          </p>
          <p className="mt-1 font-display text-lg font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {stats.atRisk}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <AlertTriangle className="h-3 w-3 text-red-600 dark:text-red-400" aria-hidden="true" />
            Breached
          </p>
          <p className="mt-1 font-display text-lg font-semibold text-red-700 tabular-nums dark:text-red-400">
            {stats.breached}
          </p>
        </div>
      </div>

      {/* Policies Table */}
      {isLiveMode && configsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isLiveMode && configsQuery.isError ? (
        <p className="text-xs text-red-700 dark:text-red-400">{(configsQuery.error as Error).message}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="py-2.5 pl-4 pr-3">Priority</th>
                <th className="py-2.5 px-3">First Response</th>
                <th className="py-2.5 px-3">Escalation Alert</th>
                <th className="py-2.5 px-3">Resolution Target</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {policies.map((policy) => (
                <tr key={policy.priority} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 pl-4 pr-3 whitespace-nowrap">
                    <PriorityIndicator priority={policy.priority} />
                  </td>
                  <td className="py-3 px-3 text-slate-700 tabular-nums dark:text-slate-300">
                    {formatMinutesDuration(policy.firstResponseMinutes)}
                  </td>
                  <td className="py-3 px-3 text-slate-700 tabular-nums dark:text-slate-300">
                    {formatMinutesDuration(policy.escalationMinutes)}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    {formatMinutesDuration(policy.resolutionMinutes)}
                  </td>
                  <td className="py-3 px-3">
                    {policy.isActive ? (
                      <SlaStatusIndicator state="MET" label="Active" />
                    ) : (
                      <SlaStatusIndicator state="PAUSED" label="Disabled" />
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right">
                    {canEdit ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditor(policy)}
                        aria-label={`Edit ${policy.priority} SLA policy`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </Button>
                    ) : (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">Admin only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Policy Modal */}
      <Modal
        isOpen={Boolean(editingPolicy)}
        onClose={() => setEditingPolicy(null)}
        title={`Edit ${editingPolicy?.priority ?? ''} SLA Policy`}
        description="Targets are stored in minutes and automatically applied to new tickets and priority changes."
      >
        <form onSubmit={form.handleSubmit(handleSave)} className="space-y-4">
          <Input
            label="First Response Target (minutes)"
            type="number"
            min={1}
            max={43200}
            {...form.register('firstResponseMinutes', { valueAsNumber: true })}
            error={form.formState.errors.firstResponseMinutes?.message}
          />
          <Input
            label="Escalation Warning Threshold (minutes)"
            type="number"
            min={1}
            max={86400}
            {...form.register('escalationMinutes', { valueAsNumber: true })}
            error={form.formState.errors.escalationMinutes?.message}
          />
          <Input
            label="Resolution Target (minutes)"
            type="number"
            min={5}
            max={86400}
            {...form.register('resolutionMinutes', { valueAsNumber: true })}
            error={form.formState.errors.resolutionMinutes?.message}
          />
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-800"
              {...form.register('isActive')}
            />
            Enforce this SLA policy on active tickets
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingPolicy(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Save Policy
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
