import { useStatusHistory } from '../../api/hooks';
import type { AccountStatus } from '../../api/types';
import { Badge, Card, EmptyState, ErrorAlert, Loading } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

const StatusBadge = ({ status }: { status: AccountStatus }) => (
  <Badge tone={status === 'ACTIVE' ? 'green' : 'slate'}>{status === 'ACTIVE' ? 'Aktif' : 'Pasif'}</Badge>
);

/** Who changed this account's status and when, from the append-only status history. */
export function StatusHistory({ accountId }: { accountId: string }) {
  const { data, isPending, error } = useStatusHistory(accountId);
  return (
    <Card title="Durum geçmişi">
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : data.items.length === 0 ? (
        <EmptyState>Durum hiç değişmedi.</EmptyState>
      ) : (
        <ul className="space-y-3 text-sm">
          {data.items.map((change) => (
            <li key={change.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <StatusBadge status={change.oldStatus} /> → <StatusBadge status={change.newStatus} />
              </span>
              <span className="text-xs text-stone-500">
                {formatDateTime(change.changedAt)} · <span className="font-medium text-brand-900">{change.changedBy.username}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
