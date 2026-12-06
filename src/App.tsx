import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Repeat,
  Zap,
  PieChart,
  Building2,
  Shield,
  Settings,
  History,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Wifi,
  WifiOff,
  AlertTriangle,
  Bell,
} from 'lucide-react';
import { FinanceiroProvider, useFinanceiro } from './context/FinanceiroContext';
import {
  NIVEL_LABELS,
  type AppTab,
  type Despesa,
  type Permissoes,
  type TipoDespesa,
} from './types/financeiro';
import { getMonthName, MESES_PT } from './utils/formatters';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { DespesasView } from './components/DespesasView';
import { RateioView } from './components/RateioView';
import { FornecedoresView } from './components/FornecedoresView';
import { AcessosView } from './components/AcessosView';
import { ConfiguracoesView } from './components/ConfiguracoesView';
import { AuditoriaView } from './components/AuditoriaView';
import { PendenciasView } from './components/PendenciasView';
import { DespesaModal } from './components/DespesaModal';

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  perm?: keyof Permissoes;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard' },
  { id: 'pendencias', label: 'Pendências & Alertas', icon: Bell, perm: 'despesas_ver' },
  { id: 'fixas', label: 'Despesas Fixas', icon: Repeat, perm: 'despesas_ver' },
  { id: 'variaveis', label: 'Despesas Variáveis', icon: Zap, perm: 'despesas_ver' },
  { id: 'rateio', label: 'Rateio & Centros', icon: PieChart, perm: 'despesas_ver' },
  { id: 'fornecedores', label: 'Fornecedores', icon: Building2, perm: 'fornecedores_ver' },
  { id: 'acessos', label: 'Acessos & Permissões', icon: Shield, perm: 'usuarios_gerenciar' },
  { id: 'configuracoes', label: 'Configurações', icon: Settings, perm: 'configuracoes_editar' },
  { id: 'auditoria', label: 'Auditoria', icon: History, perm: 'auditoria_ver' },
];

const AppShell: React.FC = () => {
  const {
    session,
    authLoading,
    dataLoading,
    currentUser,
    accessDenied,
    schemaNotExposed,
    realtimeStatus,
    lastSyncedAt,
    despesas,
    notificacoes,
    hasPerm,
    refreshAll,
    signOut,
  } = useFinanceiro();

  const minhasPendenciasCount = useMemo(
    () =>
      notificacoes.filter(
        (n) => !n.resolvida && n.destinatario_usuario_id === currentUser?.id
      ).length,
    [notificacoes, currentUser]
  );

  const [initialNow] = useState(() => new Date());
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [mesFiltro, setMesFiltro] = useState<number | 'todos'>(initialNow.getMonth() + 1);
  const [anoFiltro, setAnoFiltro] = useState<number>(initialNow.getFullYear());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTipo, setModalTipo] = useState<TipoDespesa>('variavel');
  const [despesaEdit, setDespesaEdit] = useState<Despesa | null>(null);

  const currentYear = initialNow.getFullYear();
  const anosDisponiveis = useMemo(() => {
    const set = new Set<number>([currentYear, 2026]);
    for (const d of despesas) set.add(d.competencia_ano);
    return Array.from(set).sort((a, b) => b - a);
  }, [despesas, currentYear]);

  const despesasPeriodo = useMemo(() => {
    return despesas.filter((d) => {
      if (d.competencia_ano !== anoFiltro) return false;
      if (mesFiltro !== 'todos' && d.competencia_mes !== mesFiltro) return false;
      return true;
    });
  }, [despesas, anoFiltro, mesFiltro]);

  const tituloPeriodo =
    mesFiltro === 'todos'
      ? `Ano ${anoFiltro}`
      : `${getMonthName(mesFiltro)}/${anoFiltro}`;

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => (!item.perm ? true : hasPerm(item.perm))),
    [hasPerm]
  );

  useEffect(() => {
    if (visibleNav.length > 0 && !visibleNav.some((n) => n.id === activeTab)) {
      setActiveTab(visibleNav[0].id);
    }
  }, [visibleNav, activeTab]);

  if (authLoading || (session && dataLoading && !currentUser && !accessDenied && !schemaNotExposed)) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-[#D94E34] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-[#5A5E66]">Carregando sistema financeiro...</p>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  if (schemaNotExposed) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-[#D94E34]">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="text-base font-bold text-[#1E1E1E]">
              Ativar Schema &quot;rm_financeiro&quot; na API do Supabase
            </h2>
          </div>
          <p className="text-xs text-[#5A5E66] leading-relaxed">
            As tabelas deste projeto estão isoladas no schema <code className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#E2E8F0] rounded font-semibold text-[#1E1E1E]">rm_financeiro</code>.
            Para liberar o acesso da aplicação web no painel do Supabase:
          </p>
          <ol className="list-decimal list-inside text-xs text-[#1E1E1E] space-y-1.5 bg-[#F8F9FA] p-3.5 rounded-md border border-[#E2E8F0]">
            <li>Abra o seu projeto no painel do Supabase.</li>
            <li>Acesse <strong>Project Settings → Data API</strong>.</li>
            <li>Em <strong>Exposed schemas</strong>, adicione <code className="font-bold text-[#D94E34]">rm_financeiro</code> e clique em <strong>Save</strong>.</li>
          </ol>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2 text-xs font-semibold text-[#5A5E66] border border-[#E2E8F0] rounded-md"
            >
              Sair
            </button>
            <button
              type="button"
              onClick={refreshAll}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] rounded-md"
            >
              Tentar Novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessDenied || !currentUser) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-lg p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 text-[#D94E34] flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#1E1E1E]">Acesso Não Autorizado</h2>
          <p className="text-xs text-[#5A5E66]">
            O e-mail <strong className="text-[#1E1E1E]">{session.user.email}</strong> não está
            liberado ou está bloqueado no sistema financeiro da Razuk &amp; Martins.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#1E1E1E] hover:bg-black rounded-md"
          >
            Voltar para Login
          </button>
        </div>
      </div>
    );
  }

  const openNovaDespesa = (tipo: TipoDespesa) => {
    setDespesaEdit(null);
    setModalTipo(tipo);
    setModalOpen(true);
  };

  const openEditarDespesa = (d: Despesa) => {
    setDespesaEdit(d);
    setModalTipo(d.tipo);
    setModalOpen(true);
  };

  const sidebarElement = (
    <div className="flex flex-col h-full bg-[#1E1E1E] text-white">
      {/* Logo */}
      <div className="bg-white px-5 py-5 border-b-2 border-[#D94E34] border-r border-r-[#E2E8F0] flex flex-col items-center text-center">
        <img
          src="/logo-sem-fundo.png"
          alt="Razuk & Martins"
          className="h-16 w-auto max-w-[200px] object-contain mb-1.5"
        />
        <span className="text-[10px] uppercase tracking-[0.2em] text-[#5A5E66] font-semibold">
          Gestão Financeira
        </span>
      </div>

      {/* Navegacao */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-md text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#D94E34] text-white font-semibold'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'pendencias' && minhasPendenciasCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-[#D94E34] text-[10px] font-bold">
                  {minhasPendenciasCount}
                </span>
              ) : (
                active && (
                  <span
                    className="inline-block w-0 h-0 border-y-[4px] border-y-transparent border-l-[6px] border-l-white"
                    aria-hidden="true"
                  />
                )
              )}
            </button>
          );
        })}
      </nav>

      {/* Rodape usuario */}
      <div className="p-4 border-t border-white/10 bg-black/20">
        <div className="mb-3">
          <p className="text-xs font-semibold text-white truncate">{currentUser.nome}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {currentUser.oculto ? 'Acesso Reservado' : NIVEL_LABELS[currentUser.nivel]}
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-md transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sair do Sistema
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarElement}
      </aside>

      {/* Sidebar Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">
            {sidebarElement}
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Conteudo Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header Superior */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0] px-4 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-md border border-[#E2E8F0] text-[#1E1E1E]"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            {/* Filtro de Periodo Global */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#5A5E66] hidden sm:inline">
                Competência:
              </span>
              <select
                value={mesFiltro}
                onChange={(e) =>
                  setMesFiltro(e.target.value === 'todos' ? 'todos' : Number(e.target.value))
                }
                className="px-3 py-1.5 text-xs font-semibold text-[#1E1E1E] bg-[#F8F9FA] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
              >
                <option value="todos">Todos os meses</option>
                {MESES_PT.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={anoFiltro}
                onChange={(e) => setAnoFiltro(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold text-[#1E1E1E] bg-[#F8F9FA] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
              >
                {anosDisponiveis.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Indicador de Sincronizacao em Tempo Real + Sino */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('pendencias')}
              title="Minhas Pendências e Notificações"
              className="relative p-1.5 rounded-md border border-[#E2E8F0] text-[#1E1E1E] hover:bg-[#F8F9FA]"
            >
              <Bell className="w-4 h-4" />
              {minhasPendenciasCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94E34] text-white text-[10px] font-bold flex items-center justify-center">
                  {minhasPendenciasCount}
                </span>
              )}
            </button>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                realtimeStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : realtimeStatus === 'connecting'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-slate-100 text-[#5A5E66] border-[#E2E8F0]'
              }`}
              title={
                lastSyncedAt
                  ? `Última sincronização: ${lastSyncedAt.toLocaleTimeString('pt-BR')}`
                  : 'Status de sincronização em tempo real'
              }
            >
              {realtimeStatus === 'connected' ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <Wifi className="w-3 h-3" />
                  <span className="hidden sm:inline">Tempo real ativo</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" />
                  <span className="hidden sm:inline">Reconectando...</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={refreshAll}
              title="Atualizar dados agora"
              className="p-1.5 rounded-md border border-[#E2E8F0] text-[#5A5E66] hover:text-[#1E1E1E] hover:bg-[#F8F9FA]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Area de Conteudo */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              despesasFiltradas={despesasPeriodo}
              tituloPeriodo={tituloPeriodo}
              onNovaDespesa={openNovaDespesa}
              onEditarDespesa={openEditarDespesa}
            />
          )}

          {activeTab === 'pendencias' && (
            <PendenciasView onAbrirDespesa={openEditarDespesa} />
          )}

          {activeTab === 'fixas' && (
            <DespesasView
              tipo="fixa"
              despesasPeriodo={despesasPeriodo}
              mesSelecionado={mesFiltro}
              anoSelecionado={anoFiltro}
              onNova={() => openNovaDespesa('fixa')}
              onEditar={openEditarDespesa}
            />
          )}

          {activeTab === 'variaveis' && (
            <DespesasView
              tipo="variavel"
              despesasPeriodo={despesasPeriodo}
              mesSelecionado={mesFiltro}
              anoSelecionado={anoFiltro}
              onNova={() => openNovaDespesa('variavel')}
              onEditar={openEditarDespesa}
            />
          )}

          {activeTab === 'rateio' && (
            <RateioView
              despesasFiltradas={despesasPeriodo}
              tituloPeriodo={tituloPeriodo}
            />
          )}

          {activeTab === 'fornecedores' && <FornecedoresView />}

          {activeTab === 'acessos' && hasPerm('usuarios_gerenciar') && <AcessosView />}

          {activeTab === 'configuracoes' && hasPerm('configuracoes_editar') && (
            <ConfiguracoesView />
          )}

          {activeTab === 'auditoria' && hasPerm('auditoria_ver') && <AuditoriaView />}
        </main>
      </div>

      {/* Modal de Despesa */}
      <DespesaModal
        open={modalOpen}
        tipoPadrao={modalTipo}
        despesaEdit={despesaEdit}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
};

export function App() {
  return (
    <FinanceiroProvider>
      <AppShell />
    </FinanceiroProvider>
  );
}

export default App;
