import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug, Invoice, InvoiceWithItems, OrderWithItems, Payment } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, Spinner } from '@/components/ui';
import { FileDown, FileText, TrendingUp } from 'lucide-react';

export function Reports() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [invoices, setInvoices] = useState<InvoiceWithItems[]>([]);
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [drugsRes, invoicesRes, ordersRes, paymentsRes] = await Promise.all([
      supabase.from('drugs').select('*').order('name'),
      supabase.from('invoices').select('*, invoice_items(*)').order('created_at', { ascending: false }),
      supabase.from('procurement_orders').select('*, procurement_items(*)').order('created_at', { ascending: false }),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
    ]);
    if (drugsRes.error || invoicesRes.error || ordersRes.error || paymentsRes.error) {
      setError('Failed to load report data.');
    } else {
      setDrugs(drugsRes.data ?? []);
      setInvoices((invoicesRes.data ?? []) as InvoiceWithItems[]);
      setOrders((ordersRes.data ?? []) as OrderWithItems[]);
      setPayments(paymentsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const revenue = invoices.reduce((s, i) => s + Number(i.subtotal), 0);
  const collected = invoices.reduce((s, i) => s + Number(i.amount_paid), 0);
  const outstanding = revenue - collected;
  const procurementSpend = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + o.items.reduce((si, it) => si + it.quantity * Number(it.unit_cost), 0), 0);
  const grossProfit = revenue - procurementSpend;
  const marginPct = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
  const inventoryValue = drugs.reduce((s, d) => s + d.stock_qty * Number(d.cost_price), 0);
  const retailValue = drugs.reduce((s, d) => s + d.stock_qty * Number(d.selling_price), 0);

  // Revenue by drug (top 8)
  const revenueByDrug = new Map<string, number>();
  for (const inv of invoices) {
    for (const item of inv.items) {
      revenueByDrug.set(item.drug_name, (revenueByDrug.get(item.drug_name) ?? 0) + item.quantity * Number(item.unit_price));
    }
  }
  const topRevenueDrugs = [...revenueByDrug.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxDrugRevenue = Math.max(...topRevenueDrugs.map(([, v]) => v), 1);

  // Monthly revenue last 6 months
  const months: { label: string; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const val = invoices.filter((inv) => inv.created_at.slice(0, 7) === key).reduce((s, inv) => s + Number(inv.subtotal), 0);
    months.push({ label: d.toLocaleDateString('en-NG', { month: 'short' }), value: val });
  }
  const maxMonth = Math.max(...months.map((m) => m.value), 1);

  const exportCsv = () => {
    downloadCSV(
      'financial-report.csv',
      ['Metric', 'Amount (NGN)'],
      [
        ['Total Revenue', revenue.toFixed(2)],
        ['Amount Collected', collected.toFixed(2)],
        ['Outstanding Balance', outstanding.toFixed(2)],
        ['Procurement Spend', procurementSpend.toFixed(2)],
        ['Gross Profit', grossProfit.toFixed(2)],
        ['Gross Margin (%)', marginPct.toFixed(2)],
        ['Inventory Value (Cost)', inventoryValue.toFixed(2)],
        ['Inventory Value (Retail)', retailValue.toFixed(2)],
        ...[...revenueByDrug.entries()].sort((a, b) => b[1] - a[1]).map(([name, v]) => [`Revenue — ${name}`, v.toFixed(2)]),
      ]
    );
  };

  const exportPdf = () => {
    const summary = `
      <table><thead><tr><th>Metric</th><th>Amount</th></tr></thead><tbody>
        <tr><td>Total Revenue</td><td class="num">${formatNaira(revenue)}</td></tr>
        <tr><td>Amount Collected</td><td class="num">${formatNaira(collected)}</td></tr>
        <tr><td>Outstanding Balance</td><td class="num">${formatNaira(outstanding)}</td></tr>
        <tr><td>Procurement Spend</td><td class="num">${formatNaira(procurementSpend)}</td></tr>
        <tr><td>Gross Profit</td><td class="num">${formatNaira(grossProfit)}</td></tr>
        <tr><td>Gross Margin</td><td class="num">${marginPct.toFixed(1)}%</td></tr>
        <tr><td>Inventory Value (Cost)</td><td class="num">${formatNaira(inventoryValue)}</td></tr>
        <tr><td>Inventory Value (Retail)</td><td class="num">${formatNaira(retailValue)}</td></tr>
      </tbody></table>`;
    const drugRows = topRevenueDrugs
      .map(
        ([name, v]) => `<tr><td>${name}</td><td class="num">${formatNaira(v)}</td><td class="num">${((v / revenue) * 100 || 0).toFixed(1)}%</td></tr>`
      )
      .join('');
    const drugTable = `
      <h2>Revenue by Drug</h2>
      <table><thead><tr><th>Drug</th><th>Revenue</th><th>Share</th></tr></thead><tbody>${drugRows}</tbody></table>`;
    printPDF(
      'Financial Report',
      pdfHeader('Financial Report', `Invoices: ${invoices.length} · Payments: ${payments.length}`, new Date().toLocaleDateString('en-NG')) +
        summary + drugTable + pdfFooter()
    );
  };

  if (loading) return <Spinner />;
  if (error) return <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</div>;

  return (
    <div>
      <PageHeader
        title="Financial Reports"
        subtitle="All amounts in Nigerian Naira (₦, NGN)"
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> Export CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText className="h-4 w-4" /> Export PDF
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Revenue</p>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{formatNaira(revenue)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Gross Profit</p>
          <p className="text-2xl font-bold text-emerald-700 mt-2 tabular-nums">{formatNaira(grossProfit)}</p>
          <p className="text-xs text-slate-500 mt-1">{marginPct.toFixed(1)}% margin</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Procurement Spend</p>
          <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{formatNaira(procurementSpend)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Outstanding</p>
          <p className="text-2xl font-bold text-rose-700 mt-2 tabular-nums">{formatNaira(outstanding)}</p>
          <p className="text-xs text-slate-500 mt-1">{formatNaira(collected)} collected</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp className="h-4 w-4 text-teal-600" />
            <h2 className="font-semibold text-slate-900">Monthly Revenue (6 months)</h2>
          </div>
          <div className="flex items-end gap-4 h-48">
            {months.map((m, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <span className="text-[10px] font-medium text-slate-500 tabular-nums">{formatNaira(m.value)}</span>
                <div
                  className="w-full rounded-t-md bg-teal-500/80 hover:bg-teal-600 transition-all min-h-[4px]"
                  style={{ height: `${Math.max((m.value / maxMonth) * 100, 2)}%` }}
                  title={formatNaira(m.value)}
                />
                <span className="text-xs text-slate-500">{m.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-slate-900 mb-6">Revenue by Drug</h2>
          {topRevenueDrugs.length === 0 ? (
            <p className="text-sm text-slate-500">No sales recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {topRevenueDrugs.map(([name, v]) => (
                <div key={name}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-slate-700 truncate pr-2">{name}</span>
                    <span className="font-medium text-slate-900 tabular-nums">{formatNaira(v)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-teal-500" style={{ width: `${Math.max((v / maxDrugRevenue) * 100, 3)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-6">
        <h2 className="font-semibold text-slate-900 mb-4">Balance Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              <tr><td className="py-2.5 text-slate-600">Total invoiced</td><td className="py-2.5 text-right font-medium tabular-nums">{formatNaira(revenue)}</td></tr>
              <tr><td className="py-2.5 text-slate-600">Payments received</td><td className="py-2.5 text-right font-medium text-emerald-700 tabular-nums">+{formatNaira(collected)}</td></tr>
              <tr><td className="py-2.5 font-medium text-slate-900">Outstanding balances</td><td className="py-2.5 text-right font-bold text-rose-700 tabular-nums">{formatNaira(outstanding)}</td></tr>
              <tr><td className="py-2.5 text-slate-600">Inventory at cost</td><td className="py-2.5 text-right font-medium tabular-nums">{formatNaira(inventoryValue)}</td></tr>
              <tr><td className="py-2.5 text-slate-600">Inventory at retail</td><td className="py-2.5 text-right font-medium tabular-nums">{formatNaira(retailValue)}</td></tr>
              <tr><td className="py-2.5 font-medium text-slate-900">Potential unrealized margin</td><td className="py-2.5 text-right font-bold text-teal-700 tabular-nums">{formatNaira(retailValue - inventoryValue)}</td></tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
