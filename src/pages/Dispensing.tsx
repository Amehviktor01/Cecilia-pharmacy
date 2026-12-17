import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { Card, PageHeader, Spinner, EmptyState } from '@/components/ui';
import { Pill, Minus, Plus, Trash2, ShoppingCart } from 'lucide-react';

type CartLine = { drug: Drug; qty: number };

export function Dispensing() {
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [patient, setPatient] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await supabase.from('drugs').select('*').order('name');
    if (err) setError('Failed to load drugs.');
    else setDrugs(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = drugs.filter((d) => d.name.toLowerCase().includes(search.toLowerCase()) && d.stock_qty > 0);

  const addToCart = (drug: Drug) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.drug.id === drug.id);
      if (existing) {
        if (existing.qty >= drug.stock_qty) return prev;
        return prev.map((l) => (l.drug.id === drug.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { drug, qty: 1 }];
    });
  };

  const changeQty = (drugId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.drug.id !== drugId) return l;
          const next = l.qty + delta;
          return next > l.drug.stock_qty ? l : { ...l, qty: Math.max(next, 1) };
        })
        .filter((l) => l.qty > 0)
    );
  };

  const subtotal = cart.reduce((s, l) => s + l.qty * Number(l.drug.selling_price), 0);

  const completeSale = async () => {
    if (cart.length === 0 || !patient.trim()) return;
    setSaving(true);
    setError(null);

    const prefix = 'INV';
    const number = `${prefix}-${Date.now().toString().slice(-8)}`;
    const { data: invoice, error: invErr } = await supabase
      .from('invoices')
      .insert({ invoice_number: number, patient_name: patient.trim(), status: 'paid', subtotal, amount_paid: subtotal })
      .select()
      .single();

    if (invErr || !invoice) {
      setSaving(false);
      setError('Failed to create the invoice. Please try again.');
      return;
    }

    const { error: itemsErr } = await supabase.from('invoice_items').insert(
      cart.map((l) => ({
        invoice_id: invoice.id,
        drug_id: l.drug.id,
        drug_name: l.drug.name,
        quantity: l.qty,
        unit_price: Number(l.drug.selling_price),
      }))
    );
    if (itemsErr) {
      setSaving(false);
      setError('Invoice created but items failed to save. Check the invoice page.');
      return;
    }

    const { error: payErr } = await supabase.from('payments').insert({
      invoice_id: invoice.id,
      amount: subtotal,
      method: 'cash',
      reference: `Dispensing sale ${number}`,
    });

    for (const l of cart) {
      await supabase
        .from('drugs')
        .update({ stock_qty: l.drug.stock_qty - l.qty })
        .eq('id', l.drug.id);
      await supabase.from('stock_movements').insert({
        drug_id: l.drug.id,
        drug_name: l.drug.name,
        movement_type: 'dispense',
        quantity: -l.qty,
        reason: `Dispensed to ${patient.trim()} (${number})`,
      });
    }

    setSaving(false);
    if (payErr) {
      setError('Sale completed but the payment record failed to save.');
      return;
    }
    setSuccess(`Dispensed ${cart.length} item${cart.length === 1 ? '' : 's'} to ${patient.trim()} — ${formatNaira(subtotal)} (Invoice ${number})`);
    setCart([]);
    setPatient('');
    load();
  };

  return (
    <div>
      <PageHeader title="Dispensing" subtitle="Dispense drugs to patients — creates a paid invoice and updates stock automatically" />

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {success && (
        <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 flex items-center justify-between">
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-800">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card className="p-5 mb-4">
            <div className="relative">
              <Pill className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search available drugs..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-4 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {loading ? (
              <div className="sm:col-span-2"><Spinner /></div>
            ) : filtered.length === 0 ? (
              <div className="sm:col-span-2"><Card><EmptyState message={drugs.some((d) => d.stock_qty > 0) ? 'No drugs match your search.' : 'No drugs in stock. Receive stock via Procurement first.'} /></Card></div>
            ) : (
              filtered.map((d) => (
                <Card key={d.id} className="p-4 flex items-center justify-between gap-3 hover:border-teal-400 transition-colors">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{d.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{d.stock_qty} {d.unit} available</p>
                    <p className="text-sm font-semibold text-teal-700 mt-1 tabular-nums">{formatNaira(d.selling_price)}</p>
                  </div>
                  <button
                    onClick={() => addToCart(d)}
                    className="shrink-0 rounded-lg bg-teal-600 p-2 text-white hover:bg-teal-700"
                    title="Add to cart"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </Card>
              ))
            )}
          </div>
        </div>

        <Card className="self-start sticky top-6">
          <div className="border-b border-slate-200 p-5">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-teal-600" />
              <h2 className="font-semibold text-slate-900">Dispensing Cart</h2>
            </div>
          </div>
          <div className="p-5">
            <label className="text-sm">
              <span className="font-medium text-slate-700">Patient / Recipient</span>
              <input value={patient} onChange={(e) => setPatient(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. John Okafor" />
            </label>
          </div>
          {cart.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-slate-500">Cart is empty. Add drugs from the list.</p>
          ) : (
            <>
              <ul className="px-5 space-y-3 max-h-72 overflow-y-auto">
                {cart.map((l) => (
                  <li key={l.drug.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{l.drug.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{formatNaira(l.drug.selling_price)} × {l.qty} = {formatNaira(l.qty * Number(l.drug.selling_price))}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => changeQty(l.drug.id, -1)} className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-50"><Minus className="h-3 w-3" /></button>
                      <span className="w-7 text-center text-sm font-medium tabular-nums">{l.qty}</span>
                      <button onClick={() => changeQty(l.drug.id, 1)} className="rounded border border-slate-300 p-1 text-slate-600 hover:bg-slate-50"><Plus className="h-3 w-3" /></button>
                      <button onClick={() => setCart(cart.filter((c) => c.drug.id !== l.drug.id))} className="ml-1 text-slate-400 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-200 p-5 mt-4">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-medium text-slate-600">Total</span>
                  <span className="text-xl font-bold text-slate-900 tabular-nums">{formatNaira(subtotal)}</span>
                </div>
                <button
                  onClick={completeSale}
                  disabled={saving || !patient.trim()}
                  className="w-full rounded-lg bg-teal-600 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? 'Processing...' : `Complete Dispensing — ${formatNaira(subtotal)}`}
                </button>
                <p className="mt-2 text-xs text-slate-400 text-center">Payment recorded as cash. Adjust on the Payments page if needed.</p>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
