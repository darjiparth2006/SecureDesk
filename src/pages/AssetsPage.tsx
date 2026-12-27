import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Laptop,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AssetDetailModal } from '../components/assets/AssetDetailModal';
import { AssetFormModal } from '../components/assets/AssetFormModal';
import { AssignAssetModal } from '../components/assets/AssignAssetModal';
import { EmptyState } from '../components/common/EmptyState';
import { ConditionLabel, WarrantyIndicator } from '../components/common/StatusDisplay';
import { ConfirmDeactivateModal } from '../components/employees/ConfirmDeactivateModal';
import type { AppOutletContext } from '../components/layout/AppShell';
import { Badge, Button, Skeleton, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_ASSETS, DEMO_EMPLOYEES } from '../data/demoData';
import {
  fetchAssetMetaOptionsApi,
  fetchAssetsApi,
  retireAssetApi,
  type ApiAssetRecord,
  type ApiAssetStatus,
  type ApiAssetType,
  type AssetUserSummary,
} from '../services/assetsApi';
import type { AssetCondition, WarrantyStatus } from '../types/helpdesk';
import { formatDate } from '../utils/formatters';

type SortBy = 'assetTag' | 'deviceName' | 'purchaseDate' | 'warrantyExpiresAt';

const DEVICE_TYPE_LABELS: Record<string, string> = {
  LAPTOP: 'Laptop',
  DESKTOP: 'Desktop',
  MONITOR: 'Monitor',
  KEYBOARD: 'Keyboard',
  MOUSE: 'Mouse',
  PRINTER: 'Printer',
  NETWORK: 'Network',
  NETWORK_DEVICE: 'Network',
  MOBILE: 'Mobile',
  SERVER: 'Server',
  SOFTWARE_LICENSE: 'Software License',
  PERIPHERAL: 'Peripheral',
  OTHER: 'Other',
};

const STATUS_BADGE: Record<
  ApiAssetStatus,
  { label: string; tone: 'green' | 'blue' | 'amber' | 'neutral' }
> = {
  AVAILABLE: { label: 'Available', tone: 'green' },
  ASSIGNED: { label: 'Assigned', tone: 'blue' },
  UNDER_MAINTENANCE: { label: 'Maintenance', tone: 'amber' },
  RETIRED: { label: 'Retired', tone: 'neutral' },
};

function deriveDemoAssets(): {
  assets: ApiAssetRecord[];
  employees: AssetUserSummary[];
} {
  const employees: AssetUserSummary[] = DEMO_EMPLOYEES.map((e) => ({
    id: e.id,
    employeeCode: e.employeeCode,
    fullName: e.fullName,
    email: e.email,
    department: { id: e.department, name: e.department, code: e.department.slice(0, 3).toUpperCase() },
  }));

  const empByCode = new Map(employees.map((e) => [e.employeeCode, e]));

  const assets: ApiAssetRecord[] = DEMO_ASSETS.map((a) => {
    const assigned = a.assignedEmployeeCode ? (empByCode.get(a.assignedEmployeeCode) ?? null) : null;
    const status: ApiAssetStatus =
      a.condition === 'NEEDS_REPAIR'
        ? 'UNDER_MAINTENANCE'
        : assigned
          ? 'ASSIGNED'
          : 'AVAILABLE';
    return {
      id: a.id,
      assetTag: a.assetTag,
      serialNumber: a.serialNumber,
      deviceName: a.deviceName,
      deviceType: a.deviceType,
      status,
      manufacturer: a.manufacturer,
      model: a.model,
      purchaseDate: a.purchaseDate,
      warrantyExpiresAt: a.warrantyExpiresAt,
      warrantyStatus: a.warrantyStatus,
      condition: a.condition,
      notes: null,
      createdAt: a.purchaseDate,
      updatedAt: a.purchaseDate,
      assignedTo: assigned,
    };
  });

  return { assets, employees };
}

export function AssetsPage() {
  const { dbHealth } = useOutletContext<AppOutletContext>();
  const { token, isAuthenticated, hasRole } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const isLiveMode = Boolean(dbHealth?.connected && isAuthenticated && token);
  const canManage = isLiveMode ? hasRole('ADMIN', 'TECHNICIAN') : true;
  const canRetire = isLiveMode ? hasRole('ADMIN') : true;

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ApiAssetType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApiAssetStatus>('ALL');
  const [warrantyFilter, setWarrantyFilter] = useState<'ALL' | WarrantyStatus>('ALL');
  const [conditionFilter, setConditionFilter] = useState<'ALL' | AssetCondition>('ALL');
  const [sortBy, setSortBy] = useState<SortBy>('assetTag');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Modals
  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    asset: ApiAssetRecord | null;
  }>({ open: false, mode: 'create', asset: null });
  const [assignModal, setAssignModal] = useState<{
    open: boolean;
    mode: 'assign' | 'return';
    asset: ApiAssetRecord | null;
  }>({ open: false, mode: 'assign', asset: null });
  const [detailAsset, setDetailAsset] = useState<ApiAssetRecord | null>(null);
  const [retireTarget, setRetireTarget] = useState<ApiAssetRecord | null>(null);
  const [retireBusy, setRetireBusy] = useState(false);
  const [retireError, setRetireError] = useState<string | null>(null);

  const demoBundle = useMemo(() => deriveDemoAssets(), []);

  const metaQuery = useQuery({
    queryKey: ['assets', 'meta'],
    queryFn: async () => {
      const result = await fetchAssetMetaOptionsApi(token);
      if (!result.ok) throw new Error(result.message);
      return result.data.employees;
    },
    enabled: Boolean(isLiveMode && canManage),
  });

  const liveQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (typeFilter !== 'ALL') params.set('deviceType', typeFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (warrantyFilter !== 'ALL') params.set('warrantyStatus', warrantyFilter);
    if (conditionFilter !== 'ALL') params.set('condition', conditionFilter);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', String(page));
    params.set('limit', '20');
    return `?${params.toString()}`;
  }, [search, typeFilter, statusFilter, warrantyFilter, conditionFilter, sortBy, sortDir, page]);

  const assetsQuery = useQuery({
    queryKey: ['assets', 'list', liveQueryString],
    queryFn: async () => {
      const result = await fetchAssetsApi(token, liveQueryString);
      if (!result.ok) throw new Error(result.message);
      return { items: result.data, pagination: result.pagination };
    },
    enabled: isLiveMode,
  });

  const employeeOptions = isLiveMode ? (metaQuery.data ?? []) : demoBundle.employees;

  const displayedAssets = useMemo(() => {
    if (isLiveMode) return assetsQuery.data?.items ?? [];
    const q = search.trim().toLowerCase();
    const filtered = demoBundle.assets.filter((asset) => {
      if (typeFilter !== 'ALL' && asset.deviceType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && asset.status !== statusFilter) return false;
      if (warrantyFilter !== 'ALL' && asset.warrantyStatus !== warrantyFilter) return false;
      if (conditionFilter !== 'ALL' && asset.condition !== conditionFilter) return false;
      if (!q) return true;
      return (
        asset.assetTag.toLowerCase().includes(q) ||
        asset.deviceName.toLowerCase().includes(q) ||
        asset.serialNumber.toLowerCase().includes(q) ||
        (asset.assignedTo?.fullName ?? '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const av = (a[sortBy] ?? '').toString();
      const bv = (b[sortBy] ?? '').toString();
      const cmp = av.localeCompare(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    isLiveMode,
    assetsQuery.data,
    demoBundle.assets,
    search,
    typeFilter,
    statusFilter,
    warrantyFilter,
    conditionFilter,
    sortBy,
    sortDir,
  ]);

  const pagination = isLiveMode ? assetsQuery.data?.pagination : null;
  const hasFilters = Boolean(
    search ||
      typeFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      warrantyFilter !== 'ALL' ||
      conditionFilter !== 'ALL'
  );

  const toggleSort = (key: SortBy) => {
    setPage(1);
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('asc');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setWarrantyFilter('ALL');
    setConditionFilter('ALL');
    setPage(1);
  };

  const refreshAssets = () => {
    queryClient.invalidateQueries({ queryKey: ['assets'] });
  };

  const handleConfirmRetire = async () => {
    if (!retireTarget) return;
    setRetireError(null);
    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved',
        description: 'Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to retire assets.',
      });
      setRetireTarget(null);
      return;
    }

    setRetireBusy(true);
    const result = await retireAssetApi(token, retireTarget.id);
    setRetireBusy(false);
    if (!result.ok) {
      setRetireError(result.message);
      return;
    }
    showToast({
      tone: 'success',
      title: 'Asset Retired',
      description: `${retireTarget.assetTag} has been retired from active inventory.`,
    });
    setRetireTarget(null);
    setDetailAsset(null);
    refreshAssets();
  };

  const stats = useMemo(() => {
    const source = isLiveMode ? (assetsQuery.data?.items ?? []) : demoBundle.assets;
    return {
      total: isLiveMode ? (pagination?.total ?? source.length) : source.length,
      assigned: source.filter((a) => a.status === 'ASSIGNED').length,
      available: source.filter((a) => a.status === 'AVAILABLE').length,
      warrantyAttention: source.filter(
        (a) => a.warrantyStatus === 'EXPIRING_SOON' || a.warrantyStatus === 'EXPIRED'
      ).length,
    };
  }, [isLiveMode, assetsQuery.data, pagination, demoBundle.assets]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">IT Asset Inventory</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isLiveMode
              ? `Live PostgreSQL inventory · ${pagination?.total ?? displayedAssets.length} managed assets`
              : `Managed hardware endpoints, assignments, and warranties · ${displayedAssets.length} of ${demoBundle.assets.length} records (DEMO DATA)`}
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setFormModal({ open: true, mode: 'create', asset: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Register Asset
          </Button>
        ) : null}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Hardware</p>
          <p className="mt-1 font-display text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Assigned</p>
          <p className="mt-1 font-display text-xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {stats.assigned}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Available Stock</p>
          <p className="mt-1 font-display text-xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {stats.available}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Warranty Attention</p>
          <p className="mt-1 font-display text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">
            {stats.warrantyAttention}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3">
          <div className="relative max-w-lg flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by asset ID, device name, serial, or employee..."
              aria-label="Search assets"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'ALL' | ApiAssetType);
                setPage(1);
              }}
              aria-label="Filter by device type"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Device Types</option>
              <option value="LAPTOP">Laptop</option>
              <option value="DESKTOP">Desktop</option>
              <option value="MONITOR">Monitor</option>
              <option value="NETWORK">Network</option>
              <option value="MOBILE">Mobile</option>
              <option value="SERVER">Server</option>
              <option value="PRINTER">Printer</option>
              <option value="PERIPHERAL">Peripheral</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | ApiAssetStatus);
                setPage(1);
              }}
              aria-label="Filter by lifecycle status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Lifecycle Statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="UNDER_MAINTENANCE">Under Maintenance</option>
              <option value="RETIRED">Retired</option>
            </select>

            <select
              value={warrantyFilter}
              onChange={(e) => {
                setWarrantyFilter(e.target.value as 'ALL' | WarrantyStatus);
                setPage(1);
              }}
              aria-label="Filter by warranty status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Warranties</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRING_SOON">Expiring Soon</option>
              <option value="EXPIRED">Expired</option>
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => {
                setConditionFilter(e.target.value as 'ALL' | AssetCondition);
                setPage(1);
              }}
              aria-label="Filter by asset condition"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-blue-500"
            >
              <option value="ALL">All Conditions</option>
              <option value="EXCELLENT">Excellent</option>
              <option value="GOOD">Good</option>
              <option value="FAIR">Fair</option>
              <option value="NEEDS_REPAIR">Needs Repair</option>
              <option value="RETIRED">Retired</option>
            </select>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {isLiveMode && assetsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : isLiveMode && assetsQuery.isError ? (
          <div className="p-6 text-center text-xs text-red-700 dark:text-red-400">
            {(assetsQuery.error as Error).message}
          </div>
        ) : displayedAssets.length === 0 ? (
          <EmptyState
            icon={Laptop}
            title="No hardware assets match"
            description="Adjust your search term or device filters to view inventory records."
            actionLabel={hasFilters ? 'Clear Filters' : canManage ? 'Register Asset' : undefined}
            onAction={
              hasFilters
                ? clearFilters
                : canManage
                  ? () => setFormModal({ open: true, mode: 'create', asset: null })
                  : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('assetTag')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Asset ID
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('deviceName')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Device Name
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Assigned Employee</th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('purchaseDate')}
                      className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Purchased
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">Warranty</th>
                  <th className="py-3 px-3 whitespace-nowrap">Condition</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {displayedAssets.map((asset) => {
                  const statusInfo = STATUS_BADGE[asset.status] ?? STATUS_BADGE.AVAILABLE;
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => setDetailAsset(asset)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono font-medium text-blue-700 whitespace-nowrap tabular-nums dark:text-blue-400">
                        {asset.assetTag}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{asset.deviceName}</p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {DEVICE_TYPE_LABELS[asset.deviceType] ?? asset.deviceType} · SN:{' '}
                          {asset.serialNumber}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 whitespace-nowrap dark:text-slate-300">
                        {asset.assignedTo ? (
                          <div>
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {asset.assignedTo.fullName}
                            </span>
                            {asset.assignedTo.department ? (
                              <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                · {asset.assignedTo.department.name}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap tabular-nums dark:text-slate-400">
                        {formatDate(asset.purchaseDate)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <WarrantyIndicator status={asset.warrantyStatus} />
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <ConditionLabel condition={asset.condition} />
                      </td>
                      <td
                        className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailAsset(asset)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            aria-label={`View details for ${asset.assetTag}`}
                            title="View Details"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canManage && asset.status !== 'RETIRED' ? (
                            <>
                              {asset.assignedTo ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAssignModal({ open: true, mode: 'return', asset })
                                  }
                                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-amber-50 hover:text-amber-700 dark:text-slate-400 dark:hover:bg-amber-950/50 dark:hover:text-amber-400"
                                  aria-label={`Return ${asset.assetTag}`}
                                  title="Return Asset"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAssignModal({ open: true, mode: 'assign', asset })
                                  }
                                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-blue-950/50 dark:hover:text-blue-400"
                                  aria-label={`Assign ${asset.assetTag}`}
                                  title="Assign Asset"
                                >
                                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setFormModal({ open: true, mode: 'edit', asset })
                                }
                                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                aria-label={`Edit ${asset.assetTag}`}
                                title="Edit Asset"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
            <span className="tabular-nums">
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Modals */}
      <AssetFormModal
        isOpen={formModal.open}
        onClose={() => setFormModal({ open: false, mode: 'create', asset: null })}
        mode={formModal.mode}
        asset={formModal.asset}
        employees={employeeOptions}
        isLiveMode={isLiveMode}
        token={token}
        onSuccess={refreshAssets}
      />

      <AssignAssetModal
        isOpen={assignModal.open}
        onClose={() => setAssignModal({ open: false, mode: 'assign', asset: null })}
        mode={assignModal.mode}
        asset={assignModal.asset}
        employees={employeeOptions}
        isLiveMode={isLiveMode}
        token={token}
        onSuccess={refreshAssets}
      />

      <AssetDetailModal
        isOpen={Boolean(detailAsset)}
        onClose={() => setDetailAsset(null)}
        asset={detailAsset}
        isLiveMode={isLiveMode}
        token={token}
        canManage={canManage}
        canRetire={canRetire}
        onEdit={(a) => {
          setDetailAsset(null);
          setFormModal({ open: true, mode: 'edit', asset: a });
        }}
        onAssign={(a) => {
          setDetailAsset(null);
          setAssignModal({ open: true, mode: 'assign', asset: a });
        }}
        onReturn={(a) => {
          setDetailAsset(null);
          setAssignModal({ open: true, mode: 'return', asset: a });
        }}
        onRetire={(a) => {
          setRetireError(null);
          setRetireTarget(a);
        }}
      />

      <ConfirmDeactivateModal
        isOpen={Boolean(retireTarget)}
        onClose={() => setRetireTarget(null)}
        title="Retire Hardware Asset"
        description={`Are you sure you want to retire ${retireTarget?.assetTag ?? ''} (${retireTarget?.deviceName ?? ''})? Any active assignment will be closed and the asset will be removed from deployable stock.`}
        confirmLabel="Retire Asset"
        isLoading={retireBusy}
        error={retireError}
        onConfirm={handleConfirmRetire}
      />
    </div>
  );
}
