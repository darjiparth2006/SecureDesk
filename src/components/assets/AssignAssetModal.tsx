import { useEffect, useState } from 'react';
import {
  assignAssetApi,
  returnAssetApi,
  type ApiAssetRecord,
  type AssetUserSummary,
} from '../../services/assetsApi';
import type { AssetCondition } from '../../types/helpdesk';
import { Button, Modal, Select, Textarea, useToast } from '../ui';

export interface AssignAssetModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'assign' | 'return';
  asset: ApiAssetRecord | null;
  employees: AssetUserSummary[];
  isLiveMode: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function AssignAssetModal({
  isOpen,
  onClose,
  mode,
  asset,
  employees,
  isLiveMode,
  token,
  onSuccess,
}: AssignAssetModalProps) {
  const { showToast } = useToast();
  const [selectedUserId, setSelectedUserId] = useState('');
  const [nextStatus, setNextStatus] = useState<'AVAILABLE' | 'UNDER_MAINTENANCE'>('AVAILABLE');
  const [condition, setCondition] = useState<AssetCondition>('GOOD');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNotes('');
    setSelectedUserId(asset?.assignedTo?.id ?? (employees[0]?.id ?? ''));
    setNextStatus('AVAILABLE');
    setCondition(asset?.condition ?? 'GOOD');
  }, [isOpen, asset, employees]);

  if (!asset) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved',
        description: `Connect PostgreSQL (DATABASE_URL) to persist asset ${mode === 'assign' ? 'assignments' : 'returns'}.`,
      });
      onClose();
      return;
    }

    if (mode === 'assign') {
      if (!selectedUserId) {
        setError('Please select an employee.');
        return;
      }
      setBusy(true);
      const result = await assignAssetApi(token, asset.id, {
        userId: selectedUserId,
        notes: notes.trim() || undefined,
      });
      setBusy(false);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Asset Assigned',
        description: `${asset.assetTag} assigned to ${result.data.assignedTo?.fullName ?? 'employee'}.`,
      });
    } else {
      setBusy(true);
      const result = await returnAssetApi(token, asset.id, {
        nextStatus,
        condition,
        notes: notes.trim() || undefined,
      });
      setBusy(false);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Asset Returned',
        description: `${asset.assetTag} moved to ${nextStatus.replaceAll('_', ' ')}.`,
      });
    }

    onSuccess();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'assign' ? 'Assign Hardware Asset' : 'Return Hardware Asset'}
      description={`${asset.assetTag} · ${asset.deviceName}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        ) : null}

        {mode === 'assign' ? (
          <Select
            label="Select Employee"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            options={employees.map((emp) => ({
              value: emp.id,
              label: `${emp.fullName} (${emp.employeeCode})${emp.department ? ` · ${emp.department.name}` : ''}`,
            }))}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Return Destination"
              value={nextStatus}
              onChange={(e) =>
                setNextStatus(e.target.value as 'AVAILABLE' | 'UNDER_MAINTENANCE')
              }
              options={[
                { value: 'AVAILABLE', label: 'Available Stock' },
                { value: 'UNDER_MAINTENANCE', label: 'Under Maintenance' },
              ]}
            />
            <Select
              label="Condition on Return"
              value={condition}
              onChange={(e) => setCondition(e.target.value as AssetCondition)}
              options={[
                { value: 'EXCELLENT', label: 'Excellent' },
                { value: 'GOOD', label: 'Good' },
                { value: 'FAIR', label: 'Fair' },
                { value: 'NEEDS_REPAIR', label: 'Needs Repair' },
              ]}
            />
          </div>
        )}

        <Textarea
          label="Handover Notes (Optional)"
          rows={3}
          placeholder={
            mode === 'assign'
              ? 'Include accessories handed over (charger, dock, adapters)...'
              : 'Describe physical inspection or repair needs...'
          }
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" isLoading={busy}>
            {mode === 'assign' ? 'Confirm Assignment' : 'Confirm Return'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
