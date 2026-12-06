import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  AuditoriaLog,
  Categoria,
  CentroCusto,
  Despesa,
  DespesaRateio,
  FormaPagamento,
  Fornecedor,
  Notificacao,
  Participante,
  Permissoes,
  UsuarioSistema,
} from '../types/financeiro';

interface FinanceiroContextValue {
  session: Session | null;
  authLoading: boolean;
  dataLoading: boolean;
  currentUser: UsuarioSistema | null;
  accessDenied: boolean;
  schemaNotExposed: boolean;
  realtimeStatus: 'connected' | 'connecting' | 'disconnected';
  lastSyncedAt: Date | null;

  categorias: Categoria[];
  formasPagamento: FormaPagamento[];
  centrosCusto: CentroCusto[];
  participantes: Participante[];
  fornecedores: Fornecedor[];
  despesas: Despesa[];
  despesaRateios: DespesaRateio[];
  usuarios: UsuarioSistema[];
  notificacoes: Notificacao[];
  auditoriaLogs: AuditoriaLog[];

  hasPerm: (perm: keyof Permissoes) => boolean;
  canAccessCentro: (centroId: string | null) => boolean;
  isMaster: boolean;

  refreshAll: () => Promise<void>;
  registrarAuditoria: (
    entidade: string,
    acao: string,
    registroId?: string | null,
    detalhes?: Record<string, unknown>
  ) => Promise<void>;
  signOut: () => Promise<void>;
}

const FinanceiroContext = createContext<FinanceiroContextValue | null>(null);

export const FinanceiroProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<UsuarioSistema | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [schemaNotExposed, setSchemaNotExposed] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'disconnected'>(
    'connecting'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [formasPagamento, setFormasPagamento] = useState<FormaPagamento[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [despesaRateios, setDespesaRateios] = useState<DespesaRateio[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioSistema[]>([]);
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [auditoriaLogs, setAuditoriaLogs] = useState<AuditoriaLog[]>([]);

  const reloadTimerRef = useRef<number | null>(null);
  const sessionTrackerRef = useRef<{ userId: string; version: number } | null>(null);

  const loadData = useCallback(async (activeSession: Session | null, silent = false) => {
    if (!activeSession) {
      setCurrentUser(null);
      setAccessDenied(false);
      setDataLoading(false);
      return;
    }

    if (!silent) setDataLoading(true);
    setSchemaNotExposed(false);

    try {
      // Vincula auth_user_id no primeiro login e retorna o registro do usuario no schema rm_financeiro
      const { data: linkedUser, error: linkErr } = await supabase.rpc('link_current_auth_user');

      if (linkErr) {
        const msg = `${linkErr.message} ${linkErr.code ?? ''}`;
        if (msg.includes('PGRST106') || msg.includes('rm_financeiro') || msg.includes('schema')) {
          setSchemaNotExposed(true);
          setDataLoading(false);
          return;
        }
      }

      let resolvedUser = linkedUser as UsuarioSistema | null;

      if (!resolvedUser || !resolvedUser.id) {
        // Fallback por select direto
        const { data: usrRows, error: usrErr } = await supabase
          .from('usuarios')
          .select('*')
          .eq('ativo', true)
          .limit(20);

        if (usrErr) {
          const msg = `${usrErr.message} ${usrErr.code ?? ''}`;
          if (msg.includes('PGRST106') || msg.includes('Invalid schema')) {
            setSchemaNotExposed(true);
            setDataLoading(false);
            return;
          }
        }

        const emailLower = activeSession.user.email?.toLowerCase() ?? '';
        resolvedUser =
          (usrRows as UsuarioSistema[] | null)?.find(
            (u) => u.auth_user_id === activeSession.user.id || u.email.toLowerCase() === emailLower
          ) ?? null;
      }

      if (!resolvedUser || !resolvedUser.ativo) {
        if (sessionTrackerRef.current) {
          sessionStorage.setItem(
            'rm_session_kicked_msg',
            'Seu acesso foi desativado pela gerência.'
          );
          sessionTrackerRef.current = null;
          await supabase.auth.signOut();
          setSession(null);
        }
        setCurrentUser(null);
        setAccessDenied(true);
        setDataLoading(false);
        return;
      }

      const incomingVersion = Number(resolvedUser.session_version ?? 1);
      if (
        sessionTrackerRef.current &&
        sessionTrackerRef.current.userId === resolvedUser.id &&
        incomingVersion > sessionTrackerRef.current.version
      ) {
        sessionStorage.setItem(
          'rm_session_kicked_msg',
          'Sua senha foi redefinida ou sua sessão foi encerrada pela gerência. Faça login novamente.'
        );
        sessionTrackerRef.current = null;
        await supabase.auth.signOut();
        setCurrentUser(null);
        setSession(null);
        setDataLoading(false);
        return;
      }

      sessionTrackerRef.current = {
        userId: resolvedUser.id,
        version: incomingVersion,
      };

      setCurrentUser(resolvedUser);
      setAccessDenied(false);

      const [
        catRes,
        fpRes,
        ccRes,
        partRes,
        fornRes,
        despRes,
        ratRes,
        usrAllRes,
        notifRes,
        audRes,
      ] = await Promise.all([
        supabase.from('categorias').select('*').order('ordem', { ascending: true }),
        supabase.from('formas_pagamento').select('*').order('ordem', { ascending: true }),
        supabase.from('centros_custo').select('*').order('ordem', { ascending: true }),
        supabase.from('participantes').select('*').order('nome', { ascending: true }),
        supabase.from('fornecedores').select('*').order('nome', { ascending: true }),
        supabase
          .from('despesas')
          .select('*')
          .order('data_lancamento', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.from('despesa_rateios').select('*'),
        supabase.from('usuarios').select('*').order('nome', { ascending: true }),
        supabase
          .from('notificacoes')
          .select('*')
          .order('resolvida', { ascending: true })
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('auditoria_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150),
      ]);

      if (catRes.data) setCategorias(catRes.data as Categoria[]);
      if (fpRes.data) setFormasPagamento(fpRes.data as FormaPagamento[]);
      if (ccRes.data) setCentrosCusto(ccRes.data as CentroCusto[]);
      if (partRes.data) setParticipantes(partRes.data as Participante[]);
      if (fornRes.data) setFornecedores(fornRes.data as Fornecedor[]);
      if (despRes.data) setDespesas(despRes.data as Despesa[]);
      if (ratRes.data) setDespesaRateios(ratRes.data as DespesaRateio[]);
      if (usrAllRes.data) setUsuarios(usrAllRes.data as UsuarioSistema[]);
      if (notifRes.data) setNotificacoes(notifRes.data as Notificacao[]);
      if (audRes.data) setAuditoriaLogs(audRes.data as AuditoriaLog[]);

      setLastSyncedAt(new Date());
    } catch (err) {
      console.error('Erro ao carregar dados financeiros:', err);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let initialHandled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      initialHandled = true;
      setSession(data.session);
      setAuthLoading(false);
      loadData(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'INITIAL_SESSION' && initialHandled) return;
      if (event === 'TOKEN_REFRESHED') {
        setSession(nextSession);
        return;
      }
      setSession(nextSession);
      setAuthLoading(false);
      loadData(nextSession, event === 'SIGNED_IN' && sessionTrackerRef.current !== null);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadData]);

  // Realtime: atualizacao instantanea entre todos os computadores conectados
  useEffect(() => {
    if (!session || !currentUser) {
      setRealtimeStatus('disconnected');
      return;
    }

    setRealtimeStatus('connecting');

    const scheduleReload = () => {
      if (reloadTimerRef.current) {
        window.clearTimeout(reloadTimerRef.current);
      }
      reloadTimerRef.current = window.setTimeout(() => {
        loadData(session, true);
      }, 300);
    };

    const channel = supabase
      .channel('rm-financeiro-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'rm_financeiro' },
        () => {
          scheduleReload();
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('disconnected');
        }
      });

    return () => {
      if (reloadTimerRef.current) {
        window.clearTimeout(reloadTimerRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [session, currentUser?.id, loadData]);

  const isMaster = currentUser?.nivel === 'master_admin';

  const hasPerm = useCallback(
    (perm: keyof Permissoes): boolean => {
      if (!currentUser || !currentUser.ativo) return false;
      if (currentUser.nivel === 'master_admin') return true;
      if (currentUser.nivel === 'gerente') {
        return currentUser.permissoes?.[perm] ?? true;
      }
      return Boolean(currentUser.permissoes?.[perm]);
    },
    [currentUser]
  );

  const canAccessCentro = useCallback(
    (centroId: string | null): boolean => {
      if (!currentUser || !currentUser.ativo) return false;
      if (currentUser.nivel === 'master_admin' || currentUser.nivel === 'gerente') return true;
      if (!currentUser.setores_permitidos || currentUser.setores_permitidos.length === 0) return true;
      if (!centroId) return true;
      return currentUser.setores_permitidos.includes(centroId);
    },
    [currentUser]
  );

  const registrarAuditoria = useCallback(
    async (
      entidade: string,
      acao: string,
      registroId?: string | null,
      detalhes?: Record<string, unknown>
    ) => {
      if (!currentUser || !session) return;
      await supabase.from('auditoria_logs').insert({
        entidade,
        acao,
        registro_id: registroId ?? null,
        ator_auth_id: session.user.id,
        ator_nome: currentUser.oculto ? 'Sistema' : currentUser.nome,
        ator_oculto: currentUser.oculto,
        detalhes: detalhes ?? {},
      });
    },
    [currentUser, session]
  );

  const refreshAll = useCallback(async () => {
    await loadData(session);
  }, [loadData, session]);

  const signOut = useCallback(async () => {
    sessionTrackerRef.current = null;
    await supabase.auth.signOut();
    setCurrentUser(null);
    setSession(null);
  }, []);

  const value = useMemo<FinanceiroContextValue>(
    () => ({
      session,
      authLoading,
      dataLoading,
      currentUser,
      accessDenied,
      schemaNotExposed,
      realtimeStatus,
      lastSyncedAt,
      categorias,
      formasPagamento,
      centrosCusto,
      participantes,
      fornecedores,
      despesas,
      despesaRateios,
      usuarios,
      notificacoes,
      auditoriaLogs,
      hasPerm,
      canAccessCentro,
      isMaster,
      refreshAll,
      registrarAuditoria,
      signOut,
    }),
    [
      session,
      authLoading,
      dataLoading,
      currentUser,
      accessDenied,
      schemaNotExposed,
      realtimeStatus,
      lastSyncedAt,
      categorias,
      formasPagamento,
      centrosCusto,
      participantes,
      fornecedores,
      despesas,
      despesaRateios,
      usuarios,
      notificacoes,
      auditoriaLogs,
      hasPerm,
      canAccessCentro,
      isMaster,
      refreshAll,
      registrarAuditoria,
      signOut,
    ]
  );

  return <FinanceiroContext.Provider value={value}>{children}</FinanceiroContext.Provider>;
};

export function useFinanceiro() {
  const ctx = useContext(FinanceiroContext);
  if (!ctx) throw new Error('useFinanceiro deve ser usado dentro de FinanceiroProvider');
  return ctx;
}
