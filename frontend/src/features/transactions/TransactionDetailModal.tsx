import { useTransaction } from '../../api/hooks';
import { Modal } from '../../components/Modal';
import { Badge, Button, ErrorAlert, Loading } from '../../components/ui';
import { formatDateTime, formatMoney, shortId } from '../../lib/format';
import { failureLabel, STATUS_LABELS, TYPE_LABELS } from '../../lib/labels';

export function TransactionDetailModal({ transactionId, onClose }: { transactionId: string | null; onClose: () => void }) {
  const { data, isPending, error } = useTransaction(transactionId);
  if (!transactionId) return null;

  return (
    <Modal label="İşlem detayı" onClose={onClose}>
      {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : (
        <div className="space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-sm text-stone-500">{data.referenceNo}</p>
              <p className="mt-1 text-2xl font-semibold tabular">{formatMoney(data.amount, data.currency)}</p>
              <p className="text-sm text-stone-500">{TYPE_LABELS[data.type]} · {formatDateTime(data.createdAt)}</p>
              <p className="text-sm text-stone-500">
                İşlemi yapan:{' '}
                {data.performedBy ? <span className="font-medium text-brand-900">{data.performedBy.username}</span> : '— (demo veri)'}
              </p>
            </div>
            <Badge tone={data.status === 'SUCCESS' ? 'green' : data.status === 'FAILED' ? 'red' : 'amber'}>{STATUS_LABELS[data.status]}</Badge>
          </div>
          {data.failureReason && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" title={data.failureReason}>
              {failureLabel(data.failureReason)} <span className="font-mono text-xs text-rose-500">· {data.failureReason}</span>
            </p>
          )}
          <div>
            <p className="mb-2 text-xs font-medium text-stone-500">Muhasebe kayıtları (çift taraflı)</p>
            {data.ledgerEntries.length === 0 ? (
              <p className="text-sm text-stone-500">Başarısız işlemlerde bakiye değişmez, kayıt oluşmaz.</p>
            ) : (
              <table className="w-full text-sm tabular">
                <thead className="text-left text-xs text-stone-500">
                  <tr><th className="font-medium">Hesap</th><th className="font-medium">Yön</th><th className="text-right font-medium">Tutar</th><th className="text-right font-medium">Sonraki bakiye</th></tr>
                </thead>
                <tbody>
                  {data.ledgerEntries.map((entry) => (
                    <tr key={entry.accountId + entry.direction} className="border-t border-cream-100">
                      <td className="py-2 font-mono text-xs">{shortId(entry.accountId)}</td>
                      <td className="py-2"><Badge tone={entry.direction === 'CREDIT' ? 'green' : 'red'}>{entry.direction === 'CREDIT' ? 'Alacak' : 'Borç'}</Badge></td>
                      <td className="py-2 text-right">{formatMoney(entry.amount, data.currency)}</td>
                      <td className="py-2 text-right">{formatMoney(entry.balanceAfter, data.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-end">
        <Button variant="secondary" onClick={onClose}>Kapat</Button>
      </div>
    </Modal>
  );
}
