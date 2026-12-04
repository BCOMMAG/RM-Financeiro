import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  CopyPlus,
  FileText,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import { supabase, STORAGE_BUCKET } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type { Despesa, StatusDespesa, TipoDespesa } from '../types/financeiro';
import { formatCurrency, formatDateBR, getMonthName } from '../utils/formatters';
import { StatusStepper } from './StatusStepper';

interface DespesasViewProps {
  tipo: TipoDespesa;
  despesasPeriodo: Despesa[];
  mesSelecionado: number | 'todos';
  anoSelecionado: number;
  onNova: () => void;
  onEditar: (d: Despesa) => void;
}

export const DespesasView: React.FC<DespesasViewProps> = ({
  tipo,
  despesasPeriodo,
  mesSelecionado,
  anoSelecionado,
  onNova,
  onEditar,
}) => {
  const {
    categorias,
    fornecedores,
    formasPagamento,
    centrosCusto,
    despesaRateios,
    hasPerm,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<string>('todos');
  const [filtroCategoria, setFiltroCategoria] = useState<string>('todos');
  const [cloning, setCloning] = useState(false);

  const catMap = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);
  const fornMap = useMemo(() => new Map(fornecedores.map((f) => [f.id, f])), [fornecedores]);
  const fpMap = useMemo(() => new Map(formasPagamento.map((f) => [f.id, f])), [formasPagamento]);
  const ccMap = useMemo(() => new Map(centrosCusto.map((c) => [c.id, c])), [centrosCusto]);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return despesasPeriodo
      .filter((d) => d.tipo === tipo)
      .filter((d) => (filtroStatus === 'todos' ? true : d.status === filtroStatus))
      .filter((d) => (filtroCategoria === 'todos' ? true : d.categoria_id === filtroCategoria))
      .filter((d) => {
        if (!q) return true;
        const fornNome = fornMap.get(d.fornecedor_id ?? '')?.nome ?? '';
        const catNome = catMap.get(d.categoria_id ?? '')?.nome ?? '';
        return (
          d.descricao.toLowerCase().includes(q) ||
          d.solicitante.toLowerCase().includes(q) ||
          fornNome.toLowerCase().includes(q) ||
          catNome.toLowerCase().includes(q)
        );
      });
  }, [despesasPeriodo, tipo, filtroStatus, filtroCategoria, busca, fornMap, catMap]);

  const totalLista = useMemo(
    () =>
      lista
        .filter((d) => d.status !== 'Cancelado')
        .reduce((acc, d) => acc + Number(d.valor_liquido || 0), 0),
    [lista]
  );

  const handleAdvanceStatus = async (despesa: Despesa, nextStatus: StatusDespesa) => {
    const updateData: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === 'Pago') {
      updateData.data_pagamento = new Date().toISOString().slice(0, 10);
    }
    const { error } = await supabase.from('despesas').update(updateData).eq('id', despesa.id);
    if (error) {
      alert(`Não foi possível atualizar status: ${error.message}`);
      return;
    }
    await registrarAuditoria('despesas', 'status', despesa.id, {
      descricao: despesa.descricao,
      de: despesa.status,
      para: nextStatus,
    });
    await refreshAll();
  };

  const handleDelete = async (despesa: Despesa) => {
    if (!window.confirm(`Deseja realmente excluir "${despesa.descricao}"?`)) return;
    const { error } = await supabase.from('despesas').delete().eq('id', despesa.id);
    if (error) {
      alert(`Erro ao excluir: ${error.message}`);
      return;
    }
    await registrarAuditoria('despesas', 'excluir', despesa.id, {
      descricao: despesa.descricao,
      valor: despesa.valor_liquido,
    });
    await refreshAll();
  };

  const handleOpenAnexo = async (path: string) => {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(path, 120);
    if (error || !data?.signedUrl) {
      alert('Não foi possível abrir o comprovante.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCloneNextMonth = async () => {
    if (mesSelecionado === 'todos') {
      alert('Selecione um mês específico no filtro superior antes de clonar as despesas fixas para o mês seguinte.');
      return;
    }
    const base = lista.filter((d) => d.status !== 'Cancelado');
    if (base.length === 0) {
      alert('Não há despesas fixas ativas neste mês para clonar.');
      return;
    }
    const nextMes = mesSelecionado === 12 ? 1 : mesSelecionado + 1;
    const nextAno = mesSelecionado === 12 ? anoSelecionado + 1 : anoSelecionado;

    if (
      !window.confirm(
        `Clonar ${base.length} despesa(s) fixa(s) de ${getMonthName(mesSelecionado)}/${anoSelecionado} para ${getMonthName(nextMes)}/${nextAno} com status "Solicitado"?`
      )
    ) {
      return;
    }

    setCloning(true);
    try {
      const novaData = `${nextAno}-${String(nextMes).padStart(2, '0')}-01`;
      for (const d of base) {
        const { data: inserted, error } = await supabase
          .from('despesas')
          .insert({
            tipo: 'fixa',
            data_lancamento: novaData,
            competencia_mes: nextMes,
            competencia_ano: nextAno,
            categoria_id: d.categoria_id,
            fornecedor_id: d.fornecedor_id,
            solicitante: d.solicitante,
            descricao: d.descricao,
            valor_liquido: d.valor_liquido,
            status: 'Solicitado',
            forma_pagamento_id: d.forma_pagamento_id,
            modo_rateio: d.modo_rateio,
            centro_custo_id: d.centro_custo_id,
            observacoes: d.observacoes,
          })
          .select('id')
          .single();

        if (!error && inserted && d.modo_rateio === 'personalizado') {
          const rats = despesaRateios.filter((r) => r.despesa_id === d.id);
          if (rats.length > 0) {
            await supabase.from('despesa_rateios').insert(
              rats.map((r) => ({
                despesa_id: inserted.id,
                centro_custo_id: r.centro_custo_id,
                participante_nome: r.participante_nome,
                percentual: r.percentual,
                valor_calculado: r.valor_calculado,
              }))
            );
          }
        }
      }
      await registrarAuditoria('despesas', 'clonar_mes', null, {
        quantidade: base.length,
        destino: `${nextMes}/${nextAno}`,
      });
      await refreshAll();
      alert(`Despesas clonadas para ${getMonthName(nextMes)}/${nextAno} com sucesso!`);
    } finally {
      setCloning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1E1E1E]">
            {tipo === 'fixa' ? 'Despesas Recorrentes (Fixas)' : 'Despesas Variáveis'}
          </h2>
          <p className="text-xs text-[#5A5E66]">
            {lista.length} lançamento(s) exibido(s) &bull; Total ativo:{' '}
            <strong className="text-[#1E1E1E]">{formatCurrency(totalLista)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tipo === 'fixa' && hasPerm('despesas_criar') && (
            <button
              type="button"
              disabled={cloning}
              onClick={handleCloneNextMonth}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E1E1E] bg-white border border-[#E2E8F0] rounded-md hover:border-[#1E1E1E] disabled:opacity-60"
            >
              <CopyPlus className="w-3.5 h-3.5 text-[#D94E34]" />
              {cloning ? 'Clonando...' : 'Gerar Próximo Mês'}
            </button>
          )}
          {hasPerm('despesas_criar') && (
            <button
              type="button"
              onClick={onNova}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" />
              {tipo === 'fixa' ? 'Nova Despesa Fixa' : 'Nova Despesa Variável'}
            </button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#5A5E66] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por descrição, fornecedor, solicitante..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8F9FA] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#5A5E66]" />
          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            className="px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
          >
            <option value="todos">Todos os status</option>
            <option value="Solicitado">Solicitado</option>
            <option value="Aprovado">Aprovado</option>
            <option value="Pago">Pago</option>
            <option value="Cancelado">Cancelado</option>
          </select>

          <select
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(e.target.value)}
            className="px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
          >
            <option value="todos">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Data / Mês</th>
                <th className="py-3 px-4 text-left font-semibold">Fornecedor / Categoria</th>
                <th className="py-3 px-4 text-left font-semibold">Descrição</th>
                <th className="py-3 px-4 text-left font-semibold">Rateio / Setor</th>
                <th className="py-3 px-4 text-right font-semibold">Valor</th>
                <th className="py-3 px-4 text-left font-semibold">Fluxo de Status</th>
                <th className="py-3 px-4 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {lista.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#5A5E66]">
                    Nenhuma despesa encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                lista.map((d) => {
                  const cat = catMap.get(d.categoria_id ?? '');
                  const forn = fornMap.get(d.fornecedor_id ?? '');
                  const fp = fpMap.get(d.forma_pagamento_id ?? '');
                  const cc = ccMap.get(d.centro_custo_id ?? '');
                  const qtdRateios = despesaRateios.filter((r) => r.despesa_id === d.id).length;

                  return (
                    <tr key={d.id} className="hover:bg-[#F8F9FA]/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#1E1E1E]">
                          {formatDateBR(d.data_lancamento)}
                        </div>
                        <div className="text-[11px] text-[#5A5E66]">
                          {getMonthName(d.competencia_mes)}/{d.competencia_ano}
                        </div>
                        {d.data_vencimento && (
                          <div className="text-[10px] text-[#D94E34]">
                            Venc: {formatDateBR(d.data_vencimento)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#1E1E1E]">
                          {forn?.nome ?? '—'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[#5A5E66]">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: cat?.cor ?? '#5A5E66' }}
                          />
                          <span>{cat?.nome ?? 'Sem categoria'}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-medium text-[#1E1E1E]">{d.descricao}</div>
                        <div className="text-[11px] text-[#5A5E66] mt-0.5 flex flex-wrap gap-x-2">
                          <span>Solic.: {d.solicitante}</span>
                          {fp && <span>&bull; {fp.nome}</span>}
                          {d.parcela_atual && d.parcela_total && (
                            <span className="text-[#D94E34] font-semibold">
                              &bull; Parcela {d.parcela_atual}/{d.parcela_total}
                            </span>
                          )}
                          {d.reembolso_para && (
                            <span className="text-amber-700 font-medium">
                              &bull; Reembolso: {d.reembolso_para}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {d.modo_rateio === 'padrao' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F8F9FA] border border-[#E2E8F0] text-[11px] font-medium text-[#1E1E1E]">
                            Rateio Padrão
                          </span>
                        )}
                        {d.modo_rateio === 'unico' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-[#1E1E1E]">
                            {cc?.nome ?? 'Setor Único'}
                          </span>
                        )}
                        {d.modo_rateio === 'personalizado' && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#D94E34]/10 text-[#D94E34] border border-[#D94E34]/20 text-[11px] font-semibold">
                            Diferenciado ({qtdRateios})
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-[#1E1E1E]">
                        {formatCurrency(d.valor_liquido)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusStepper
                          compact
                          status={d.status}
                          canApprove={hasPerm('despesas_aprovar')}
                          canPay={hasPerm('despesas_pagar')}
                          onAdvance={(next) => handleAdvanceStatus(d, next)}
                        />
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {d.comprovante_path && (
                            <button
                              type="button"
                              onClick={() => handleOpenAnexo(d.comprovante_path!)}
                              title="Abrir comprovante/NF"
                              className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#1E1E1E]"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {hasPerm('despesas_editar') && (
                            <button
                              type="button"
                              onClick={() => onEditar(d)}
                              title="Editar"
                              className="p-1.5 rounded hover:bg-[#F8F9FA] text-[#5A5E66] hover:text-[#1E1E1E]"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {hasPerm('despesas_excluir') && (
                            <button
                              type="button"
                              onClick={() => handleDelete(d)}
                              title="Excluir"
                              className="p-1.5 rounded hover:bg-red-50 text-[#5A5E66] hover:text-[#D94E34]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!hasPerm('despesas_editar') && !d.comprovante_path && (
                            <ExternalLink className="w-3.5 h-3.5 text-transparent" />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
