import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { CreateTicketModal } from '../components/common/CreateTicketModal';
import { PriorityDistributionChart } from '../components/dashboard/PriorityDistributionChart';
import { RecentActivityCard } from '../components/dashboard/RecentActivityCard';
import { RecentTicketsTable } from '../components/dashboard/RecentTicketsTable';
import { SummaryKpiGrid } from '../components/dashboard/SummaryKpiGrid';
import { TechnicianWorkloadCard } from '../components/dashboard/TechnicianWorkloadCard';
import { TicketTrendsChart } from '../components/dashboard/TicketTrendsChart';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Button } from '../components/ui';

export function OverviewPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Page Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 text-balance">
            IT Service &amp; Infrastructure Overview
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Centralized helpdesk queues, SLA trends, and hardware fleet metrics · DEMO DATA
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)} variant="primary" size="md">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Support Ticket
        </Button>
      </div>

      {/* 4 Summary Cards */}
      <SummaryKpiGrid />

      {/* A & B: Ticket Analytics + Priority Distribution */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3 items-stretch">
        <div className="xl:col-span-2">
          <TicketTrendsChart />
        </div>
        <div>
          <PriorityDistributionChart />
        </div>
      </div>

      {/* C: Recent Tickets Table */}
      <RecentTicketsTable />

      {/* D & E: Technician Workload + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <TechnicianWorkloadCard />
        <RecentActivityCard />
      </div>

      <CreateTicketModal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        dbHealth={dbHealth}
      />
    </div>
  );
}
