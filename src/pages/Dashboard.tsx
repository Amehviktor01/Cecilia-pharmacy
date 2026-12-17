import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug, Invoice, OrderWithItems, StockMovement, Payment } from '@/lib/types';
import { formatNaira, formatNairaShort } from '@/lib/currency';
import { Card, PageHeader, StatCard, Spinner, EmptyState } from '@/components/ui';
import {
  LayoutDashboard,
  Pill,
  ShoppingCart,
  ClipboardList,
  Receipt,
  Wallet,
  BarChart3,
  AlertTriangle,
  TrendingUp,
  Plus,
  Package,
} from 'lucide-react';

type Tab = 'catalogue' | 'procurement' | 'stock' | 'dispensing' | 'invoices' | 'payments' | 'reports';

type DashboardProps = {
  onNavigate: (tab: Tab) => void;
};

export function Dashboard({ onNavigate }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [drugsRes, invoicesRes, ordersRes, movementsRes, paymentsRes] = await Promise.all([
      supabase.from('drugs').select('*').order('name'),
      supabase.from('invoices').select('*').order('created_at', { ascending: false }),
      supabase
        .from('procurement_orders')
        .select('*, procurement_items(*)')
        .order('created_at', { ascending: false }),
      supabase.from('stock_movements').select('*').order('created_at', { ascending: false }),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
    ]);
    if (drugsRes.error || invoicesRes.error || ordersRes.error || movementsRes.error || paymentsRes.error) {
      setError('Failed to load dashboard data. Please try again.');
      setLoading(false);
      return;
    }
    setDrugs(drugsRes.data ?? []);
    setInvoices(invoicesRes.data ?? []);
    setOrders((ordersRes.data ?? []) as OrderWithItems[]);
    setMovements(movementsRes.data ?? []);
    setPayments(paymentsRes.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Spinner />;
  if (error) return <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</div>;

  const inventoryValue = drugs.reduce((sum, d) => sum + d.stock_qty * d.cost_price, 0);
  const potentialRevenue = drugs.reduce((sum, d) => sum + d.stock_qty * d.selling_price, 0);
  const lowStock = drugs.filter((d) => d.stock_qty <= d.reorder_level);
  const expiringSoon = drugs.filter((d) => {
    if (!d.expiry_date) return false;
    const days = (new Date(d.expiry_date).getTime() - Date.now()) / 86400000;
    return days <= 90;
  });

  const totalSales = invoices.reduce((s, i) => s + Number(i.subtotal), 0);
  const totalPaid = invoices.reduce((s, i) => s + Number(i.amount_paid), 0);
  const outstanding = totalSales - totalPaid;
  const procurementSpend = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + o.items.reduce((si, it) => si + it.quantity * Number(it.unit_cost), 0), 0);
  const grossProfit = Math.max(totalSales - procurementSpend, 0);

  // last 7 days revenue
  const days: { label: string; value: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date();
    day.setDate(day.getDate() - i);
    const key = day.toISOString().slice(0, 10);
    const daySales = invoices
      .filter((inv) => inv.created_at.slice(0, 10) === key)
      .reduce((s, inv) => s + Number(inv.subtotal), 0);
    days.push({ label: day.toLocaleDateString('en-NG', { weekday: 'short' }), value: daySales });
  }
  const maxDay = Math.max(...days.map((d) => d.value), 1);

  const topDrugs = [...drugs].sort((a, b) => b.stock_qty * b.selling_price - a.stock_qty * a.selling_price).slice(0, 5);

  const quickActions: { label: string; tab: Tab; icon: typeof Pill }[] = [
    { label: 'Dispense Drugs', tab: 'dispensing', icon: Pill },
    { label: 'New Invoice', tab: 'invoices', icon: Receipt },
    { label: 'Record Payment', tab: 'payments', icon: Wallet },
    { label: 'New Order', tab: 'procurement', icon: ShoppingCart },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={`Pharmacy overview — ${new Date().toLocaleDateString('en-NG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard label="Inventory Value" value={formatNaira(inventoryValue)} sub={`${drugs.length} drug types in stock`} accent="teal" icon={<Package className="h-5 w-5" />} />
        <StatCard label="Total Sales" value={formatNaira(totalSales)} sub={`${invoices.length} invoices issued`} accent="sky" icon={<TrendingUp className="h-5 w-5" />} />
        <StatCard label="Outstanding Balance" value={formatNaira(outstanding)} sub="Awaiting collection" accent="rose" icon={<AlertTriangle className="h-5 w-5" />} />
        <StatCard label="Est. Gross Profit" value={formatNaira(grossProfit)} sub="Sales less procurement cost" accent="emerald" icon={<BarChart3 className="h-5 w-5" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="p-6 lg:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-semibold text-slate-900">Revenue — Last 7 Days</h2>
              <p className="text-xs text-slate-500 mt-0.5">All amounts in Naira (NGN)</p>
            </div>
          </div>
          <div className="flex items-end gap-3 h-48">
            {days.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <span className="text-[10px] font-medium text-slate-500 tabular-nums">{formatNairaShort(d.value)}</span>
                <div
                  className="w-full rounded-t-md bg-teal-500/80 hover:bg-teal-600 transition-all min-h-[4px]"
                  style={{ height: `${Math.max((d.value / maxDay) * 100, 2)}%` }}
                  title={formatNaira(d.value)}
                />
                <span className="text-xs text-slate-500">{d.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-slate-900 mb-1">Quick Actions</h2>
          <p className="text-xs text-slate-500 mb-4">Jump to common tasks</p>
          <div className="space-y-2">
            {quickActions.map((qa) => (
              <button
                key={qa.label}
                onClick={() => onNavigate(qa.tab)}
                className="w-full flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700 transition-colors"
              >
                <qa.icon className="h-4 w-4" />
                {qa.label}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h2 className="font-semibold text-slate-900">Low Stock Alerts</h2>
          </div>
          {lowStock.length === 0 ? (
            <p className="text-sm text-slate-500">All drugs are above their reorder levels.</p>
          ) : (
            <ul className="space-y-2">
              {lowStock.slice(0, 6).map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 truncate pr-2">{d.name}</span>
                  <span className="font-medium text-amber-700 tabular-nums">{d.stock_qty} left</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <LayoutDashboard className="h-4 w-4 text-rose-600" />
            <h2 className="font-semibold text-slate-900">Expiring Soon (90 days)</h2>
          </div>
          {expiringSoon.length === 0 ? (
            <p className="text-sm text-slate-500">No drugs expiring within 90 days.</p>
          ) : (
            <ul className="space-y-2">
              {expiringSoon.slice(0, 6).map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 truncate pr-2">{d.name}</span>
                  <span className="font-medium text-rose-700 tabular-nums">
                    {d.expiry_date ? new Date(d.expiry_date).toLocaleDateString('en-NG') : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <Package className="h-4 w-4 text-teal-600" />
            <h2 className="font-semibold text-slate-900">Top Stock Value</h2>
          </div>
          {topDrugs.length === 0 ? (
            <p className="text-sm text-slate-500">No drugs in the catalogue yet.</p>
          ) : (
            <ul className="space-y-2">
              {topDrugs.map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 truncate pr-2">{d.name}</span>
                  <span className="font-medium text-teal-700 tabular-nums">{formatNaira(d.stock_qty * d.selling_price)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-6">
        <h2 className="font-semibold text-slate-900 mb-4">Recent Activity</h2>
        {movements.length === 0 && payments.length === 0 ? (
          <EmptyState message="No recent activity yet." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {movements.slice(0, 5).map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-700">
                  <span className="font-medium capitalize">{m.movement_type}</span> — {m.drug_name} ({Math.abs(m.quantity)} {m.quantity >= 0 ? 'in' : 'out'})
                </span>
                <span className="text-xs text-slate-400">{new Date(m.created_at).toLocaleDateString('en-NG')}</span>
              </li>
            ))}
            {payments.slice(0, 3).map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-700">
                  <span className="font-medium">Payment received</span> ({p.method.toUpperCase()})
                </span>
                <span className="font-medium text-emerald-700 tabular-nums">+{formatNaira(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-6 text-xs text-slate-400">
        Potential revenue from current stock: {formatNaira(potentialRevenue)} · Total procurement spend: {formatNaira(procurementSpend)} · Currency: Nigerian Naira (NGN, ₦)
      </p>
    </div>
  );
}
