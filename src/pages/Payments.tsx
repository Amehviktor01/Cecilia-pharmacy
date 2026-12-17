import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Payment, InvoiceWithItems } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, Spinner, EmptyState } from '@/components/ui';
import { Wallet, FileDown, FileText, Plus, X } from 'lucide-react';

export function Payments() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<InvoiceWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'transfer' | 'pos'>('cash');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [paymentsRes, invoicesRes] = await Promise.all([
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
      supabase.from('invoices').select('*, invoice_items(*)').order('created_at', { ascending: false }),
    ]);
    if (paymentsRes.error || invoicesRes.error) setError('Failed to load payments.');
    else {
      setPayments(paymentsRes.data ?? []);
      setInvoices((invoicesRes.data ?? []) as InvoiceWithItems[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unpaidInvoices = invoices.filter((inv) => Number(inv.subtotal) - Number(inv.amount_paid) > 0);
  const selected = invoices.find((inv) => inv.id === invoiceId);
  const selectedBalance = selected ? Number(selected.subtotal) - Number(selected.amount_paid) : 0;

  const record = async () => {
    const amt = parseFloat(amount);
    if (!invoiceId || !amt || amt <= 0 || !selected) return;
    setSaving(true);
    const { error: payErr } = await supabase.from('payments').insert({
      invoice_id: invoiceId,
      amount: amt,
      method,
      reference: reference.trim() || `Payment for ${selected.invoice_number}`,
    });
    if (payErr) {
      setSaving(false);
      setError('Failed to record payment.');
      return;
    }
    const newPaid = Number(selected.amount_paid) + amt;
    const newStatus = newPaid >= Number(selected.subtotal) ? 'paid' : 'partial';
    await supabase.from('invoices').update({ amount_paid: newPaid, status: newStatus }).eq('id', invoiceId);
    setSaving(false);
    setShowForm(false);
    setInvoiceId('');
    setAmount('');
    setReference('');
    load();
  };

  const successfulPayments = payments.filter((p) => (p.status ?? 'successful') === 'successful');
  const totalCollected = successfulPayments.reduce((s, p) => s + Number(p.amount), 0);

  const exportCsv = () => {
    downloadCSV(
      'payments.csv',
      ['Date', 'Invoice No', 'Amount (NGN)', 'Method', 'Reference'],
      payments.map((p) => {
        const inv = invoices.find((i) => i.id === p.invoice_id);
        return [
          new Date(p.created_at).toLocaleDateString('en-NG'),
          inv?.invoice_number ?? '—',
          Number(p.amount).toFixed(2),
          p.method.toUpperCase(),
          p.reference ?? '',
        ];
      })
    );
  };

  const exportPdf = () => {
    const rows = payments
      .slice(0, 100)
      .map((p) => {
        const inv = invoices.find((i) => i.id === p.invoice_id);
        return `<tr>
          <td>${new Date(p.created_at).toLocaleDateString('en-NG')}</td>
          <td>${inv?.invoice_number ?? '—'}</td>
          <td class="num">${formatNaira(p.amount)}</td>
          <td>${p.method.toUpperCase()}</td>
          <td>${p.reference ?? ''}</td>
        </tr>`;
      })
      .join('');
    printPDF(
      'Payments Received',
      pdfHeader('Payments Received', `Total collected: ${formatNaira(totalCollected)}`, new Date().toLocaleDateString('en-NG')) +
        `<table><thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th>Method</th><th>Reference</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="totals"><div class="grand"><span>Total Collected</span><span>${formatNaira(totalCollected)}</span></div></div>` +
        pdfFooter()
    );
  };

  const byMethod = {
    cash: successfulPayments.filter((p) => p.method === 'cash').reduce((s, p) => s + Number(p.amount), 0),
    transfer: successfulPayments.filter((p) => p.method === 'transfer').reduce((s, p) => s + Number(p.amount), 0),
    pos: successfulPayments.filter((p) => p.method === 'pos').reduce((s, p) => s + Number(p.amount), 0),
  };

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle={`${payments.length} payments · collected ${formatNaira(totalCollected)} (NGN)`}
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText className="h-4 w-4" /> PDF
            </button>
            <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-700">
              <Plus className="h-4 w-4" /> Record Payment
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Collected</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{formatNaira(totalCollected)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Cash</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatNaira(byMethod.cash)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Transfer</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatNaira(byMethod.transfer)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">POS</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatNaira(byMethod.pos)}</p>
        </Card>
      </div>

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {showForm && (
        <Card className="mb-6 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Record Payment</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
          </div>
          {unpaidInvoices.length === 0 ? (
            <p className="text-sm text-slate-500">All invoices are fully settled. No outstanding balances.</p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="text-sm">
                  <span className="font-medium text-slate-700">Invoice</span>
                  <select value={invoiceId} onChange={(e) => { setInvoiceId(e.target.value); const inv = unpaidInvoices.find((i) => i.id === e.target.value); if (inv) setAmount(String(Number(inv.subtotal) - Number(inv.amount_paid))); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none">
                    <option value="">Select invoice...</option>
                    {unpaidInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.patient_name} (balance {formatNaira(Number(inv.subtotal) - Number(inv.amount_paid))})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="font-medium text-slate-700">Amount (₦)</span>
                  <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" />
                </label>
                <label className="text-sm">
                  <span className="font-medium text-slate-700">Method</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'transfer' | 'pos')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none">
                    <option value="cash">Cash</option>
                    <option value="transfer">Bank Transfer</option>
                    <option value="pos">POS</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="font-medium text-slate-700">Reference (optional)</span>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" placeholder="e.g. Receipt no." />
                </label>
              </div>
              {selected && <p className="mt-3 text-xs text-slate-500">Outstanding balance on this invoice: {formatNaira(selectedBalance)}</p>}
              <div className="mt-4 flex justify-end">
                <button onClick={record} disabled={saving || !invoiceId || !parseFloat(amount)} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </>
          )}
        </Card>
      )}

      <Card>
        {loading ? (
          <Spinner />
        ) : payments.length === 0 ? (
          <EmptyState message="No payments recorded yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Invoice</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const inv = invoices.find((i) => i.id === p.invoice_id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600">{new Date(p.created_at).toLocaleDateString('en-NG')}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{inv?.invoice_number ?? '—'}</td>
                      <td className="px-4 py-3 text-right font-medium text-emerald-700 tabular-nums">+{formatNaira(p.amount)}</td>
                      <td className="px-4 py-3 text-slate-600 uppercase text-xs font-medium">{p.method}</td>
                      <td className="px-4 py-3 text-slate-600 capitalize">{p.channel ?? 'counter'}</td>
                      <td className="px-4 py-3 text-slate-600 capitalize">{p.status ?? 'successful'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.reference ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
