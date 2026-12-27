export interface PaginationInput {
  page?: number;
  limit?: number;
}

export interface PaginationResult {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

export function normalizePagination(input: PaginationInput, maxLimit = 100): PaginationResult {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(maxLimit, Math.max(1, Math.floor(input.limit ?? 25)));
  return {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };
}

export function buildPaginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
