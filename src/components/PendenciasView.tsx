import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Send,
  AlertTriangle,
  ExternalLink,
  Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Despesa, Notificacao } from '../types/financeiro';
import { formatCurrency, formatDateTimeBR } from '../utils/formatters';
import { sincronizarNotificacoesDespesa } from '../utils/notificacoes';

interface PendenciasViewProps {
  onAbrirDespesa: (d: Despesa) => void;
}

function getTempoAberto(createdAt: string): { label: string; horas: number } {
  const diffMs = Date.now() - new Date(createdAt).getTime();
  const horas = Math.max(0, diffMs / (1000 * 60 * 60));
  if (horas < 1) {
    const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
    return { label: `há ${mins} min`, horas };
  }
  if (horas < 24) {
    return { label: `há ${Math.round(horas)}h`, horas };
  }
  const dias = Math.floor(horas / 24);
  return { label: `há ${dias} dia(s)`, horas };
}

export const PendenciasView: React.FC<PendenciasViewProps> = ({ onAbrirDespesa }) => {
  const {
    currentUser,
    notificacoes,
    despesas,
    usuarios,
    centrosCusto,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const canMonitorAll = hasPerm('notificacoes_gerir_todas');
  const [subTab, setSubTab] = useState<'minhas' | 'empresa' | 'resolvidas'>('minhas');
  const [busyId, setBusyId] = useState<string | null>(null);

  const despMap = useMemo(() => new Map(despesas.map((d) => [d.id, d])), [despesas]);
  const usrMap = useMemo(() => new Map(usuarios.map((u) => [u.id, u])), [usuarios]);

  const minhasPendentes = useMemo(
    () =>
      notificacoes.filter(
        (n) => !n.resolvida && n.destinatario_usuario_id === currentUser?.id
      ),
    [notificacoes, currentUser]
  );

  const empresaPendentes = useMemo(
    () => notificacoes.filter((n) => !n.resolvida),
    [notificacoes]
  );

  const resolvidas = useMemo(
    () =>
      notificacoes
        .filter((n) => n.resolvida)
        .filter((n) => (canMonitorAll ? true : n.destinatario_usuario_id === currentUser?.id)),
    [notificacoes, canMonitorAll, currentUser]
  );

  const handleMarcarLida = async (n: Notificacao) => {
    await supabase.from('notificacoes').update({ lida: true }).eq('id', n.id);
    await refreshAll();
  };

  const handleAcaoRapida = async (n: Notificacao, nextStatus: 'Aprovado' | 'Pago') => {
    const despesa = n.despesa_id ? despMap.get(n.despesa_id) : undefined;
    if (!despesa) return;

    setBusyId(n.id);
    try {
      const atorNome = currentUser?.oculto ? 'Sistema' : currentUser?.nome || 'Sistema';
      const hist = Array.isArray(despesa.historico_movimentacao)
        ? [...despesa.historico_movimentacao]
        : [];
      hist.push({
        data: new Date().toISOString(),
        ator: atorNome,
        acao: `Status alterado via Pendências: ${despesa.status} → ${nextStatus}`,
      });

      const updateData: Record<string, unknown> = {
        status: nextStatus,
        historico_movimentacao: hist,
      };
      if (nextStatus === 'Pago') {
        updateData.data_pagamento = new Date().toISOString().slice(0, 10);
      }

      const { error } = await supabase.from('despesas').update(updateData).eq('id', despesa.id);
      if (error) throw error;

      await sincronizarNotificacoesDespesa({
        despesa: { ...despesa, status: nextStatus },
        remetenteId: currentUser?.id ?? null,
        centrosCusto,
        usuarios,
      });

      await registrarAuditoria('despesas', 'status', despesa.id, {
        descricao: despesa.descricao,
        para: nextStatus,
      });
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleCobrar = async (n: Notificacao) => {
    setBusyId(n.id);
    try {
      const { error } = await supabase
        .from('notificacoes')
        .update({
          urgente: true,
          lida: false,
          cobranca_count: (n.cobranca_count || 0) + 1,
          ultima_cobranca_em: new Date().toISOString(),
        })
        .eq('id', n.id);
      if (error) throw error;
      await registrarAuditoria('notificacoes', 'cobrar', n.id, {
        destinatario: usrMap.get(n.destinatario_usuario_id)?.nome,
        titulo: n.titulo,
      });
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const listaAtual =
    subTab === 'minhas'
      ? minhasPendentes
      : subTab === 'empresa'
        ? empresaPendentes
        : resolvidas;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E1E1E]">Central de Pendências &amp; Alertas</h2>
          <p className="text-xs text-[#5A5E66]">
            Notificações resolvidas automaticamente quando o status da despesa avança
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-[#E2E8F0] p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('minhas')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === 'minhas'
                ? 'bg-[#D94E34] text-white'
                : 'text-[#5A5E66] hover:text-[#1E1E1E]'
            }`}
          >
            Minhas Pendências ({minhasPendentes.length})
          </button>
          {canMonitorAll && (
            <button
              type="button"
              onClick={() => setSubTab('empresa')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                subTab === 'empresa'
                  ? 'bg-[#1E1E1E] text-white'
                  : 'text-[#5A5E66] hover:text-[#1E1E1E]'
              }`}
            >
              Gargalos da Empresa ({empresaPendentes.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('resolvidas')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === 'resolvidas'
                ? 'bg-[#1E1E1E] text-white'
                : 'text-[#5A5E66] hover:text-[#1E1E1E]'
            }`}
          >
            Resolvidas ({resolvidas.length})
          </button>
        </div>
      </div>

      {listaAtual.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#1E1E1E]">Tudo em dia por aqui!</p>
          <p className="text-xs text-[#5A5E66] mt-1">
            Nenhuma pendência encontrada nesta visualização.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {listaAtual.map((n) => {
            const despesa = n.despesa_id ? despMap.get(n.despesa_id) : undefined;
            const dest = usrMap.get(n.destinatario_usuario_id);
            const tempo = getTempoAberto(n.created_at);
            const slaColor = n.resolvida
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : tempo.horas >= 48
                ? 'bg-red-50 text-[#D94E34] border-red-200'
                : tempo.horas >= 24
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-[#5A5E66] border-[#E2E8F0]';

            return (
              <div
                key={n.id}
                className={`bg-white border rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 transition-all ${
                  n.urgente && !n.resolvida
                    ? 'border-[#D94E34] ring-1 ring-[#D94E34]/20'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {n.urgente && !n.resolvida ? (
                      <AlertTriangle className="w-4 h-4 text-[#D94E34] shrink-0" />
                    ) : (
                      <Bell className="w-4 h-4 text-[#1E1E1E] shrink-0" />
                    )}
                    <span className="text-xs font-bold text-[#1E1E1E]">{n.titulo}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${slaColor}`}>
                      <Clock className="w-2.5 h-2.5 inline mr-1" />
                      {n.resolvida
                        ? `Resolvida em ${formatDateTimeBR(n.resolvida_em)}`
                        : tempo.label}
                    </span>
                    {n.cobranca_count > 0 && !n.resolvida && (
                      <span className="px-2 py-0.5 rounded bg-[#D94E34] text-white text-[10px] font-bold">
                        Cobrado {n.cobranca_count}x
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#2D3139]">{n.mensagem}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5A5E66]">
                    <span>
                      Responsável: <strong className="text-[#1E1E1E]">{dest?.nome ?? '—'}</strong>
                    </span>
                    {despesa && (
                      <span>
                        Valor:{' '}
                        <strong className="text-[#1E1E1E]">
                          {formatCurrency(despesa.valor_liquido)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>

                {!n.resolvida && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {despesa && (
                      <button
                        type="button"
                        onClick={() => onAbrirDespesa(despesa)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1E1E1E] bg-[#F8F9FA] border border-[#E2E8F0] rounded-md hover:border-[#1E1E1E]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Abrir Despesa
                      </button>
                    )}

                    {despesa &&
                      despesa.status === 'Solicitado' &&
                      hasPerm('despesas_aprovar') &&
                      n.destinatario_usuario_id === currentUser?.id && (
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={() => handleAcaoRapida(n, 'Aprovado')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" /> Aprovar Agora
                        </button>
                      )}

                    {despesa &&
                      despesa.status === 'Aprovado' &&
                      hasPerm('despesas_pagar') &&
                      n.destinatario_usuario_id === currentUser?.id && (
                        <button
                          type="button"
                          disabled={busyId === n.id}
                          onClick={() => handleAcaoRapida(n, 'Pago')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" /> Marcar Pago
                        </button>
                      )}

                    {canMonitorAll && subTab === 'empresa' && (
                      <button
                        type="button"
                        disabled={busyId === n.id}
                        onClick={() => handleCobrar(n)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md"
                      >
                        <Send className="w-3.5 h-3.5" /> Cobrar
                      </button>
                    )}

                    {!n.lida && n.destinatario_usuario_id === currentUser?.id && (
                      <button
                        type="button"
                        onClick={() => handleMarcarLida(n)}
                        className="text-[11px] text-[#5A5E66] hover:text-[#1E1E1E] underline"
                      >
                        Marcar lida
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
