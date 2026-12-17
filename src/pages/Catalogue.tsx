import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Drug } from '@/lib/types';
import { formatNaira } from '@/lib/currency';
import { downloadCSV, pdfHeader, pdfFooter, printPDF } from '@/lib/export';
import { Card, PageHeader, Spinner, EmptyState } from '@/components/ui';
import { Plus, Search, FileDown, FileText, Pencil, X } from 'lucide-react';

const emptyForm = {
  name: '',
  category: 'General',
  unit: 'pack',
  cost_price: '',
  selling_price: '',
  stock_qty: '',
  reorder_level: '10',
  expiry_date: '',
};

export function Catalogue() {
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Drug | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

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

  const filtered = drugs.filter((d) => d.name.toLowerCase().includes(search.toLowerCase()) || d.category.toLowerCase().includes(search.toLowerCase()));

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (d: Drug) => {
    setEditing(d);
    setForm({
      name: d.name,
      category: d.category,
      unit: d.unit,
      cost_price: String(d.cost_price),
      selling_price: String(d.selling_price),
      stock_qty: String(d.stock_qty),
      reorder_level: String(d.reorder_level),
      expiry_date: d.expiry_date ?? '',
    });
    setShowForm(true);
  };

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || 'General',
      unit: form.unit.trim() || 'unit',
      cost_price: parseFloat(form.cost_price) || 0,
      selling_price: parseFloat(form.selling_price) || 0,
      stock_qty: parseInt(form.stock_qty) || 0,
      reorder_level: parseInt(form.reorder_level) || 0,
      expiry_date: form.expiry_date || null,
    };
    const err = editing
      ? (await supabase.from('drugs').update(payload).eq('id', editing.id)).error
      : (await supabase.from('drugs').insert(payload)).error;
    setSaving(false);
    if (err) {
      setError('Failed to save drug. Check the values and try again.');
      return;
    }
    setShowForm(false);
    load();
  };

  const exportCsv = () => {
    downloadCSV(
      'drug-catalogue.csv',
      ['Drug', 'Category', 'Unit', 'Cost Price (NGN)', 'Selling Price (NGN)', 'Stock', 'Reorder Level', 'Expiry Date'],
      filtered.map((d) => [d.name, d.category, d.unit, Number(d.cost_price).toFixed(2), Number(d.selling_price).toFixed(2), d.stock_qty, d.reorder_level, d.expiry_date ?? ''])
    );
  };

  const exportPdf = () => {
    const rows = filtered
      .map(
        (d) => `<tr>
          <td>${d.name}</td><td>${d.category}</td><td>${d.unit}</td>
          <td class="num">${formatNaira(d.cost_price)}</td><td class="num">${formatNaira(d.selling_price)}</td>
          <td class="num">${d.stock_qty}</td><td class="num">${d.stock_qty <= d.reorder_level ? 'Yes' : '—'}</td>
        </tr>`
      )
      .join('');
    printPDF(
      'Drug Catalogue',
      pdfHeader('Drug Catalogue', `Total items: ${filtered.length}`, new Date().toLocaleDateString('en-NG')) +
        `<table><thead><tr><th>Drug</th><th>Category</th><th>Unit</th><th>Cost Price</th><th>Selling Price</th><th>Stock</th><th>Low Stock</th></tr></thead><tbody>${rows}</tbody></table>` +
        pdfFooter()
    );
  };

  const totalStockValue = filtered.reduce((s, d) => s + d.stock_qty * Number(d.cost_price), 0);

  return (
    <div>
      <PageHeader
        title="Drug Catalogue"
        subtitle={`${drugs.length} drugs · stock value ${formatNaira(totalStockValue)} (NGN)`}
        actions={
          <>
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </button>
            <button onClick={exportPdf} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <FileText className="h-4 w-4" /> PDF
            </button>
            <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-700">
              <Plus className="h-4 w-4" /> Add Drug
            </button>
          </>
        }
      />

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search drugs or categories..."
          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-4 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
        />
      </div>

      {error && <div className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {showForm && (
        <Card className="mb-6 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">{editing ? 'Edit Drug' : 'Add New Drug'}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-sm">
              <span className="font-medium text-slate-700">Name</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. Paracetamol 500mg" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Category</span>
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. Analgesic" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Unit</span>
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="e.g. pack, bottle" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Expiry Date</span>
              <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Cost Price (₦)</span>
              <input type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="0.00" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Selling Price (₦)</span>
              <input type="number" min="0" step="0.01" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="0.00" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Stock Quantity</span>
              <input type="number" min="0" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="0" />
            </label>
            <label className="text-sm">
              <span className="font-medium text-slate-700">Reorder Level</span>
              <input type="number" min="0" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="10" />
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button onClick={save} disabled={saving || !form.name.trim()} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Update Drug' : 'Add Drug'}
            </button>
          </div>
        </Card>
      )}

      <Card>
        {loading ? (
          <Spinner />
        ) : filtered.length === 0 ? (
          <EmptyState message={drugs.length === 0 ? 'No drugs yet. Add your first drug to get started.' : 'No drugs match your search.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-medium">Drug</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium text-right">Cost Price</th>
                  <th className="px-4 py-3 font-medium text-right">Selling Price</th>
                  <th className="px-4 py-3 font-medium text-right">Margin</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => {
                  const margin = Number(d.selling_price) - Number(d.cost_price);
                  const marginPct = Number(d.cost_price) > 0 ? (margin / Number(d.cost_price)) * 100 : 0;
                  const low = d.stock_qty <= d.reorder_level;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                      <td className="px-4 py-3 text-slate-600">{d.category}</td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums">{formatNaira(d.cost_price)}</td>
                      <td className="px-4 py-3 text-right text-slate-700 tabular-nums">{formatNaira(d.selling_price)}</td>
                      <td className={`px-4 py-3 text-right tabular-nums ${margin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatNaira(margin)} <span className="text-xs">({marginPct.toFixed(0)}%)</span>
                      </td>
                      <td className={`px-4 py-3 text-right tabular-nums font-medium ${low ? 'text-amber-700' : 'text-slate-700'}`}>
                        {d.stock_qty} {d.unit}{low && <span className="ml-1 text-xs">(low)</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{d.expiry_date ? new Date(d.expiry_date).toLocaleDateString('en-NG') : '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => openEdit(d)} className="text-slate-400 hover:text-teal-600" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </button>
                      </td>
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
