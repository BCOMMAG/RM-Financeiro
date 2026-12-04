import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, Trash2, Upload, FileText, AlertCircle } from 'lucide-react';
import { supabase, STORAGE_BUCKET } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type {
  Despesa,
  DespesaRateio,
  ModoRateio,
  StatusDespesa,
  TipoDespesa,
} from '../types/financeiro';
import { formatCurrency, MESES_PT } from '../utils/formatters';

interface DespesaModalProps {
  open: boolean;
  tipoPadrao: TipoDespesa;
  despesaEdit?: Despesa | null;
  onClose: () => void;
}

interface RateioLinhaForm {
  key: string;
  centro_custo_id: string;
  participante_nome: string;
  percentual: string;
}

export const DespesaModal: React.FC<DespesaModalProps> = ({
  open,
  tipoPadrao,
  despesaEdit,
  onClose,
}) => {
  const {
    currentUser,
    categorias,
    fornecedores,
    formasPagamento,
    centrosCusto,
    participantes,
    despesaRateios,
    hasPerm,
    canAccessCentro,
    registrarAuditoria,
    refreshAll,
  } = useFinanceiro();

  const today = new Date();
  const [tipo, setTipo] = useState<TipoDespesa>(tipoPadrao);
  const [dataLancamento, setDataLancamento] = useState(today.toISOString().slice(0, 10));
  const [dataVencimento, setDataVencimento] = useState('');
  const [competenciaMes, setCompetenciaMes] = useState(today.getMonth() + 1);
  const [competenciaAno, setCompetenciaAno] = useState(today.getFullYear());
  const [fornecedorId, setFornecedorId] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [solicitante, setSolicitante] = useState(currentUser?.nome ?? '');
  const [descricao, setDescricao] = useState('');
  const [valorLiquido, setValorLiquido] = useState('0');
  const [status, setStatus] = useState<StatusDespesa>('Solicitado');
  const [formaPagamentoId, setFormaPagamentoId] = useState('');
  const [modoRateio, setModoRateio] = useState<ModoRateio>('padrao');
  const [centroCustoId, setCentroCustoId] = useState('');
  const [parcelaAtual, setParcelaAtual] = useState('');
  const [parcelaTotal, setParcelaTotal] = useState('');
  const [reembolsoPara, setReembolsoPara] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [comprovantePath, setComprovantePath] = useState<string | null>(null);
  const [comprovanteFile, setComprovanteFile] = useState<File | null>(null);
  const [rateioLinhas, setRateioLinhas] = useState<RateioLinhaForm[]>([]);

  // Novo fornecedor rapido inline
  const [showQuickForn, setShowQuickForn] = useState(false);
  const [quickFornNome, setQuickFornNome] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const centroGeral = useMemo(
    () => centrosCusto.find((c) => c.is_geral_rateio),
    [centrosCusto]
  );

  const centrosEspecificos = useMemo(
    () =>
      centrosCusto.filter(
        (c) => !c.is_geral_rateio && c.ativo && canAccessCentro(c.id)
      ),
    [centrosCusto, canAccessCentro]
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setComprovanteFile(null);
    setShowQuickForn(false);

    if (despesaEdit) {
      setTipo(despesaEdit.tipo);
      setDataLancamento(despesaEdit.data_lancamento);
      setDataVencimento(despesaEdit.data_vencimento ?? '');
      setCompetenciaMes(despesaEdit.competencia_mes);
      setCompetenciaAno(despesaEdit.competencia_ano);
      setFornecedorId(despesaEdit.fornecedor_id ?? '');
      setCategoriaId(despesaEdit.categoria_id ?? '');
      setSolicitante(despesaEdit.solicitante);
      setDescricao(despesaEdit.descricao);
      setValorLiquido(String(despesaEdit.valor_liquido ?? 0));
      setStatus(despesaEdit.status);
      setFormaPagamentoId(despesaEdit.forma_pagamento_id ?? '');
      setModoRateio(despesaEdit.modo_rateio);
      setCentroCustoId(despesaEdit.centro_custo_id ?? '');
      setParcelaAtual(despesaEdit.parcela_atual ? String(despesaEdit.parcela_atual) : '');
      setParcelaTotal(despesaEdit.parcela_total ? String(despesaEdit.parcela_total) : '');
      setReembolsoPara(despesaEdit.reembolso_para ?? '');
      setObservacoes(despesaEdit.observacoes ?? '');
      setComprovantePath(despesaEdit.comprovante_path ?? null);

      const existingRat = despesaRateios
        .filter((r) => r.despesa_id === despesaEdit.id)
        .map((r: DespesaRateio) => ({
          key: r.id,
          centro_custo_id: r.centro_custo_id ?? '',
          participante_nome: r.participante_nome ?? '',
          percentual: String(r.percentual),
        }));
      setRateioLinhas(existingRat);
    } else {
      const now = new Date();
      setTipo(tipoPadrao);
      setDataLancamento(now.toISOString().slice(0, 10));
      setDataVencimento('');
      setCompetenciaMes(now.getMonth() + 1);
      setCompetenciaAno(now.getFullYear());
      setFornecedorId('');
      setCategoriaId(categorias.find((c) => c.ativo)?.id ?? '');
      setSolicitante(currentUser?.nome ?? '');
      setDescricao('');
      setValorLiquido('');
      setStatus('Solicitado');
      setFormaPagamentoId(formasPagamento.find((f) => f.ativo)?.id ?? '');

      const restritoASetor =
        currentUser &&
        currentUser.nivel !== 'master_admin' &&
        currentUser.nivel !== 'gerente' &&
        currentUser.setores_permitidos.length > 0;

      if (restritoASetor) {
        setModoRateio('unico');
        setCentroCustoId(currentUser.setores_permitidos[0] ?? '');
      } else {
        setModoRateio('padrao');
        setCentroCustoId(centroGeral?.id ?? '');
      }

      setParcelaAtual('');
      setParcelaTotal('');
      setReembolsoPara('');
      setObservacoes('');
      setComprovantePath(null);
      setRateioLinhas([
        {
          key: crypto.randomUUID(),
          centro_custo_id: centrosEspecificos[0]?.id ?? '',
          participante_nome: '',
          percentual: '50',
        },
        {
          key: crypto.randomUUID(),
          centro_custo_id: centrosEspecificos[1]?.id ?? centrosEspecificos[0]?.id ?? '',
          participante_nome: '',
          percentual: '50',
        },
      ]);
    }
  }, [
    open,
    despesaEdit,
    tipoPadrao,
    categorias,
    formasPagamento,
    centroGeral,
    centrosEspecificos,
    currentUser,
    despesaRateios,
  ]);

  if (!open) return null;

  const valorNum = Number(String(valorLiquido).replace(',', '.')) || 0;

  const somaRateio = rateioLinhas.reduce(
    (acc, l) => acc + (Number(String(l.percentual).replace(',', '.')) || 0),
    0
  );

  const handleFornecedorChange = (id: string) => {
    setFornecedorId(id);
    const f = fornecedores.find((x) => x.id === id);
    if (f?.categoria_id) {
      setCategoriaId(f.categoria_id);
    }
  };

  const handleQuickCreateFornecedor = async () => {
    if (!quickFornNome.trim()) return;
    const { data, error } = await supabase
      .from('fornecedores')
      .insert({
        nome: quickFornNome.trim(),
        categoria_id: categoriaId || null,
        ativo: true,
      })
      .select()
      .single();

    if (error) {
      setErrorMsg(`Erro ao criar fornecedor: ${error.message}`);
      return;
    }
    await registrarAuditoria('fornecedores', 'criar', data.id, { nome: data.nome });
    await refreshAll();
    setFornecedorId(data.id);
    setQuickFornNome('');
    setShowQuickForn(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!descricao.trim()) {
      setErrorMsg('Informe a descrição da despesa.');
      return;
    }
    if (valorNum < 0) {
      setErrorMsg('O valor não pode ser negativo.');
      return;
    }
    if (modoRateio === 'unico' && !centroCustoId) {
      setErrorMsg('Selecione o centro de custo para o rateio único.');
      return;
    }
    if (modoRateio === 'personalizado') {
      if (rateioLinhas.length === 0) {
        setErrorMsg('Adicione ao menos uma linha no rateio diferenciado.');
        return;
      }
      if (Math.abs(somaRateio - 100) > 0.05) {
        setErrorMsg(
          `A soma dos percentuais do rateio diferenciado deve ser 100% (atual: ${somaRateio.toFixed(2)}%).`
        );
        return;
      }
    }

    setSaving(true);
    try {
      let uploadedPath = comprovantePath;
      if (comprovanteFile) {
        const ext = comprovanteFile.name.split('.').pop() || 'pdf';
        const fileName = `${competenciaAno}/${competenciaMes}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(fileName, comprovanteFile, { upsert: true });
        if (upErr) {
          throw new Error(`Falha ao enviar anexo: ${upErr.message}`);
        }
        uploadedPath = fileName;
      }

      const payload = {
        tipo,
        data_lancamento: dataLancamento,
        data_vencimento: dataVencimento || null,
        data_pagamento:
          status === 'Pago'
            ? despesaEdit?.data_pagamento || new Date().toISOString().slice(0, 10)
            : null,
        competencia_mes: competenciaMes,
        competencia_ano: competenciaAno,
        categoria_id: categoriaId || null,
        fornecedor_id: fornecedorId || null,
        solicitante: solicitante.trim() || currentUser?.nome || 'Sistema',
        descricao: descricao.trim(),
        valor_liquido: valorNum,
        status,
        forma_pagamento_id: formaPagamentoId || null,
        modo_rateio: modoRateio,
        centro_custo_id:
          modoRateio === 'padrao'
            ? centroGeral?.id ?? null
            : modoRateio === 'unico'
              ? centroCustoId || null
              : null,
        parcela_atual: parcelaAtual ? Number(parcelaAtual) : null,
        parcela_total: parcelaTotal ? Number(parcelaTotal) : null,
        reembolso_para: reembolsoPara.trim() || null,
        observacoes: observacoes.trim() || null,
        comprovante_path: uploadedPath,
        updated_by: currentUser?.auth_user_id ?? null,
        ...(despesaEdit ? {} : { created_by: currentUser?.auth_user_id ?? null }),
      };

      let targetId = despesaEdit?.id;

      if (despesaEdit) {
        const { error } = await supabase
          .from('despesas')
          .update(payload)
          .eq('id', despesaEdit.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('despesas')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        targetId = data.id;
      }

      if (targetId) {
        await supabase.from('despesa_rateios').delete().eq('despesa_id', targetId);
        if (modoRateio === 'personalizado') {
          const rows = rateioLinhas.map((l) => {
            const pct = Number(String(l.percentual).replace(',', '.')) || 0;
            return {
              despesa_id: targetId,
              centro_custo_id: l.centro_custo_id || null,
              participante_nome: l.participante_nome.trim() || null,
              percentual: pct,
              valor_calculado: Number(((valorNum * pct) / 100).toFixed(2)),
            };
          });
          const { error: ratErr } = await supabase.from('despesa_rateios').insert(rows);
          if (ratErr) throw ratErr;
        }
      }

      await registrarAuditoria(
        'despesas',
        despesaEdit ? 'editar' : 'criar',
        targetId,
        {
          descricao: payload.descricao,
          valor: payload.valor_liquido,
          modo_rateio: payload.modo_rateio,
          status: payload.status,
        }
      );

      await refreshAll();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar despesa.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-lg w-full max-w-3xl shadow-xl my-8 overflow-hidden">
        <div className="bg-[#1E1E1E] text-white px-6 py-4 flex items-center justify-between border-b-2 border-[#D94E34]">
          <div>
            <h2 className="text-base font-semibold text-white">
              {despesaEdit ? 'Editar Despesa' : 'Nova Despesa'}
            </h2>
            <p className="text-xs text-slate-300">
              {tipo === 'fixa' ? 'Despesa Recorrente (Fixa)' : 'Despesa Variável'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D94E34]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Tipo e Competencia */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoDespesa)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                <option value="fixa">Recorrente (Fixa)</option>
                <option value="variavel">Variável</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Data Lançamento</label>
              <input
                type="date"
                value={dataLancamento}
                onChange={(e) => {
                  const v = e.target.value;
                  setDataLancamento(v);
                  if (v) {
                    const [y, m] = v.split('-').map(Number);
                    if (y && m) {
                      setCompetenciaAno(y);
                      setCompetenciaMes(m);
                    }
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Mês Referência</label>
              <select
                value={competenciaMes}
                onChange={(e) => setCompetenciaMes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                {MESES_PT.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Ano</label>
              <input
                type="number"
                min={2020}
                max={2050}
                value={competenciaAno}
                onChange={(e) => setCompetenciaAno(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              />
            </div>
          </div>

          {/* Fornecedor + Categoria */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#1E1E1E]">Fornecedor</label>
                {hasPerm('fornecedores_gerenciar') && (
                  <button
                    type="button"
                    onClick={() => setShowQuickForn(!showQuickForn)}
                    className="text-[11px] font-semibold text-[#D94E34] hover:underline"
                  >
                    {showQuickForn ? 'Cancelar' : '+ Novo fornecedor rápido'}
                  </button>
                )}
              </div>
              {showQuickForn ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickFornNome}
                    onChange={(e) => setQuickFornNome(e.target.value)}
                    placeholder="Nome do fornecedor..."
                    className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateFornecedor}
                    className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129]"
                  >
                    Salvar
                  </button>
                </div>
              ) : (
                <select
                  value={fornecedorId}
                  onChange={(e) => handleFornecedorChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
                >
                  <option value="">Selecione um fornecedor...</option>
                  {fornecedores
                    .filter((f) => f.ativo || f.id === fornecedorId)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome}
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Categoria</label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                <option value="">Selecione...</option>
                {categorias
                  .filter((c) => c.ativo || c.id === categoriaId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Descricao e Solicitante */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Descrição *</label>
              <input
                type="text"
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: Locação de Aparelhos Telefônicos (NF 123)"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Solicitante</label>
              <input
                type="text"
                value={solicitante}
                onChange={(e) => setSolicitante(e.target.value)}
                placeholder="Ex.: Maiara / Diretoria"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              />
            </div>
          </div>

          {/* Valor, Forma Pgto, Status, Vencimento */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Valor Líquido (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={valorLiquido}
                onChange={(e) => setValorLiquido(e.target.value)}
                placeholder="0,00"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34] font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Forma de Pagamento
              </label>
              <select
                value={formaPagamentoId}
                onChange={(e) => setFormaPagamentoId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                <option value="">Selecione...</option>
                {formasPagamento
                  .filter((f) => f.ativo || f.id === formaPagamentoId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusDespesa)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                <option value="Solicitado">Solicitado</option>
                {(hasPerm('despesas_aprovar') || status === 'Aprovado') && (
                  <option value="Aprovado">Aprovado</option>
                )}
                {(hasPerm('despesas_pagar') || status === 'Pago') && (
                  <option value="Pago">Pago</option>
                )}
                {(hasPerm('despesas_aprovar') || hasPerm('despesas_editar')) && (
                  <option value="Cancelado">Cancelado</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Vencimento</label>
              <input
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              />
            </div>
          </div>

          {/* Configuracao de Rateio */}
          <div className="p-4 rounded-lg bg-[#F8F9FA] border border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#1E1E1E]">
                Configuração de Rateio &amp; Centro de Custo
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setModoRateio('padrao')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                    modoRateio === 'padrao'
                      ? 'bg-[#D94E34] text-white border-[#D94E34]'
                      : 'bg-white text-[#5A5E66] border-[#E2E8F0] hover:text-[#1E1E1E]'
                  }`}
                >
                  Rateio Padrão
                </button>
                <button
                  type="button"
                  onClick={() => setModoRateio('unico')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                    modoRateio === 'unico'
                      ? 'bg-[#D94E34] text-white border-[#D94E34]'
                      : 'bg-white text-[#5A5E66] border-[#E2E8F0] hover:text-[#1E1E1E]'
                  }`}
                >
                  Setor Único (100%)
                </button>
                {hasPerm('rateio_personalizado') && (
                  <button
                    type="button"
                    onClick={() => setModoRateio('personalizado')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                      modoRateio === 'personalizado'
                        ? 'bg-[#D94E34] text-white border-[#D94E34]'
                        : 'bg-white text-[#5A5E66] border-[#E2E8F0] hover:text-[#1E1E1E]'
                    }`}
                  >
                    Rateio Diferenciado
                  </button>
                )}
              </div>
            </div>

            {modoRateio === 'padrao' && (
              <p className="text-xs text-[#5A5E66]">
                Esta despesa será distribuída automaticamente entre os setores conforme o{' '}
                <strong className="text-[#1E1E1E]">Rateio Padrão</strong> vigente na aba Rateio &amp;
                Centros.
              </p>
            )}

            {modoRateio === 'unico' && (
              <div>
                <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                  Centro de Custo / Setor Responsável
                </label>
                <select
                  value={centroCustoId}
                  onChange={(e) => setCentroCustoId(e.target.value)}
                  className="w-full md:w-1/2 px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
                >
                  <option value="">Selecione o setor...</option>
                  {centrosEspecificos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {modoRateio === 'personalizado' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5A5E66]">
                    Divida por setor e/ou pessoa participante (soma deve fechar em 100%):
                  </span>
                  <span
                    className={`font-bold ${
                      Math.abs(somaRateio - 100) <= 0.05 ? 'text-emerald-700' : 'text-[#D94E34]'
                    }`}
                  >
                    Total: {somaRateio.toFixed(2)}%
                  </span>
                </div>

                {rateioLinhas.map((linha) => {
                  const pct = Number(String(linha.percentual).replace(',', '.')) || 0;
                  const valParte = (valorNum * pct) / 100;
                  return (
                    <div
                      key={linha.key}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-white p-2 rounded-md border border-[#E2E8F0]"
                    >
                      <div className="md:col-span-4">
                        <select
                          value={linha.centro_custo_id}
                          onChange={(e) =>
                            setRateioLinhas((prev) =>
                              prev.map((x) =>
                                x.key === linha.key ? { ...x, centro_custo_id: e.target.value } : x
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-white"
                        >
                          <option value="">(Opcional) Setor...</option>
                          {centrosCusto
                            .filter((c) => !c.is_geral_rateio && c.ativo)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="md:col-span-4">
                        <input
                          type="text"
                          list="participantes-datalist"
                          value={linha.participante_nome}
                          onChange={(e) =>
                            setRateioLinhas((prev) =>
                              prev.map((x) =>
                                x.key === linha.key
                                  ? { ...x, participante_nome: e.target.value }
                                  : x
                              )
                            )
                          }
                          placeholder="(Opcional) Pessoa participante"
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max="100"
                            value={linha.percentual}
                            onChange={(e) =>
                              setRateioLinhas((prev) =>
                                prev.map((x) =>
                                  x.key === linha.key ? { ...x, percentual: e.target.value } : x
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 pr-6 text-xs border border-[#E2E8F0] rounded-md font-semibold"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#5A5E66]">
                            %
                          </span>
                        </div>
                      </div>

                      <div className="md:col-span-2 flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-[#1E1E1E]">
                          {formatCurrency(valParte)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRateioLinhas((prev) => prev.filter((x) => x.key !== linha.key))
                          }
                          className="p-1 text-[#5A5E66] hover:text-[#D94E34]"
                          title="Remover linha"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                <datalist id="participantes-datalist">
                  {participantes
                    .filter((p) => p.ativo)
                    .map((p) => (
                      <option key={p.id} value={p.nome} />
                    ))}
                </datalist>

                <button
                  type="button"
                  onClick={() =>
                    setRateioLinhas((prev) => [
                      ...prev,
                      {
                        key: crypto.randomUUID(),
                        centro_custo_id: '',
                        participante_nome: '',
                        percentual: '0',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E34] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar divisão de rateio
                </button>
              </div>
            )}
          </div>

          {/* Situacoes atipicas e anexo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Parcela Nº</label>
                <input
                  type="number"
                  min={1}
                  value={parcelaAtual}
                  onChange={(e) => setParcelaAtual(e.target.value)}
                  placeholder="Ex: 1"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">De Total</label>
                <input
                  type="number"
                  min={1}
                  value={parcelaTotal}
                  onChange={(e) => setParcelaTotal(e.target.value)}
                  placeholder="Ex: 3"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Reembolso para (se aplicável)
              </label>
              <input
                type="text"
                list="participantes-datalist"
                value={reembolsoPara}
                onChange={(e) => setReembolsoPara(e.target.value)}
                placeholder="Nome de sócio/colaborador"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Comprovante / NF
              </label>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-[#CBD5E1] rounded-md cursor-pointer hover:border-[#D94E34] bg-[#F8F9FA]">
                <Upload className="w-4 h-4 text-[#D94E34] shrink-0" />
                <span className="truncate text-[#5A5E66]">
                  {comprovanteFile
                    ? comprovanteFile.name
                    : comprovantePath
                      ? 'Anexo salvo (clique para trocar)'
                      : 'Anexar PDF ou imagem'}
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => setComprovanteFile(e.target.files?.[0] ?? null)}
                />
              </label>
              {comprovantePath && !comprovanteFile && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700">
                  <FileText className="w-3 h-3" /> Comprovante vinculado
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Observações</label>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Detalhes adicionais, número de NF, justificativa de gasto atípico..."
              className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md resize-none focus:outline-none focus:border-[#D94E34]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-[#5A5E66] bg-white border border-[#E2E8F0] rounded-md hover:text-[#1E1E1E]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#D94E34] hover:bg-[#C24129] disabled:opacity-60 rounded-md transition-colors"
            >
              {saving ? 'Salvando...' : despesaEdit ? 'Salvar Alterações' : 'Lançar Despesa'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
