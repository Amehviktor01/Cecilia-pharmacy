import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '@/lib/supabase';
import { Cross, LoaderCircle, LockKeyhole } from 'lucide-react';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError('Sign-in failed. Check your staff email and password.');
    setBusy(false);
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white"><Cross className="h-6 w-6" /></span>
          <div>
            <h1 className="font-bold text-slate-900">Cecilia Memorial Hospital</h1>
            <p className="text-sm text-slate-500">Pharmacy Store · Staff sign-in</p>
          </div>
        </div>
        <form onSubmit={signIn} className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">Staff email
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500" placeholder="name@hospital.com" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500" placeholder="Enter your password" />
          </label>
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-3 font-medium text-white hover:bg-teal-700 disabled:opacity-60">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
            {busy ? 'Signing in...' : 'Sign in securely'}
          </button>
        </form>
        <p className="mt-5 text-xs leading-relaxed text-slate-500">Staff accounts must be created by the hospital's Supabase project administrator. Public self-registration is disabled.</p>
      </div>
    </main>
  );
}
