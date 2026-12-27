import { ShieldAlert } from 'lucide-react';
import { type ReactNode } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
import type { AppOutletContext } from '../layout/AppShell';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Card } from '../ui';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, hasRole, user } = useAuth();
  const context = useOutletContext<AppOutletContext | undefined>();
  const isDbConnected = Boolean(context?.dbHealth?.connected);

  // While PostgreSQL is not configured, keep Preview Mode accessible for UI evaluation.
  // Once PostgreSQL is connected, enforce real authentication and RBAC on every protected route.
  if (!isDbConnected) {
    return <>{children}</>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasRole(...allowedRoles)) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto my-10">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
          Access Restricted
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Your current role ({user?.roleName}) does not have permission to view this section.
        </p>
        <div className="mt-5">
          <Link to="/">
            <Button variant="primary" size="md">
              Return to Overview
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
