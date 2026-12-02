import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { REPORT_TIMEZONE } from '../lib/periods';
import { apiRequest, toQuery } from './client';
import type {
  Account,
  AccountLookup,
  AccountTransaction,
  AccountReport,
  AccountStatusChange,
  AccountStatus,
  Customer,
  DateRange,
  HistoryFilters,
  Page,
  PeriodicReport,
  ReconciliationReport,
  StatusStatistics,
  SummaryReport,
  Transaction,
  TransactionDetail,
  TransactionListItem,
  TransactionSearch,
} from './types';

/** Local midnight of a yyyy-mm-dd date (plus `addDays`) as an ISO instant. */
const startOfDay = (date: string, addDays: number) => {
  const day = new Date(`${date}T00:00:00`);
  day.setDate(day.getDate() + addDays);
  return day.toISOString();
};

const rangeQuery = ({ from, to }: DateRange) => ({
  from: from ? startOfDay(from, 0) : undefined,
  // The API's `to` is exclusive; the picked end date should be included, so send the next midnight.
  to: to ? startOfDay(to, 1) : undefined,
});

/** Reports refresh on their own while visible, so the dashboard follows new money movements. */
const LIVE_REFRESH_MS = 15_000;

/** `q` matches part of the name or the beginning of the e-mail or national id. */
export const useCustomers = (page: number, q = '', size = 10) =>
  useQuery({
    queryKey: ['customers', page, q, size],
    queryFn: () => apiRequest<Page<Customer>>(`/customers${toQuery({ page, size, q })}`),
    placeholderData: keepPreviousData,
  });

export const useCustomer = (id: string) =>
  useQuery({
    queryKey: ['customer', id],
    queryFn: () => apiRequest<Customer>(`/customers/${id}`),
    enabled: id !== '',
  });

export const useCustomerAccounts = (customerId: string) =>
  useQuery({
    queryKey: ['customerAccounts', customerId],
    queryFn: () => apiRequest<Page<Account>>(`/customers/${customerId}/accounts?size=100`),
    enabled: customerId !== '',
  });

export const useAccountLookup = (accountNumber: string, enabled: boolean) =>
  useQuery({
    queryKey: ['accountLookup', accountNumber],
    queryFn: () => apiRequest<AccountLookup>(`/accounts${toQuery({ accountNumber })}`),
    enabled,
  });

export const useAccount = (id: string) =>
  useQuery({ queryKey: ['account', id], queryFn: () => apiRequest<Account>(`/accounts/${id}`), enabled: id !== '' });

export const useStatusHistory = (accountId: string) =>
  useQuery({
    queryKey: ['statusHistory', accountId],
    queryFn: () => apiRequest<Page<AccountStatusChange>>(`/accounts/${accountId}/status-history${toQuery({ size: 10 })}`),
  });

export const useHistory = (accountId: string, filters: HistoryFilters) =>
  useQuery({
    queryKey: ['history', accountId, filters],
    queryFn: () =>
      apiRequest<Page<AccountTransaction>>(
        `/accounts/${accountId}/transactions${toQuery({ ...filters, ...rangeQuery(filters) })}`,
      ),
    placeholderData: keepPreviousData,
  });

export const useTransactions = (search: TransactionSearch) =>
  useQuery({
    queryKey: ['transactions', search],
    queryFn: () => apiRequest<Page<TransactionListItem>>(`/transactions${toQuery({ ...search, ...rangeQuery(search) })}`),
    placeholderData: keepPreviousData,
  });

export const useTransaction = (id: string | null) =>
  useQuery({
    queryKey: ['transaction', id],
    queryFn: () => apiRequest<TransactionDetail>(`/transactions/${id}`),
    enabled: id !== null,
  });

export const useSummaryReport = (range: DateRange = {}) =>
  useQuery({
    queryKey: ['reports', 'summary', range],
    queryFn: () => apiRequest<SummaryReport>(`/reports/summary${toQuery(rangeQuery(range))}`),
    refetchInterval: LIVE_REFRESH_MS,
  });

export const usePeriodicReport = (period: PeriodicReport['period'], range: DateRange = {}) =>
  useQuery({
    queryKey: ['reports', 'periodic', period, range],
    queryFn: () =>
      apiRequest<PeriodicReport>(`/reports/periodic${toQuery({ period, timezone: REPORT_TIMEZONE, ...rangeQuery(range) })}`),
    refetchInterval: LIVE_REFRESH_MS,
    placeholderData: keepPreviousData,
  });

export const useStatusStatistics = (range: DateRange = {}) =>
  useQuery({
    queryKey: ['reports', 'status', range],
    queryFn: () => apiRequest<StatusStatistics>(`/reports/status-stats${toQuery(rangeQuery(range))}`),
    refetchInterval: LIVE_REFRESH_MS,
  });

export const useReconciliation = () =>
  useQuery({
    queryKey: ['reports', 'reconciliation'],
    queryFn: () => apiRequest<ReconciliationReport>('/reports/reconciliation'),
    refetchInterval: LIVE_REFRESH_MS,
  });

export const useAccountReport = (accountId: string, range: DateRange) =>
  useQuery({
    queryKey: ['reports', 'account', accountId, range],
    queryFn: () => apiRequest<AccountReport>(`/reports/accounts/${accountId}${toQuery(rangeQuery(range))}`),
    enabled: accountId !== '',
  });

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; email: string; nationalId: string; phone?: string }) =>
      apiRequest<Customer>('/customers', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customers'] }),
  });
}

export function useOpenAccount(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (currency: string) =>
      apiRequest<Account>(`/customers/${customerId}/accounts`, { method: 'POST', body: { currency } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customerAccounts', customerId] }),
  });
}

export function useChangeAccountStatus(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: AccountStatus) =>
      apiRequest<Account>(`/accounts/${accountId}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: (account) => {
      queryClient.setQueryData(['account', accountId], account);
      void queryClient.invalidateQueries({ queryKey: ['customerAccounts', account.customerId] });
      void queryClient.invalidateQueries({ queryKey: ['statusHistory', accountId] });
    },
  });
}

export type MoneyMovement =
  | { kind: 'deposits' | 'withdrawals'; accountId: string; amount: string }
  | { kind: 'transfers'; sourceAccountId: string; targetAccountId: string; amount: string };

/** Every money movement carries an Idempotency-Key, so a retried submit can never move money twice. */
export function useMoneyMovement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ movement, idempotencyKey }: { movement: MoneyMovement; idempotencyKey: string }) => {
      const { kind, ...body } = movement;
      return apiRequest<Transaction>(`/transactions/${kind}`, {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': idempotencyKey },
      });
    },
    // Failed attempts are recorded too, so history and reports change either way.
    onSettled: () =>
      Promise.all(
        ['account', 'history', 'transactions', 'customerAccounts', 'reports'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}
