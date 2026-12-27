import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button, Input, useToast } from '../components/ui';
import { resetPasswordRequest } from '../services/authApi';

const schema = z.object({
  token: z.string().trim().min(32, 'Enter the complete reset token.'),
  newPassword: z
    .string()
    .min(10, 'Password must be at least 10 characters.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { token: params.get('token') ?? '', newPassword: '' },
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setError(null);
    const result = await resetPasswordRequest(values.token, values.newPassword);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    showToast({
      title: 'Password updated',
      description: result.data.message,
      tone: 'success',
    });
    navigate('/login');
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Provide your one-time token and choose a strong password"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Reset Token"
          placeholder="Paste your 64-character reset token"
          className="font-mono text-xs"
          error={errors.token?.message}
          {...register('token')}
        />

        <Input
          label="New Password"
          type="password"
          autoComplete="new-password"
          placeholder="Min. 10 chars, 1 uppercase, 1 number"
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />

        {error ? (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={isSubmitting}>
          Update Password
        </Button>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          <Link
            to="/login"
            className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Back to Sign In
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
