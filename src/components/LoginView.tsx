import React, { useEffect, useState } from 'react';
import { Lock, Mail, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

export const LoginView: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'first_access'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const kickedMsg = sessionStorage.getItem('rm_session_kicked_msg');
    if (kickedMsg) {
      setErrorMsg(kickedMsg);
      sessionStorage.removeItem('rm_session_kicked_msg');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Informe e-mail e senha.');
      return;
    }

    if (mode === 'first_access') {
      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas não conferem.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(
            error.message.includes('Invalid login')
              ? 'E-mail ou senha incorretos.'
              : error.message
          );
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message);
        } else if (data.session) {
          setSuccessMsg('Acesso ativado com sucesso!');
        } else {
          setSuccessMsg(
            'Cadastro realizado! Se a confirmação por e-mail estiver ativa no Supabase, verifique sua caixa de entrada ou entre em contato com a gerência.'
          );
        }
      }
    } catch (err) {
      setErrorMsg('Erro inesperado ao autenticar.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg shadow-sm overflow-hidden">
        {/* Topo claro com marca em alto contraste */}
        <div className="bg-white px-8 py-7 flex flex-col items-center text-center border-b-2 border-[#D94E34]">
          <img
            src="/logo-sem-fundo.png"
            alt="Razuk & Martins"
            className="h-20 w-auto max-w-[240px] object-contain mb-2.5"
          />
          <p className="text-[11px] tracking-[0.18em] uppercase text-[#5A5E66] font-semibold">
            Controle Financeiro Corporativo
          </p>
        </div>

        <div className="p-8">
          <div className="flex border-b border-[#E2E8F0] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 pb-3 text-sm font-semibold transition-colors border-b-2 ${
                mode === 'login'
                  ? 'border-[#D94E34] text-[#1E1E1E]'
                  : 'border-transparent text-[#5A5E66] hover:text-[#1E1E1E]'
              }`}
            >
              Entrar no Sistema
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('first_access');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 pb-3 text-sm font-semibold transition-colors border-b-2 ${
                mode === 'first_access'
                  ? 'border-[#D94E34] text-[#1E1E1E]'
                  : 'border-transparent text-[#5A5E66] hover:text-[#1E1E1E]'
              }`}
            >
              Primeiro Acesso
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D94E34]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 rounded-md bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1.5">
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#5A5E66] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1E1E1E] placeholder-[#94A3B8] focus:outline-none focus:border-[#D94E34] focus:ring-1 focus:ring-[#D94E34]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1.5">
                {mode === 'login' ? 'Senha' : 'Defina sua senha'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5A5E66] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1E1E1E] placeholder-[#94A3B8] focus:outline-none focus:border-[#D94E34] focus:ring-1 focus:ring-[#D94E34]"
                />
              </div>
            </div>

            {mode === 'first_access' && (
              <div>
                <label className="block text-xs font-semibold text-[#1E1E1E] mb-1.5">
                  Confirmar senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#5A5E66] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1E1E1E] placeholder-[#94A3B8] focus:outline-none focus:border-[#D94E34] focus:ring-1 focus:ring-[#D94E34]"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#5A5E66]">
                  Use o e-mail previamente liberado pela gerência para ativar sua senha.
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-[#D94E34] hover:bg-[#C24129] disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-md text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <span>
                {loading
                  ? 'Autenticando...'
                  : mode === 'login'
                    ? 'Acessar Sistema'
                    : 'Ativar Meu Acesso'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      <p className="mt-6 text-xs text-[#5A5E66]">
        Razuk &amp; Martins &bull; Acesso restrito a usuários autorizados
      </p>
    </div>
  );
};
