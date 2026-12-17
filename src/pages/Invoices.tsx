import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug, InvoiceWithItems } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, StatusBadge, Spinner, EmptyState } from '@/components/ui';
import { Plus, Trash2, FileDown, FileText, X, Printer, Wallet } from 'lucide-react';

type Line = { drug_id: string; quantity: string; unit_price: string };

export function Invoices() {
  const [invoices, setInvoices] = useState<InvoiceWithItems[]>([]);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [patient, setPatient] = useState('');
  const [lines, setLines] = useState<Line[]>([{ drug_id: '', quantity: '1', unit_price: '' }]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [invoicesRes, drugsRes] = await Promise.all([
      supabase.from('invoices').select('*, invoice_items(*)').order('created_at', { ascending: false }),
      supabase.from('drugs').select('*').order('name'),
    ]);
    if (invoicesRes.error || drugsRes.error) setError('Failed to load invoices.');
    else {
      setInvoices((invoicesRes.data ?? []) as InvoiceWithItems[]);
      setDrugs(drugsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setLine = (i: number, patch: Partial<Line>) => {
    const next = [...lines];
    next[i] = { ...next[i], ...patch };
    if (patch.drug_id) {
      const drug = drugs.find((d) => d.id === patch.drug_id);
      if (drug) next[i].unit_price = String(drug.selling_price);
    }
    setLines(next);
  };

  const formTotal = lines.reduce((s, l) => s + (parseInt(l.quantity) || 0) * (parseFloat(l.unit_price) || 0), 0);

  const createInvoice = async () => {
    const valid = lines.filter((l) => l.drug_id && parseInt(l.quantity) > 0);
    if (!patient.trim() || valid.length === 0) return;
    setSaving(true);
    const number = `INV-${Date.now().toString().slice(-8)}`;
    const { data: invoice, error: invErr } = await supabase
      .from('invoices')
      .insert({ invoice_number: number, patient_name: patient.trim(), status: 'unpaid', subtotal: formTotal, amount_paid: 0 })
      .select()
      .single();
    if (invErr || !invoice) {
      setSaving(false);
      setError('Failed to create invoice.');
      return;
    }
    const { error: itemsErr } = await supabase.from('invoice_items').insert(
      valid.map((l) => {
        const drug = drugs.find((d) => d.id === l.drug_id);
        return {
          invoice_id: invoice.id,
          drug_id: l.drug_id,
          drug_name: drug?.name ?? 'Unknown',
          quantity: parseInt(l.quantity),
          unit_price: parseFloat(l.unit_price) || 0,
        };
      })
    );
    setSaving(false);
    if (itemsErr) {
      setError('Failed to save invoice items.');
      return;
    }
    setShowForm(false);
    setPatient('');
    setLines([{ drug_id: '', quantity: '1', unit_price: '' }]);
    load();
  };

  const recordPayment = async (inv: InvoiceWithItems) => {
    const balance = Number(inv.subtotal) - Number(inv.amount_paid);
    if (balance <= 0) return;
    await supabase.from('payments').insert({
      invoice_id: inv.id,
      amount: balance,
      method: 'cash',
      reference: `Payment for ${inv.invoice_number}`,
    });
    await supabase.from('invoices').update({ amount_paid: Number(inv.subtotal), status: 'paid' }).eq('id', inv.id);
    load();
  };

  const deleteInvoice = async (inv: InvoiceWithItems) => {
    await supabase.from('invoices').delete().eq('id', inv.id);
    load();
  };

  const printInvoice = (inv: InvoiceWithItems) => {
    const rows = inv.items
      .map(
        (it) => `<tr>
          <td>${it.drug_name}</td>
          <td class="num">${it.quantity}</td>
          <td class="num">${formatNaira(it.unit_price)}</td>
          <td class="num">${formatNaira(it.quantity * Number(it.unit_price))}</td>
        </tr>`
      )
      .join('');
    const balance = Number(inv.subtotal) - Number(inv.amount_paid);
    printPDF(
      `Invoice ${inv.invoice_number}`,
      pdfHeader(`Invoice ${inv.invoice_number}`, `Patient: ${inv.patient_name}`, new Date(inv.created_at).toLocaleDateString('en-NG')) +
        `<table><thead><tr><th>Drug</th><th>Quantity</th><th>Unit Price</th><th>Line Total</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="totals">
          <div><span>Subtotal</span><span>${formatNaira(inv.subtotal)}</span></div>
          <div><span>Amount Paid</span><span>${formatNaira(inv.amount_paid)}</span></div>
          <div class="grand"><span>Balance Due</span><span>${formatNaira(balance)}</span></div>
        </div>
        <p style="margin-top:24px;font-size:12px;">Status: <strong style="text-transform:capitalize">${inv.status}</strong></p>` +
        pdfFooter()
    );
  };

  const exportCsv = () => {
    downloadCSV(
      'invoices.csv',
      ['Invoice No', 'Date', 'Patient', 'Items', 'Subtotal (NGN)', 'Amount Paid (NGN)', 'Balance (NGN)', 'Status'],
      invoices.map((inv) => {
        const balance = Number(inv.subtotal) - Number(inv.amount_paid);
        return [
          inv.invoice_number,
          new Date(inv.created_at).toLocaleDateString('en-NG'),
          inv.patient_name,
          inv.items.length,
          Number(inv.subtotal).toFixed(2),
          Number(inv.amount_paid).toFixed(2),
          balance.toFixed(2),
          inv.status,
        ];
      })
    );
  };

  const totalBilled = invoices.reduce((s, i) => s + Number(i.subtotal), 0);
  const totalCollected = invoices.reduce((s, i) => s + Number(i.amount_paid), 0);
  const outstanding = totalBilled - totalCollected;

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle={`${invoices.length} invoices · billed ${formatNaira(totalBilled)} · collected ${formatNaira(totalCollected)} (NGN)`}
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </button>
            <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-700">
              <Plus className="h-4 w-4" /> New Invoice
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Billed</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatNaira(totalBilled)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Collected</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{formatNaira(totalCollected)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Outstanding</p>
          <p className="text-xl font-bold text-rose-700 mt-1 tabular-nums">{formatNaira(outstanding)}</p>
        </Card>
      </div>

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {showForm && (
        <Card className="mb-6 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">New Invoice</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
          </div>
          <label className="block text-sm mb-4 max-w-sm">
            <span className="font-medium text-slate-700">Patient Name</span>
            <input value={patient} onChange={(e) => setPatient(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. Adaeze Nwosu" />
          </label>
          <div className="space-y-3">
            {lines.map((line, i) => (
              <div key={i} className="grid grid-cols-12 gap-3 items-center">
                <select value={line.drug_id} onChange={(e) => setLine(i, { drug_id: e.target.value })} className="col-span-12 sm:col-span-5 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none">
                  <option value="">Select drug...</option>
                  {drugs.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} — {formatNaira(d.selling_price)}</option>
                  ))}
                </select>
                <input type="number" min="1" value={line.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Qty" />
                <input type="number" min="0" step="0.01" value={line.unit_price} onChange={(e) => setLine(i, { unit_price: e.target.value })} className="col-span-5 sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Unit price (₦)" />
                <button onClick={() => setLines(lines.filter((_, idx) => idx !== i))} disabled={lines.length === 1} className="col-span-3 sm:col-span-2 justify-self-end text-slate-400 hover:text-rose-600 disabled:opacity-30">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <button onClick={() => setLines([...lines, { drug_id: '', quantity: '1', unit_price: '' }])} className="text-sm font-medium text-teal-700 hover:text-teal-800">+ Add another item</button>
            <div className="flex items-center gap-4">
              <span className="text-sm text-slate-600">Total: <strong className="text-slate-900 tabular-nums">{formatNaira(formTotal)}</strong></span>
              <button onClick={createInvoice} disabled={saving || !patient.trim()} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Create Invoice'}
              </button>
            </div>
          </div>
        </Card>
      )}

      <Card>
        {loading ? (
          <Spinner />
        ) : invoices.length === 0 ? (
          <EmptyState message="No invoices yet. Create one or dispense drugs to generate invoices automatically." />
        ) : (
          <div className="divide-y divide-slate-100">
            {invoices.map((inv) => {
              const balance = Number(inv.subtotal) - Number(inv.amount_paid);
              return (
                <div key={inv.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold text-slate-900">{inv.invoice_number}</h3>
                        <StatusBadge status={inv.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {inv.patient_name} · {new Date(inv.created_at).toLocaleDateString('en-NG')} · {inv.items.length} item{inv.items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-lg font-bold text-slate-900 tabular-nums">{formatNaira(inv.subtotal)}</p>
                        {balance > 0 && <p className="text-xs text-rose-600 tabular-nums">Balance: {formatNaira(balance)}</p>}
                      </div>
                      <button onClick={() => printInvoice(inv)} className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50" title="Print invoice">
                        <Printer className="h-4 w-4" />
                      </button>
                      {balance > 0 && (
                        <>
                          <button onClick={() => recordPayment(inv)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700">
                            <Wallet className="h-3.5 w-3.5" /> Record Cash
                          </button>
                        </>
                      )}
                      <button onClick={() => deleteInvoice(inv)} className="text-slate-400 hover:text-rose-600" title="Delete invoice">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {inv.items.map((it) => (
                      <span key={it.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
                        {it.drug_name} × {it.quantity} @ {formatNaira(it.unit_price)}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
