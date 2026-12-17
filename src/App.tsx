import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Login } from '@/components/Login';
import { Dashboard } from '@/pages/Dashboard';
import { Catalogue } from '@/pages/Catalogue';
import { Procurement } from '@/pages/Procurement';
import { StockRecords } from '@/pages/StockRecords';
import { Dispensing } from '@/pages/Dispensing';
import { Invoices } from '@/pages/Invoices';
import { Payments } from '@/pages/Payments';
import { Reports } from '@/pages/Reports';
import {
  LayoutDashboard,
  Pill,
  ShoppingCart,
  ClipboardList,
  Receipt,
  Wallet,
  BarChart3,
  Cross,
} from 'lucide-react';

type Tab = 'dashboard' | 'catalogue' | 'procurement' | 'stock' | 'dispensing' | 'invoices' | 'payments' | 'reports';

const nav: { id: Tab; label: string; icon: typeof Pill }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'catalogue', label: 'Drug Catalogue', icon: Pill },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'stock', label: 'Stock Records', icon: ClipboardList },
  { id: 'dispensing', label: 'Dispensing', icon: Receipt },
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'payments', label: 'Payments', icon: Wallet },
  { id: 'reports', label: 'Financial Reports', icon: BarChart3 },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);



  if (!authReady) return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading secure pharmacy workspace...</div>;
  if (!session) return <Login />;

  const navigate = (t: Tab) => {
    setTab(t);
    setMenuOpen(false);
  };

  const page = (() => {
    switch (tab) {
      case 'dashboard': return <Dashboard onNavigate={navigate} />;
      case 'catalogue': return <Catalogue />;
      case 'procurement': return <Procurement />;
      case 'stock': return <StockRecords />;
      case 'dispensing': return <Dispensing />;
      case 'invoices': return <Invoices />;
      case 'payments': return <Payments />;
      case 'reports': return <Reports />;
    }
  })();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuOpen(!menuOpen)} className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg" aria-label="Toggle menu">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white">
                <Cross className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 leading-tight">Cecilia Memorial Hospital</p>
                <p className="text-xs text-slate-500 leading-tight">Pharmacy Store</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200">Currency: Nigerian Naira (₦ NGN)</span>
            <button onClick={() => supabase.auth.signOut()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">Sign out</button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={`${menuOpen ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-30 w-64 pt-16 bg-white border-r border-slate-200 lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:pt-0`}
        >
          <nav className="space-y-1 p-4">
            {nav.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-teal-50 text-teal-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <item.icon className={`h-4 w-4 ${tab === item.id ? 'text-teal-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mx-4 mt-4 rounded-lg bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-700">All amounts in Naira</p>
            <p className="mt-1 text-xs text-slate-500">Prices, invoices, payments and reports are denominated in Nigerian Naira (₦).</p>
          </div>
        </aside>

        {menuOpen && <div className="fixed inset-0 z-20 bg-slate-900/30 lg:hidden" onClick={() => setMenuOpen(false)} />}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto w-full">
          {page}
        </main>
      </div>
    </div>
  );
}
