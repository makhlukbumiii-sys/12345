import React, { useState } from 'react';
import { X, Mail, Lock, User, Phone, CheckCircle2, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../api';
import type { Customer } from '../types';

interface CustomerAuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register' | 'verify';
  onClose: () => void;
  onSuccess: (token: string, customer: Customer) => void;
}

const SKIN_TYPES = ['Normal', 'Berminyak', 'Kering', 'Kombinasi', 'Sensitif', 'Berjerawat'];

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  initialMode = 'login',
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset' | 'verify'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [skinType, setSkinType] = useState('Normal');

  // Verify / Reset codes
  const [verifyCode, setVerifyCode] = useState('');
  const [codeHint, setCodeHint] = useState('');
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [pendingCustomer, setPendingCustomer] = useState<Customer | null>(null);

  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  if (!isOpen) return null;

  const resetMessages = () => {
    setError('');
    setInfoMsg('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; customer: Customer }>('/api/auth/customer/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      onSuccess(res.token, res.customer);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        customer: Customer;
        verificationCodePreview: string;
      }>('/api/auth/customer/register', {
        method: 'POST',
        body: JSON.stringify({ name, username, email, phone, password, skin_type: skinType }),
      });
      setPendingToken(res.token);
      setPendingCustomer(res.customer);
      setCodeHint(res.verificationCodePreview);
      setVerifyCode(res.verificationCodePreview);
      setMode('verify');
      setInfoMsg('Akun berhasil dibuat. Masukkan kode verifikasi di bawah untuk mengaktifkan akun Anda.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingToken || !pendingCustomer) return;
    resetMessages();
    setLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; customer: Customer }>('/api/auth/customer/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pendingToken}` },
        body: JSON.stringify({ code: verifyCode }),
      });
      onSuccess(pendingToken, res.customer || pendingCustomer);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kode verifikasi salah.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipVerify = () => {
    if (pendingToken && pendingCustomer) {
      onSuccess(pendingToken, pendingCustomer);
      onClose();
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; resetCodePreview: string }>('/api/auth/customer/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setCodeHint(res.resetCodePreview);
      setResetCode(res.resetCodePreview);
      setMode('reset');
      setInfoMsg('Kode pemulihan telah dibuat. Gunakan kode di bawah untuk mengatur password baru.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Akun tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      await apiRequest('/api/auth/customer/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, resetCode, newPassword }),
      });
      setMode('login');
      setPassword('');
      setInfoMsg('Password berhasil diperbarui. Silakan masuk dengan password baru Anda.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur ulang password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-xl border border-[#EFE7EE] bg-white p-6 shadow-xl">
        <button
          onClick={onClose}
          aria-label="Tutup jendela autentikasi"
          className="absolute right-4 top-4 rounded-lg p-2 text-[#6B5E76] transition-colors hover:bg-[#FDF2F6] hover:text-[#1F1926]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5">
          <p className="text-xs font-medium text-[#9333EA]">GlowCare Skincare · Akun Pelanggan</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F1926]">
            {mode === 'login' && 'Masuk ke Akun Anda'}
            {mode === 'register' && 'Daftar Pelanggan Baru'}
            {mode === 'forgot' && 'Lupa Password'}
            {mode === 'reset' && 'Atur Password Baru'}
            {mode === 'verify' && 'Verifikasi Akun Pelanggan'}
          </h2>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#FDF2F6] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                resetMessages();
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors ${
                mode === 'login' ? 'bg-white text-[#1F1926] shadow-xs' : 'text-[#6B5E76] hover:text-[#1F1926]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                resetMessages();
              }}
              className={`rounded-md py-2 text-sm font-medium transition-colors ${
                mode === 'register' ? 'bg-white text-[#1F1926] shadow-xs' : 'text-[#6B5E76] hover:text-[#1F1926]'
              }`}
            >
              Daftar Akun
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 rounded-lg border border-[#E9D5FF] bg-[#F5F3FF] px-3.5 py-2.5 text-sm text-[#5B21B6]">
            {infoMsg}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Email atau Username</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8CA6]" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="alya.putri@email.com atau alyaputri"
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1F1926] focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-[#4A3F55]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    resetMessages();
                  }}
                  className="text-xs font-medium text-[#9333EA] hover:underline"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8CA6]" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1F1926] focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#DB2777] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60"
            >
              {loading ? 'Memproses...' : 'Masuk Sekarang'}
            </button>

            <div className="rounded-lg border border-[#EFE7EE] bg-[#FDFBFC] p-3 text-xs text-[#6B5E76]">
              <p className="font-medium text-[#1F1926]">Akun Pelanggan Contoh:</p>
              <p className="mt-0.5 font-mono">alya.putri@email.com · glowcare123</p>
              <button
                type="button"
                onClick={() => {
                  setIdentifier('alya.putri@email.com');
                  setPassword('glowcare123');
                }}
                className="mt-1.5 font-medium text-[#DB2777] hover:underline"
              >
                Isi otomatis akun pelanggan
              </button>
            </div>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nama Lengkap</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8CA6]" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className="w-full rounded-lg border border-[#E6DCE6] py-2 pl-9 pr-3 text-sm focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A3F55]">No. Telepon</label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9B8CA6]" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full rounded-lg border border-[#E6DCE6] py-2 pl-8 pr-2 text-sm focus:border-[#DB2777] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Jenis Kulit</label>
                <select
                  value={skinType}
                  onChange={(e) => setSkinType(e.target.value)}
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white px-2.5 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                >
                  {SKIN_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-lg bg-[#DB2777] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60"
            >
              {loading ? 'Mendaftarkan...' : 'Buat Akun Pelanggan'}
            </button>
          </form>
        )}

        {mode === 'verify' && (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-[#EFE7EE] bg-[#FDF2F6] p-3 text-xs text-[#4A3F55]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#DB2777]" />
              <div>
                <p className="font-semibold text-[#1F1926]">Kode Verifikasi Akun</p>
                <p className="mt-0.5">
                  Kode verifikasi Anda: <span className="font-mono font-semibold text-[#9333EA]">{codeHint}</span>
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Masukkan Kode 6 Digit</label>
              <input
                type="text"
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2.5 text-center font-mono text-lg tracking-widest focus:border-[#DB2777] focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 rounded-lg bg-[#DB2777] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#BE185D]"
              >
                {loading ? 'Memverifikasi...' : 'Verifikasi Akun'}
              </button>
              <button
                type="button"
                onClick={handleSkipVerify}
                className="rounded-lg border border-[#E6DCE6] px-4 py-2.5 text-sm font-medium text-[#6B5E76] hover:bg-[#FDFBFC]"
              >
                Nanti Saja
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <button
              type="button"
              onClick={() => setMode('login')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B5E76] hover:text-[#1F1926]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Login
            </button>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Email atau Username Terdaftar</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Masukkan email atau username Anda"
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2.5 text-sm focus:border-[#DB2777] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#9333EA] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7E22CE]"
            >
              {loading ? 'Memproses...' : 'Kirim Kode Reset Password'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            {codeHint && (
              <p className="rounded-lg bg-[#F5F3FF] px-3 py-2 text-xs text-[#5B21B6]">
                Kode Reset Anda: <span className="font-mono font-semibold">{codeHint}</span>
              </p>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Kode Reset 6 Digit</label>
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2.5 font-mono text-sm focus:border-[#DB2777] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Password Baru</label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2.5 text-sm focus:border-[#DB2777] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#DB2777] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#BE185D]"
            >
              {loading ? 'Menyimpan...' : 'Simpan Password Baru'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
