import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug, StockMovement } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, Spinner, EmptyState } from '@/components/ui';
import { ArrowDownToLine, ArrowUpFromLine, Scale, FileDown, FileText, Package } from 'lucide-react';

export function StockRecords() {
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drugId, setDrugId] = useState('');
  const [type, setType] = useState<'adjustment' | 'receive'>('receive');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [drugsRes, movementsRes] = await Promise.all([
      supabase.from('drugs').select('*').order('name'),
      supabase.from('stock_movements').select('*').order('created_at', { ascending: false }),
    ]);
    if (drugsRes.error || movementsRes.error) setError('Failed to load stock records.');
    else {
      setDrugs(drugsRes.data ?? []);
      setMovements(movementsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const record = async () => {
    const drug = drugs.find((d) => d.id === drugId);
    const qty = parseInt(quantity);
    if (!drug || !qty) return;
    setSaving(true);
    const delta = type === 'receive' ? Math.abs(qty) : -Math.abs(qty);
    const { error: moveErr } = await supabase.from('stock_movements').insert({
      drug_id: drug.id,
      drug_name: drug.name,
      movement_type: type,
      quantity: delta,
      reason: reason.trim() || (type === 'receive' ? 'Stock received' : 'Stock adjustment'),
    });
    if (!moveErr) {
      await supabase
        .from('drugs')
        .update({ stock_qty: Math.max(drug.stock_qty + delta, 0) })
        .eq('id', drug.id);
    }
    setSaving(false);
    if (moveErr) {
      setError('Failed to record movement.');
      return;
    }
    setQuantity('');
    setReason('');
    load();
  };

  const filteredMovements = movements.filter((m) => !filter || m.drug_name.toLowerCase().includes(filter.toLowerCase()));

  const exportCsv = () => {
    downloadCSV(
      'stock-records.csv',
      ['Date', 'Drug', 'Type', 'Quantity Change', 'Reason', 'Stock Value Impacted (NGN)'],
      filteredMovements.map((m) => {
        const drug = drugs.find((d) => d.id === m.drug_id);
        const value = Math.abs(m.quantity) * Number(drug?.cost_price ?? 0);
        return [
          new Date(m.created_at).toLocaleDateString('en-NG'),
          m.drug_name, m.movement_type, m.quantity > 0 ? `+${m.quantity}` : `${m.quantity}`,
          m.reason ?? '', value.toFixed(2),
        ];
      })
    );
  };

  const exportPdf = () => {
    const rows = filteredMovements
      .slice(0, 100)
      .map((m) => {
        const drug = drugs.find((d) => d.id === m.drug_id);
        const value = Math.abs(m.quantity) * Number(drug?.cost_price ?? 0);
        return `<tr>
          <td>${new Date(m.created_at).toLocaleDateString('en-NG')}</td>
          <td>${m.drug_name}</td><td style="text-transform:capitalize">${m.movement_type}</td>
          <td class="num">${m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
          <td>${m.reason ?? ''}</td>
          <td class="num">${formatNaira(value)}</td>
        </tr>`;
      })
      .join('');
    printPDF(
      'Stock Records',
      pdfHeader('Stock Movement Records', `Movements: ${filteredMovements.length}`, new Date().toLocaleDateString('en-NG')) +
        `<table><thead><tr><th>Date</th><th>Drug</th><th>Type</th><th>Qty Change</th><th>Reason</th><th>Value (NGN)</th></tr></thead><tbody>${rows}</tbody></table>` +
        pdfFooter()
    );
  };

  const totalUnits = drugs.reduce((s, d) => s + d.stock_qty, 0);
  const lowStock = drugs.filter((d) => d.stock_qty <= d.reorder_level).length;

  return (
    <div>
      <PageHeader
        title="Stock Records"
        subtitle={`${movements.length} movements · ${totalUnits} units on hand · ${lowStock} low-stock alerts`}
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText className="h-4 w-4" /> PDF
            </button>
          </>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <Card className="mb-6 p-6">
        <h2 className="font-semibold text-slate-900 mb-4">Record Stock Movement</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <label className="text-sm lg:col-span-2">
            <span className="font-medium text-slate-700">Drug</span>
            <select value={drugId} onChange={(e) => setDrugId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none">
              <option value="">Select drug...</option>
              {drugs.map((d) => (
                <option key={d.id} value={d.id}>{d.name} ({d.stock_qty} in stock)</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Type</span>
            <select value={type} onChange={(e) => setType(e.target.value as 'adjustment' | 'receive')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none">
              <option value="receive">Receive stock (add)</option>
              <option value="adjustment">Adjustment (remove)</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="font-medium text-slate-700">Quantity</span>
            <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" placeholder="0" />
          </label>
          <button onClick={record} disabled={saving || !drugId || !parseInt(quantity)} className="h-[38px] rounded-lg bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Record'}
          </button>
        </div>
        <label className="mt-3 block text-sm">
          <span className="font-medium text-slate-700">Reason (optional)</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full max-w-lg rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" placeholder="e.g. Damaged bottles removed, delivery from supplier" />
        </label>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="border-b border-slate-200 p-5">
            <h2 className="font-semibold text-slate-900">Movement History</h2>
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by drug name..." className="mt-3 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" />
          </div>
          {loading ? (
            <Spinner />
          ) : filteredMovements.length === 0 ? (
            <EmptyState message="No stock movements recorded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Drug</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium text-right">Qty</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.slice(0, 60).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600">{new Date(m.created_at).toLocaleDateString('en-NG')}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{m.drug_name}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${m.movement_type === 'receive' ? 'text-emerald-700' : m.movement_type === 'dispense' ? 'text-sky-700' : 'text-amber-700'}`}>
                          {m.movement_type === 'receive' ? <ArrowDownToLine className="h-3.5 w-3.5" /> : m.movement_type === 'dispense' ? <ArrowUpFromLine className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                          <span className="capitalize">{m.movement_type}</span>
                        </span>
                      </td>
                      <td className={`px-4 py-3 text-right font-medium tabular-nums ${m.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{m.reason ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-6 self-start">
          <div className="flex items-center gap-2 mb-4">
            <Package className="h-4 w-4 text-teal-600" />
            <h2 className="font-semibold text-slate-900">Current Stock Levels</h2>
          </div>
          <ul className="space-y-3">
            {drugs.map((d) => {
              const pct = Math.min((d.stock_qty / Math.max(d.reorder_level * 3, 1)) * 100, 100);
              const low = d.stock_qty <= d.reorder_level;
              return (
                <li key={d.id}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-slate-700 truncate pr-2">{d.name}</span>
                    <span className={`font-medium tabular-nums ${low ? 'text-amber-700' : 'text-slate-900'}`}>{d.stock_qty} {d.unit}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100">
                    <div className={`h-1.5 rounded-full ${low ? 'bg-amber-500' : 'bg-teal-500'}`} style={{ width: `${Math.max(pct, 3)}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">Value: {formatNaira(d.stock_qty * Number(d.cost_price))}</p>
                </li>
              );
            })}
            {drugs.length === 0 && <p className="text-sm text-slate-500">No drugs in the catalogue yet.</p>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
