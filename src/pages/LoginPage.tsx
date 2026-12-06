import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { api, setAuthToken } from '../lib/api.ts';
import type { User } from '../types/pos.ts';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

const DEMO_ACCOUNTS = [
  {
    role: 'Administrator',
    email: 'admin@kasirku.id',
    pin: '123456',
    summary: 'Akses penuh: Dashboard, Kasir, Barang, Pembukuan, Users, Roles & Settings.',
  },
  {
    role: 'Kasir',
    email: 'siti.kasir@kasirku.id',
    pin: '112233',
    summary: 'Fokus operasional kasir: Dashboard, Kasir (Scan Barcode), Penjualan & Retur.',
  },
  {
    role: 'Staff Gudang',
    email: 'budi.gudang@kasirku.id',
    pin: '445566',
    summary: 'Fokus stok: Dashboard, Daftar Barang (Excel), Kategori, Barang Masuk & Retur.',
  },
];

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login states
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPin, setShowPin] = useState(false);

  // Register states
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regConfirmPin, setRegConfirmPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, pin, rememberMe);
      setAuthToken(res.accessToken, rememberMe);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal. Periksa email dan PIN Anda.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (regPin.trim().length < 4) {
      setError('PIN minimal 4 karakter.');
      return;
    }
    if (regPin !== regConfirmPin) {
      setError('Konfirmasi PIN tidak sama.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.register(regName, regEmail, regPin);
      setAuthToken(res.accessToken, false);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pendaftaran akun gagal.');
    } finally {
      setLoading(false);
    }
  };

  const applyDemoAccount = (accEmail: string, accPin: string) => {
    setMode('login');
    setEmail(accEmail);
    setPin(accPin);
    setError(null);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FCF9FA] p-4 dark:bg-slate-950">
      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-sm lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        {/* Left: Login / Register Form */}
        <div className="p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-700 text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  IR Beauty Store
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Autentikasi Operator &amp; Hak Akses Role
                </p>
              </div>
            </div>
          </div>

          {/* Auth Mode Tabs */}
          <div className="mt-6 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-800/60">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-rose-700 shadow-xs dark:bg-slate-900 dark:text-rose-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-rose-700 shadow-xs dark:bg-slate-900 dark:text-rose-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Daftar Akun</span>
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Operator
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@kasirku.id"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  PIN Akses
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Masukkan PIN..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-10 pl-9 font-mono text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((p) => !p)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Tampilkan atau sembunyikan PIN"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-rose-700 focus:ring-rose-600"
                />
                <span>Tetap masuk di perangkat ini (7 hari)</span>
              </label>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{loading ? 'Memverifikasi...' : 'Masuk ke IR Beauty Store'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Contoh: Rina Kusuma"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Operator
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="rina@kasirku.id"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    PIN Baru (min. 4 digit)
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showRegPin ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={regPin}
                      onChange={(e) => setRegPin(e.target.value)}
                      placeholder="••••••"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-9 pl-9 font-mono text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPin((p) => !p)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Tampilkan PIN"
                    >
                      {showRegPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Konfirmasi PIN
                  </label>
                  <input
                    type={showRegPin ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={regConfirmPin}
                    onChange={(e) => setRegConfirmPin(e.target.value)}
                    placeholder="Ulangi PIN"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                Akun baru otomatis mendapat role default <strong>Kasir</strong> dan dapat diubah oleh Administrator di menu <strong>Users</strong>.
              </div>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-700 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                <span>{loading ? 'Mendaftarkan...' : 'Daftar & Masuk'}</span>
              </button>
            </form>
          )}

          <p className="mt-5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            PIN dienkripsi menggunakan <strong>scrypt + HMAC Bearer Token</strong>. Hak akses menu dan endpoint API dikontrol penuh dari menu <strong>Roles</strong>.
          </p>
        </div>

        {/* Right: Quick Role Presets */}
        <div className="border-t border-rose-100/80 bg-rose-50/40 p-6 lg:col-span-5 lg:border-t-0 lg:border-l dark:border-slate-800 dark:bg-slate-800/40">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-rose-700 dark:text-rose-400" />
            <span>Akun Demo (Klik untuk Isi)</span>
          </div>

          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const selected = mode === 'login' && email === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => applyDemoAccount(acc.email, acc.pin)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-rose-700 bg-white shadow-xs dark:border-rose-500 dark:bg-slate-900'
                      : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <UserCheck className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400" />
                      {acc.role}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">PIN: {acc.pin}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {acc.email}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {acc.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
