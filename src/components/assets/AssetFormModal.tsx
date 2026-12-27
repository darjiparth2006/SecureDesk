import { zodResolver } from '@hookform/resolvers/zod';
import { Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  createAssetApi,
  updateAssetApi,
  type ApiAssetRecord,
  type AssetUserSummary,
} from '../../services/assetsApi';
import { Button, Input, Modal, Select, Textarea, useToast } from '../ui';

const assetFormSchema = z.object({
  assetTag: z.string().trim().min(2, 'Enter an asset tag (e.g., AST-0701)').max(32),
  serialNumber: z.string().trim().min(2, 'Enter a serial number').max(64),
  deviceName: z.string().trim().min(2, 'Enter a device name').max(120),
  deviceType: z.enum([
    'LAPTOP',
    'DESKTOP',
    'MONITOR',
    'NETWORK',
    'MOBILE',
    'SERVER',
    'PRINTER',
    'PERIPHERAL',
    'SOFTWARE_LICENSE',
    'OTHER',
  ]),
  manufacturer: z.string().trim().max(80).optional(),
  model: z.string().trim().max(80).optional(),
  purchaseDate: z.string().trim().min(8, 'Select purchase date'),
  warrantyExpiresAt: z.string().trim().optional(),
  condition: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'RETIRED']),
  status: z.enum(['AVAILABLE', 'ASSIGNED', 'UNDER_MAINTENANCE', 'RETIRED']),
  assignedToId: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
});

type AssetFormValues = z.infer<typeof assetFormSchema>;

export interface AssetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  asset?: ApiAssetRecord | null;
  employees: AssetUserSummary[];
  isLiveMode: boolean;
  token: string | null;
  onSuccess: () => void;
}

export function AssetFormModal({
  isOpen,
  onClose,
  mode,
  asset,
  employees,
  isLiveMode,
  token,
  onSuccess,
}: AssetFormModalProps) {
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: {
      assetTag: '',
      serialNumber: '',
      deviceName: '',
      deviceType: 'LAPTOP',
      manufacturer: '',
      model: '',
      purchaseDate: new Date().toISOString().slice(0, 10),
      warrantyExpiresAt: '',
      condition: 'EXCELLENT',
      status: 'AVAILABLE',
      assignedToId: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setServerError(null);
    if (mode === 'edit' && asset) {
      reset({
        assetTag: asset.assetTag,
        serialNumber: asset.serialNumber,
        deviceName: asset.deviceName,
        deviceType:
          asset.deviceType === 'KEYBOARD' ||
          asset.deviceType === 'MOUSE' ||
          asset.deviceType === 'NETWORK_DEVICE'
            ? 'PERIPHERAL'
            : asset.deviceType,
        manufacturer: asset.manufacturer ?? '',
        model: asset.model ?? '',
        purchaseDate: asset.purchaseDate.slice(0, 10),
        warrantyExpiresAt: asset.warrantyExpiresAt ? asset.warrantyExpiresAt.slice(0, 10) : '',
        condition: asset.condition,
        status: asset.status,
        assignedToId: asset.assignedTo?.id ?? '',
        notes: asset.notes ?? '',
      });
    } else {
      reset({
        assetTag: '',
        serialNumber: '',
        deviceName: '',
        deviceType: 'LAPTOP',
        manufacturer: '',
        model: '',
        purchaseDate: new Date().toISOString().slice(0, 10),
        warrantyExpiresAt: '',
        condition: 'EXCELLENT',
        status: 'AVAILABLE',
        assignedToId: '',
        notes: '',
      });
    }
  }, [isOpen, mode, asset, reset]);

  const onSubmit = async (values: AssetFormValues) => {
    setServerError(null);

    if (!isLiveMode) {
      showToast({
        tone: 'info',
        title: 'Demo Preview Mode — Not Saved',
        description:
          'Validation succeeded. Connect PostgreSQL (DATABASE_URL) and sign in as Staff to persist IT assets.',
      });
      onClose();
      return;
    }

    if (mode === 'create') {
      const result = await createAssetApi(token, {
        assetTag: values.assetTag,
        serialNumber: values.serialNumber,
        deviceName: values.deviceName,
        deviceType: values.deviceType,
        manufacturer: values.manufacturer?.trim() || null,
        model: values.model?.trim() || null,
        purchaseDate: values.purchaseDate,
        warrantyExpiresAt: values.warrantyExpiresAt?.trim() || null,
        condition: values.condition,
        status: values.status,
        assignedToId: values.assignedToId || null,
        notes: values.notes?.trim() || null,
      });
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Asset Registered',
        description: `${result.data.deviceName} (${result.data.assetTag}) added to inventory.`,
      });
    } else if (asset) {
      const result = await updateAssetApi(token, asset.id, {
        deviceName: values.deviceName,
        deviceType: values.deviceType,
        manufacturer: values.manufacturer?.trim() || null,
        model: values.model?.trim() || null,
        purchaseDate: values.purchaseDate,
        warrantyExpiresAt: values.warrantyExpiresAt?.trim() || null,
        condition: values.condition,
        status: values.status,
        notes: values.notes?.trim() || null,
      });
      if (!result.ok) {
        setServerError(result.message);
        return;
      }
      showToast({
        tone: 'success',
        title: 'Asset Updated',
        description: `Saved changes for ${result.data.assetTag}.`,
      });
    }

    onSuccess();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'Register Hardware Asset' : 'Edit Asset Details'}
      description={
        mode === 'create'
          ? 'Add a company device, warranty date, and optional initial assignment.'
          : `Update specifications and lifecycle status for ${asset?.assetTag ?? 'asset'}.`
      }
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {!isLiveMode ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <p>
              Running in <strong>DEMO DATA</strong> preview mode. Changes validate cleanly but do
              not write to PostgreSQL until connected.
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
            label="Asset Tag"
            placeholder="AST-0710"
            className="font-mono"
            disabled={mode === 'edit'}
            error={errors.assetTag?.message}
            {...register('assetTag')}
          />
          <Input
            label="Serial Number"
            placeholder="C02ZX4K1MD6R"
            className="font-mono"
            disabled={mode === 'edit'}
            error={errors.serialNumber?.message}
            {...register('serialNumber')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Device Name"
            placeholder='MacBook Pro 14" M4'
            error={errors.deviceName?.message}
            {...register('deviceName')}
          />
          <Select
            label="Device Type"
            options={[
              { value: 'LAPTOP', label: 'Laptop' },
              { value: 'DESKTOP', label: 'Desktop' },
              { value: 'MONITOR', label: 'Monitor' },
              { value: 'NETWORK', label: 'Network' },
              { value: 'MOBILE', label: 'Mobile' },
              { value: 'SERVER', label: 'Server' },
              { value: 'PRINTER', label: 'Printer' },
              { value: 'PERIPHERAL', label: 'Peripheral' },
              { value: 'SOFTWARE_LICENSE', label: 'Software License' },
              { value: 'OTHER', label: 'Other' },
            ]}
            error={errors.deviceType?.message}
            {...register('deviceType')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Manufacturer"
            placeholder="Apple / Dell / Lenovo"
            error={errors.manufacturer?.message}
            {...register('manufacturer')}
          />
          <Input
            label="Model"
            placeholder="MacBookPro16,1"
            error={errors.model?.message}
            {...register('model')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Purchase Date"
            type="date"
            error={errors.purchaseDate?.message}
            {...register('purchaseDate')}
          />
          <Input
            label="Warranty Expiry Date"
            type="date"
            error={errors.warrantyExpiresAt?.message}
            {...register('warrantyExpiresAt')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Condition"
            options={[
              { value: 'EXCELLENT', label: 'Excellent' },
              { value: 'GOOD', label: 'Good' },
              { value: 'FAIR', label: 'Fair' },
              { value: 'NEEDS_REPAIR', label: 'Needs Repair' },
              { value: 'RETIRED', label: 'Retired' },
            ]}
            error={errors.condition?.message}
            {...register('condition')}
          />
          <Select
            label="Lifecycle Status"
            options={[
              { value: 'AVAILABLE', label: 'Available' },
              { value: 'ASSIGNED', label: 'Assigned' },
              { value: 'UNDER_MAINTENANCE', label: 'Under Maintenance' },
              { value: 'RETIRED', label: 'Retired' },
            ]}
            error={errors.status?.message}
            {...register('status')}
          />
        </div>

        {mode === 'create' ? (
          <Select
            label="Assign to Employee (Optional)"
            options={[
              { value: '', label: 'Leave unassigned (Available stock)' },
              ...employees.map((e) => ({
                value: e.id,
                label: `${e.fullName} (${e.employeeCode})`,
              })),
            ]}
            error={errors.assignedToId?.message}
            {...register('assignedToId')}
          />
        ) : null}

        <Textarea
          label="Notes (Optional)"
          rows={2}
          placeholder="Rack location, purchase order reference, or maintenance notes..."
          error={errors.notes?.message}
          {...register('notes')}
        />

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {mode === 'create' ? 'Register Asset' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
