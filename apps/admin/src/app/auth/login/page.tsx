'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Mail, Lock, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Mode = 'password' | 'magic-link';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);

  const supabase = createClient();

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError(
        error.message === 'Invalid login credentials'
          ? 'Correo o contraseña incorrectos. Verifica tus datos.'
          : error.message
      );
      setLoading(false);
      return;
    }

    router.push('/dashboard');
    router.refresh();
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setMagicSent(true);
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-lg overflow-hidden">
          {/* Header Dr. Chase */}
          <div className="bg-[#D0090C] px-6 sm:px-8 py-7 text-white text-center">
            <div className="flex items-center justify-center mb-3">
              <div className="bg-white/15 rounded-xl p-3">
                <Shield aria-hidden="true" className="w-7 h-7 text-white" />
              </div>
            </div>
            <h1 className="text-xl font-bold tracking-tight">Farmacias Dr. Chase</h1>
            <p className="text-white/90 text-sm mt-1">Panel Sanitario ISP · Ley N° 21.719</p>
          </div>

          <div className="px-6 sm:px-8 py-7">
            {/* Mode tabs accesibles */}
            <div role="tablist" aria-label="Método de acceso" className="flex rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] p-1 mb-6">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'password'}
                onClick={() => { setMode('password'); setError(null); setMagicSent(false); }}
                className={`flex-1 min-h-[44px] text-sm font-semibold rounded-md transition-all ${
                  mode === 'password'
                    ? 'bg-white text-[#D0090C] shadow-sm border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#222222]'
                }`}
              >
                Contraseña
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'magic-link'}
                onClick={() => { setMode('magic-link'); setError(null); setMagicSent(false); }}
                className={`flex-1 min-h-[44px] text-sm font-semibold rounded-md transition-all ${
                  mode === 'magic-link'
                    ? 'bg-white text-[#D0090C] shadow-sm border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#222222]'
                }`}
              >
                Magic Link
              </button>
            </div>

            {magicSent ? (
              <div role="status" aria-live="polite" className="text-center py-6">
                <div className="w-14 h-14 bg-[#ECFDF5] rounded-full flex items-center justify-center mx-auto mb-4">
                  <Mail aria-hidden="true" className="w-7 h-7 text-[#166534]" />
                </div>
                <h2 className="font-semibold text-[#222222] text-base mb-2">¡Enlace enviado!</h2>
                <p className="text-[#6B7280] text-sm">
                  Revisa tu correo <span className="font-semibold text-[#222222]">{email}</span> y haz clic en el enlace para acceder.
                </p>
                <button
                  type="button"
                  onClick={() => setMagicSent(false)}
                  className="mt-4 min-h-[44px] px-4 text-[#D0090C] font-semibold text-sm hover:underline"
                >
                  Enviar de nuevo
                </button>
              </div>
            ) : (
              <form onSubmit={mode === 'password' ? handlePasswordLogin : handleMagicLink} className="space-y-4">
                {error && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-2 bg-[#FEF2F2] border border-red-200 text-[#D0090C] rounded-lg px-4 py-3 text-sm"
                  >
                    <AlertCircle aria-hidden="true" className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="email" className="block text-sm font-semibold text-[#222222] mb-1.5">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@drchase.cl"
                      className="w-full h-12 pl-10 pr-4 border border-[#E5E7EB] rounded-lg text-sm text-[#222222] bg-white"
                    />
                  </div>
                </div>

                {mode === 'password' && (
                  <div>
                    <label htmlFor="password" className="block text-sm font-semibold text-[#222222] mb-1.5">
                      Contraseña
                    </label>
                    <div className="relative">
                      <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B7280]" />
                      <input
                        id="password"
                        type="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-12 pl-10 pr-4 border border-[#E5E7EB] rounded-lg text-sm text-[#222222] bg-white"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 flex items-center justify-center gap-2 bg-[#D0090C] hover:bg-[#A80709] disabled:opacity-60 text-white font-semibold px-4 rounded-lg transition-colors mt-2"
                >
                  {loading ? (
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      {mode === 'password' ? 'Acceder' : 'Enviar Magic Link'}
                      <ArrowRight aria-hidden="true" className="w-4 h-4" />
                    </>
                  )}
                </button>

                {mode === 'password' && (
                  <p className="text-center text-xs text-[#6B7280] mt-2">
                    ¿Olvidaste tu contraseña?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('magic-link')}
                      className="text-[#D0090C] font-semibold hover:underline"
                    >
                      Usa Magic Link
                    </button>
                  </p>
                )}
              </form>
            )}
          </div>

          <div className="bg-[#F7F8FA] border-t border-[#E5E7EB] px-6 sm:px-8 py-4 text-center">
            <p className="text-xs text-[#6B7280]">
              Acceso restringido a personal farmacéutico autorizado (QF / DT / Admin)
            </p>
          </div>
        </div>

        <p className="text-center text-[#6B7280] text-xs mt-5">
          Farmacias Dr. Chase · Conforme a RM 2271 ISP y Ley N° 21.719
        </p>
      </div>
    </div>
  );
}
