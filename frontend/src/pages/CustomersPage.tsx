import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useCreateCustomer, useCustomers } from '../api/hooks';
import { PageHeader } from '../components/Layout';
import { Button, Card, EmptyState, ErrorAlert, Field, Input, Loading, Pagination } from '../components/ui';
import { formatDate } from '../lib/format';
import { useDebouncedValue } from '../lib/useDebouncedValue';

export function CustomersPage() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const { data, isPending, isFetching, error } = useCustomers(page, useDebouncedValue(query.trim()));

  return (
    <>
      <PageHeader
        title="Müşteriler"
        subtitle={data ? `${data.totalItems} müşteri${query.trim() ? ' bulundu' : ''}` : undefined}
        actions={<Button onClick={() => setShowForm((v) => !v)}>{showForm ? 'Vazgeç' : 'Yeni müşteri'}</Button>}
      />
      {showForm && <CreateCustomerForm onCreated={() => setShowForm(false)} />}
      <Card
        title={
          <Input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Ad, e-posta veya TC kimlik no ile ara"
            aria-label="Müşteri ara"
            className="w-80 max-w-full font-normal"
          />
        }
        actions={isFetching && !isPending ? <span className="text-xs text-stone-400">Aranıyor…</span> : undefined}
      >
        {isPending ? <Loading /> : error ? <ErrorAlert error={error} /> : data.items.length === 0 ? (
          <EmptyState>{query.trim() ? 'Aramaya uyan müşteri yok.' : 'Henüz müşteri yok.'}</EmptyState>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-stone-500">
                  <tr>
                    <th className="pb-2 font-medium">Ad soyad</th>
                    <th className="pb-2 font-medium">E-posta</th>
                    <th className="pb-2 font-medium">TC kimlik no</th>
                    <th className="pb-2 font-medium">Kayıt</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((customer) => (
                    <tr key={customer.id} className="border-t border-cream-100 hover:bg-cream-50">
                      <td className="py-2.5">
                        <Link className="font-medium text-brand-700 hover:underline" to={`/customers/${customer.id}`}>
                          {customer.name}
                        </Link>
                      </td>
                      <td className="py-2.5 text-stone-600">{customer.email}</td>
                      <td className="py-2.5 font-mono text-xs text-stone-600">{customer.nationalId}</td>
                      <td className="py-2.5 text-stone-500">{formatDate(customer.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

function CreateCustomerForm({ onCreated }: { onCreated: () => void }) {
  const createCustomer = useCreateCustomer();
  const [form, setForm] = useState({ name: '', email: '', nationalId: '', phone: '' });
  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: e.target.value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    createCustomer.mutate({ ...form, phone: form.phone || undefined }, { onSuccess: onCreated });
  };

  return (
    <Card title="Yeni müşteri" className="mb-6">
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
        <Field label="Ad soyad"><Input value={form.name} onChange={update('name')} required maxLength={150} /></Field>
        <Field label="E-posta"><Input type="email" value={form.email} onChange={update('email')} required /></Field>
        <Field label="TC kimlik no" hint="11 hane">
          <Input value={form.nationalId} onChange={update('nationalId')} required pattern="\d{11}" inputMode="numeric" />
        </Field>
        <Field label="Telefon" hint="Uluslararası biçim, ör. +905551112233">
          <Input value={form.phone} onChange={update('phone')} placeholder="+90…" />
        </Field>
        <div className="space-y-3 md:col-span-2">
          {createCustomer.error && <ErrorAlert error={createCustomer.error} />}
          <Button type="submit" loading={createCustomer.isPending}>Müşteriyi kaydet</Button>
        </div>
      </form>
    </Card>
  );
}
