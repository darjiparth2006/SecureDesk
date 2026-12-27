import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { fetchApiHealth, fetchDbHealth } from '../services/api';

export function useDatabaseStatus() {
  const apiQuery = useQuery({
    queryKey: ['health', 'api'],
    queryFn: fetchApiHealth,
  });

  const dbQuery = useQuery({
    queryKey: ['health', 'db'],
    queryFn: fetchDbHealth,
  });

  const refresh = useCallback(async () => {
    await Promise.all([apiQuery.refetch(), dbQuery.refetch()]);
  }, [apiQuery, dbQuery]);

  return {
    apiHealth: apiQuery.data ?? null,
    dbHealth: dbQuery.data ?? null,
    loading: apiQuery.isLoading || dbQuery.isLoading || apiQuery.isFetching || dbQuery.isFetching,
    refresh,
  };
}
