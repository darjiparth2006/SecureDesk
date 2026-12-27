import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Button, Input } from '../components/ui';
import { forgotPasswordRequest } from '../services/authApi';

const schema = z.object({
  email: z.string().trim().email('Enter a valid corporate email address.'),
});

export function ForgotPasswordPage() {
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; message: string } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setNotice(null);
    const result = await forgotPasswordRequest(values.email);
    if (!result.ok) {
      setNotice({ tone: 'error', message: result.message });
      return;
    }
    setNotice({ tone: 'info', message: result.data.message });
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your work email to request a one-time reset token"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Email Address"
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          error={errors.email?.message}
          {...register('email')}
        />

        {notice ? (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              notice.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                : 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200'
            }`}
          >
            {notice.message}
          </div>
        ) : null}

        <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={isSubmitting}>
          Request Reset Link
        </Button>

        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <Link
            to="/login"
            className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Back to Sign In
          </Link>
          <Link to="/reset-password" className="hover:text-slate-900 dark:hover:text-slate-100">
            Have a reset token?
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
