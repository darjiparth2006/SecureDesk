import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  addTechnicianSkillApi,
  removeTechnicianSkillApi,
  updateTechnicianApi,
  type ApiTechnicianRecord,
  type SkillProficiency,
} from '../../services/techniciansApi';
import { Button, Input, Modal, Select, useToast } from '../ui';

export interface TechnicianSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  technician: ApiTechnicianRecord | null;
  isLiveMode: boolean;
  isAdmin: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function TechnicianSettingsModal({
  isOpen,
  onClose,
  technician,
  isLiveMode,
  isAdmin,
  token,
  onSuccess,
}: TechnicianSettingsModalProps) {
  const { showToast } = useToast();
  const [isAvailable, setIsAvailable] = useState(true);
  const [maxCapacity, setMaxCapacity] = useState(10);
  const [skillName, setSkillName] = useState('');
  const [proficiency, setProficiency] = useState<SkillProficiency>('ADVANCED');
  const [yearsOfExp, setYearsOfExp] = useState(2);
  const [saving, setSaving] = useState(false);
  const [skillBusy, setSkillBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !technician) return;
    setError(null);
    setIsAvailable(technician.isAvailable);
    setMaxCapacity(technician.maxActiveTickets);
    setSkillName('');
    setProficiency('ADVANCED');
    setYearsOfExp(2);
  }, [isOpen, technician]);

  if (!technician) return null;

  const previewToast = (msg: string) =>
    showToast({
      tone: 'info',
      title: 'Demo Preview Mode — Not Saved',
      description: `Connect PostgreSQL (DATABASE_URL) to persist ${msg}.`,
    });

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isLiveMode) {
      previewToast('availability and capacity settings');
      onClose();
      return;
    }

    setSaving(true);
    const result = await updateTechnicianApi(token, technician.id, {
      isAvailable,
      ...(isAdmin ? { maxActiveTickets: maxCapacity } : {}),
    });
    setSaving(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    showToast({
      tone: 'success',
      title: 'Settings Updated',
      description: `Saved capacity and availability for ${technician.fullName}.`,
    });
    onSuccess();
    onClose();
  };

  const handleAddSkill = async () => {
    const trimmed = skillName.trim();
    if (trimmed.length < 2) {
      setError('Enter a skill name (at least 2 characters).');
      return;
    }
    setError(null);
    if (!isLiveMode) {
      previewToast('skill tags');
      setSkillName('');
      return;
    }
    setSkillBusy(true);
    const result = await addTechnicianSkillApi(token, technician.id, {
      skillName: trimmed,
      proficiency,
      yearsOfExp,
    });
    setSkillBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSkillName('');
    showToast({ tone: 'success', title: 'Skill Added', description: result.data.skillName });
    onSuccess();
  };

  const handleRemoveSkill = async (skillId: string) => {
    setError(null);
    if (!isLiveMode) {
      previewToast('skill removals');
      return;
    }
    setSkillBusy(true);
    const result = await removeTechnicianSkillApi(token, technician.id, skillId);
    setSkillBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    showToast({ tone: 'success', title: 'Skill Removed' });
    onSuccess();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Technician Settings & Skills"
      description={`${technician.fullName} · ${technician.employeeCode}`}
      maxWidth="lg"
    >
      <div className="space-y-6">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <p className="text-xs font-medium text-slate-900 dark:text-slate-100">Available for Assignments</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Toggle off when on leave or focusing on maintenance projects.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-800"
              />
              {isAvailable ? 'Available' : 'Away'}
            </label>
          </div>

          <Input
            label="Maximum Active Tickets"
            type="number"
            min={1}
            max={50}
            value={maxCapacity}
            disabled={!isAdmin && isLiveMode}
            helperText={
              !isAdmin && isLiveMode
                ? 'Only Administrators can adjust ticket capacity limits.'
                : 'Used to compute workload utilization percentage (1–50).'
            }
            onChange={(e) => setMaxCapacity(Math.max(1, Math.min(50, Number(e.target.value) || 10)))}
          />

          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={saving}>
              Save Settings
            </Button>
          </div>
        </form>

        <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Technical Skills</h4>
          {technician.skills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No skills recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {technician.skills.map((skill) => (
                <li key={skill.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">{skill.skillName}</span>
                    <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {skill.proficiency} · {skill.yearsOfExp} yr{skill.yearsOfExp === 1 ? '' : 's'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={skillBusy}
                    onClick={() => handleRemoveSkill(skill.id)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    aria-label={`Remove ${skill.skillName}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <Input
                label="Add Skill"
                placeholder="e.g., WireGuard VPN"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                label="Proficiency"
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value as SkillProficiency)}
                options={[
                  { value: 'BEGINNER', label: 'Beginner' },
                  { value: 'INTERMEDIATE', label: 'Intermediate' },
                  { value: 'ADVANCED', label: 'Advanced' },
                  { value: 'EXPERT', label: 'Expert' },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <Input
                label="Years"
                type="number"
                min={0}
                max={40}
                value={yearsOfExp}
                onChange={(e) => setYearsOfExp(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full"
                isLoading={skillBusy}
                onClick={handleAddSkill}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
