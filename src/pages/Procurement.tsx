import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug, OrderWithItems } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, StatusBadge, Spinner, EmptyState } from '@/components/ui';
import { Plus, Trash2, FileDown, FileText, Check, X } from 'lucide-react';

type Line = { drug_id: string; quantity: string; unit_cost: string };

export function Procurement() {
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [supplier, setSupplier] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<Line[]>([{ drug_id: '', quantity: '1', unit_cost: '' }]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [ordersRes, drugsRes] = await Promise.all([
      supabase.from('procurement_orders').select('*, procurement_items(*)').order('created_at', { ascending: false }),
      supabase.from('drugs').select('*').order('name'),
    ]);
    if (ordersRes.error || drugsRes.error) setError('Failed to load procurement data.');
    else {
      setOrders((ordersRes.data ?? []) as OrderWithItems[]);
      setDrugs(drugsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const orderTotal = (o: OrderWithItems) =>
    o.items.reduce((s, it) => s + it.quantity * Number(it.unit_cost), 0);

  const filtered = useMemo(() => orders, [orders]);

  const addLine = () => setLines([...lines, { drug_id: '', quantity: '1', unit_cost: '' }]);
  const removeLine = (i: number) => setLines(lines.filter((_, idx) => idx !== i));

  const setLine = (i: number, patch: Partial<Line>) => {
    const next = [...lines];
    next[i] = { ...next[i], ...patch };
    if (patch.drug_id) {
      const drug = drugs.find((d) => d.id === patch.drug_id);
      if (drug) next[i].unit_cost = String(drug.cost_price);
    }
    setLines(next);
  };

  const formTotal = lines.reduce((s, l) => s + (parseInt(l.quantity) || 0) * (parseFloat(l.unit_cost) || 0), 0);

  const save = async () => {
    const valid = lines.filter((l) => l.drug_id && parseInt(l.quantity) > 0);
    if (!supplier.trim() || valid.length === 0) return;
    setSaving(true);
    const { data: order, error: orderErr } = await supabase
      .from('procurement_orders')
      .insert({ supplier: supplier.trim(), order_date: orderDate, status: 'pending' })
      .select()
      .single();
    if (orderErr || !order) {
      setSaving(false);
      setError('Failed to create order.');
      return;
    }
    const { error: itemsErr } = await supabase.from('procurement_items').insert(
      valid.map((l) => {
        const drug = drugs.find((d) => d.id === l.drug_id);
        return {
          order_id: order.id,
          drug_id: l.drug_id,
          drug_name: drug?.name ?? 'Unknown',
          quantity: parseInt(l.quantity),
          unit_cost: parseFloat(l.unit_cost) || 0,
        };
      })
    );
    setSaving(false);
    if (itemsErr) {
      setError('Failed to save order items.');
      return;
    }
    setShowForm(false);
    setSupplier('');
    setLines([{ drug_id: '', quantity: '1', unit_cost: '' }]);
    load();
  };

  const receiveOrder = async (o: OrderWithItems) => {
    // Update drug stock and record stock movements
    for (const item of o.items) {
      if (!item.drug_id) continue;
      const drug = drugs.find((d) => d.id === item.drug_id);
      if (!drug) continue;
      await supabase
        .from('drugs')
        .update({ stock_qty: drug.stock_qty + item.quantity })
        .eq('id', item.drug_id);
      await supabase.from('stock_movements').insert({
        drug_id: item.drug_id,
        drug_name: item.drug_name,
        movement_type: 'receive',
        quantity: item.quantity,
        reason: `Received via purchase order from ${o.supplier}`,
      });
    }
    await supabase
      .from('procurement_orders')
      .update({ status: 'received', received_date: new Date().toISOString().slice(0, 10) })
      .eq('id', o.id);
    load();
  };

  const cancelOrder = async (o: OrderWithItems) => {
    await supabase.from('procurement_orders').update({ status: 'cancelled' }).eq('id', o.id);
    load();
  };

  const exportCsv = () => {
    downloadCSV(
      'procurement-orders.csv',
      ['Order Date', 'Supplier', 'Drug', 'Quantity', 'Unit Cost (NGN)', 'Line Total (NGN)', 'Order Total (NGN)', 'Status'],
      filtered.flatMap((o) => {
        const total = orderTotal(o);
        return o.items.map((it) => [
          o.order_date, o.supplier, it.drug_name, it.quantity,
          Number(it.unit_cost).toFixed(2),
          (it.quantity * Number(it.unit_cost)).toFixed(2),
          total.toFixed(2), o.status,
        ]);
      })
    );
  };

  const exportPdf = () => {
    const rows = filtered
      .flatMap((o) =>
        o.items.map((it, idx) => `<tr>
          ${idx === 0 ? `<td>${o.order_date}</td><td>${o.supplier}</td>` : '<td></td><td></td>'}
          <td>${it.drug_name}</td><td class="num">${it.quantity}</td>
          <td class="num">${formatNaira(it.unit_cost)}</td>
          <td class="num">${formatNaira(it.quantity * Number(it.unit_cost))}</td>
          <td>${o.status}</td>
        </tr>`)
      )
      .join('');
    printPDF(
      'Procurement Orders',
      pdfHeader('Procurement Orders', `Orders: ${filtered.length}`, new Date().toLocaleDateString('en-NG')) +
        `<table><thead><tr><th>Date</th><th>Supplier</th><th>Drug</th><th>Qty</th><th>Unit Cost</th><th>Line Total</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` +
        pdfFooter()
    );
  };

  const totalSpend = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + orderTotal(o), 0);
  const pendingCount = orders.filter((o) => o.status === 'pending').length;

  return (
    <div>
      <PageHeader
        title="Procurement"
        subtitle={`${orders.length} orders · total spend ${formatNaira(totalSpend)} · ${pendingCount} pending (NGN)`}
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText className="h-4 w-4" /> PDF
            </button>
            <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-700">
              <Plus className="h-4 w-4" /> New Order
            </button>
          </>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {showForm && (
        <Card className="mb-6 p-6">
          <h2 className="font-semibold text-slate-900 mb-4">New Purchase Order</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <label className="text-sm">
              <span className="font-medium text-slate-700">Supplier</span>
              <input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. MedPlus Nigeria Ltd" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Order Date</span>
              <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
            </label>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-12 gap-3 text-xs font-medium uppercase tracking-wider text-slate-500">
              <span className="col-span-5">Drug</span>
              <span className="col-span-2">Quantity</span>
              <span className="col-span-3">Unit Cost (₦)</span>
            </div>
            {lines.map((line, i) => (
              <div key={i} className="grid grid-cols-12 gap-3 items-center">
                <select
                  value={line.drug_id}
                  onChange={(e) => setLine(i, { drug_id: e.target.value })}
                  className="col-span-5 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                >
                  <option value="">Select drug...</option>
                  {drugs.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <input type="number" min="1" value={line.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} className="col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" />
                <input type="number" min="0" step="0.01" value={line.unit_cost} onChange={(e) => setLine(i, { unit_cost: e.target.value })} className="col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none" />
                <button onClick={() => removeLine(i)} disabled={lines.length === 1} className="col-span-2 justify-self-end text-slate-400 hover:text-rose-600 disabled:opacity-30">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between">
            <button onClick={addLine} className="text-sm font-medium text-teal-700 hover:text-teal-800">+ Add another drug</button>
            <div className="flex items-center gap-4">
              <span className="text-sm text-slate-600">Order total: <strong className="text-slate-900 tabular-nums">{formatNaira(formTotal)}</strong></span>
              <button onClick={save} disabled={saving || !supplier.trim()} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
                {saving ? 'Saving...' : 'Create Order'}
              </button>
            </div>
          </div>
        </Card>
      )}

      <Card>
        {loading ? (
          <Spinner />
        ) : filtered.length === 0 ? (
          <EmptyState message="No purchase orders yet. Create one to restock your pharmacy." />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((o) => (
              <div key={o.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-semibold text-slate-900">{o.supplier}</h3>
                      <StatusBadge status={o.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Ordered {new Date(o.order_date).toLocaleDateString('en-NG')}
                      {o.received_date && ` · Received ${new Date(o.received_date).toLocaleDateString('en-NG')}`} · {o.items.length} item{o.items.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-slate-900 tabular-nums">{formatNaira(orderTotal(o))}</span>
                    {o.status === 'pending' && (
                      <>
                        <button onClick={() => receiveOrder(o)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700">
                          <Check className="h-3.5 w-3.5" /> Receive
                        </button>
                        <button onClick={() => cancelOrder(o)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                          <X className="h-3.5 w-3.5" /> Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {o.items.map((it) => (
                    <span key={it.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
                      {it.drug_name} × {it.quantity} @ {formatNaira(it.unit_cost)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
