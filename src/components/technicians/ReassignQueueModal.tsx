import { useEffect, useState } from 'react';
import {
  reassignTechnicianQueueApi,
  type ApiTechnicianRecord,
} from '../../services/techniciansApi';
import { Button, Modal, Select, Textarea, useToast } from '../ui';

export interface ReassignQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceTechnician: ApiTechnicianRecord | null;
  allTechnicians: ApiTechnicianRecord[];
  isLiveMode: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function ReassignQueueModal({
  isOpen,
  onClose,
  sourceTechnician,
  allTechnicians,
  isLiveMode,
  token,
  onSuccess,
}: ReassignQueueModalProps) {
  const { showToast } = useToast();
  const [targetId, setTargetId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = sourceTechnician
    ? allTechnicians.filter((t) => t.id !== sourceTechnician.id && t.isAvailable)
    : [];

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNote('');
    setTargetId(candidates[0]?.id ?? '');
  }, [isOpen, sourceTechnician]);

  if (!sourceTechnician) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!targetId) {
      setError('Select an available target technician.');
      return;
    }

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved',
        description:
          'Connect PostgreSQL (DATABASE_URL) and sign in as an Admin to reassign ticket queues.',
      });
      onClose();
      return;
    }

    setBusy(true);
    const result = await reassignTechnicianQueueApi(token, sourceTechnician.id, {
      targetTechnicianId: targetId,
      note: note.trim() || undefined,
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    showToast({
      tone: 'success',
      title: 'Queue Reassigned',
      description: `Transferred ${result.data.reassignedCount} active ticket(s) from ${sourceTechnician.fullName}.`,
    });
    onSuccess();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Reassign Active Ticket Queue"
      description={`Move active tickets from ${sourceTechnician.fullName} (${sourceTechnician.activeTickets} open)`}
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

        {candidates.length === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            No other available technicians are currently ready to receive this queue.
          </p>
        ) : (
          <Select
            label="Target Technician"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            options={candidates.map((c) => ({
              value: c.id,
              label: `${c.fullName} (${c.activeTickets}/${c.maxActiveTickets} active)`,
            }))}
          />
        )}

        <Textarea
          label="Handover Note (Optional)"
          rows={3}
          placeholder="Context for why these tickets are being transferred..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" isLoading={busy} disabled={candidates.length === 0}>
            Transfer Active Queue
          </Button>
        </div>
      </form>
    </Modal>
  );
}
