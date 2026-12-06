import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Plus, Trash2, Upload, FileText, AlertCircle, Clock, RotateCcw } from 'lucide-react';
import { supabase, STORAGE_BUCKET } from '../lib/supabase';
import { useFinanceiro } from '../context/FinanceiroContext';
import type {
  Despesa,
  DespesaRateio,
  HistoricoMovimento,
  ModoRateio,
  StatusDespesa,
  TipoDespesa,
} from '../types/financeiro';
import {
  formatCurrency,
  formatDateTimeBR,
  MESES_PT,
  parseCurrencyInput,
} from '../utils/formatters';
import { sincronizarNotificacoesDespesa } from '../utils/notificacoes';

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
    usuarios,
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
  const [solicitante, setSolicitante] = useState('');
  const [solicitanteUsuarioId, setSolicitanteUsuarioId] = useState('');
  const [aprovadorUsuarioId, setAprovadorUsuarioId] = useState('');
  const [pagadorUsuarioId, setPagadorUsuarioId] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valorLiquido, setValorLiquido] = useState('0');
  const [status, setStatus] = useState<StatusDespesa>('Solicitado');
  const [motivoDevolucao, setMotivoDevolucao] = useState('');
  const [formaPagamentoId, setFormaPagamentoId] = useState('');
  const [modoRateio, setModoRateio] = useState<ModoRateio>('padrao');
  const [centroCustoId, setCentroCustoId] = useState('');
  const [parcelaAtual, setParcelaAtual] = useState('');
  const [parcelaTotal, setParcelaTotal] = useState('');
  const [reembolsoPara, setReembolsoPara] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [comprovantePath, setComprovantePath] = useState<string | null>(null);
  const [comprovanteFile, setComprovanteFile] = useState<File | null>(null);
  const [comprovantePgtoPath, setComprovantePgtoPath] = useState<string | null>(null);
  const [comprovantePgtoFile, setComprovantePgtoFile] = useState<File | null>(null);
  const [rateioLinhas, setRateioLinhas] = useState<RateioLinhaForm[]>([]);

  // Cadastros rapidos inline
  const [showQuickForn, setShowQuickForn] = useState(false);
  const [quickFornNome, setQuickFornNome] = useState('');
  const [showQuickCat, setShowQuickCat] = useState(false);
  const [quickCatNome, setQuickCatNome] = useState('');
  const [showQuickSolic, setShowQuickSolic] = useState(false);
  const [quickSolicNome, setQuickSolicNome] = useState('');
  const [showQuickForma, setShowQuickForma] = useState(false);
  const [quickFormaNome, setQuickFormaNome] = useState('');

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

  const usuariosAtivosVisiveis = useMemo(
    () => usuarios.filter((u) => u.ativo && !u.oculto),
    [usuarios]
  );

  // Lista unificada de opcoes de solicitantes (participantes + usuarios ativos)
  const solicitantesOpcoes = useMemo(() => {
    const map = new Map<string, { nome: string; usuarioId: string | null }>();
    for (const p of participantes.filter((x) => x.ativo)) {
      map.set(p.nome.toLowerCase(), { nome: p.nome, usuarioId: p.usuario_id });
    }
    for (const u of usuariosAtivosVisiveis) {
      if (!map.has(u.nome.toLowerCase())) {
        map.set(u.nome.toLowerCase(), { nome: u.nome, usuarioId: u.id });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [participantes, usuariosAtivosVisiveis]);

  // Ref com snapshot atualizado do contexto para inicializar o formulario apenas ao abrir
  const initDataRef = useRef({
    tipoPadrao,
    despesaEdit,
    categorias,
    formasPagamento,
    centroGeral,
    centrosCusto,
    centrosEspecificos,
    currentUser,
    despesaRateios,
  });
  initDataRef.current = {
    tipoPadrao,
    despesaEdit,
    categorias,
    formasPagamento,
    centroGeral,
    centrosCusto,
    centrosEspecificos,
    currentUser,
    despesaRateios,
  };

  useEffect(() => {
    if (!open) return;

    const {
      tipoPadrao: tPadrao,
      despesaEdit: editItem,
      categorias: cats,
      formasPagamento: fps,
      centroGeral: cGeral,
      centrosCusto: ccs,
      centrosEspecificos: cEspecs,
      currentUser: curUser,
      despesaRateios: dRats,
    } = initDataRef.current;

    setErrorMsg(null);
    setComprovanteFile(null);
    setComprovantePgtoFile(null);
    setShowQuickForn(false);
    setShowQuickCat(false);
    setShowQuickSolic(false);
    setShowQuickForma(false);

    if (editItem) {
      setTipo(editItem.tipo);
      setDataLancamento(editItem.data_lancamento);
      setDataVencimento(editItem.data_vencimento ?? '');
      setCompetenciaMes(editItem.competencia_mes);
      setCompetenciaAno(editItem.competencia_ano);
      setFornecedorId(editItem.fornecedor_id ?? '');
      setCategoriaId(editItem.categoria_id ?? '');
      setSolicitante(editItem.solicitante);
      setSolicitanteUsuarioId(editItem.solicitante_usuario_id ?? '');
      setAprovadorUsuarioId(editItem.aprovador_usuario_id ?? '');
      setPagadorUsuarioId(editItem.pagador_usuario_id ?? '');
      setDescricao(editItem.descricao);
      setValorLiquido(String(editItem.valor_liquido ?? 0).replace('.', ','));
      setStatus(editItem.status);
      setMotivoDevolucao(editItem.motivo_devolucao ?? '');
      setFormaPagamentoId(editItem.forma_pagamento_id ?? '');
      setModoRateio(editItem.modo_rateio);
      setCentroCustoId(editItem.centro_custo_id ?? '');
      setParcelaAtual(editItem.parcela_atual ? String(editItem.parcela_atual) : '');
      setParcelaTotal(editItem.parcela_total ? String(editItem.parcela_total) : '');
      setReembolsoPara(editItem.reembolso_para ?? '');
      setObservacoes(editItem.observacoes ?? '');
      setComprovantePath(editItem.comprovante_path ?? null);
      setComprovantePgtoPath(editItem.comprovante_pagamento_path ?? null);

      const existingRat = dRats
        .filter((r) => r.despesa_id === editItem.id)
        .map((r: DespesaRateio) => ({
          key: r.id,
          centro_custo_id: r.centro_custo_id ?? '',
          participante_nome: r.participante_nome ?? '',
          percentual: String(r.percentual),
        }));
      setRateioLinhas(
        existingRat.length > 0
          ? existingRat
          : [
              {
                key: crypto.randomUUID(),
                centro_custo_id: cEspecs[0]?.id ?? '',
                participante_nome: '',
                percentual: '50',
              },
              {
                key: crypto.randomUUID(),
                centro_custo_id: cEspecs[1]?.id ?? cEspecs[0]?.id ?? '',
                participante_nome: '',
                percentual: '50',
              },
            ]
      );
    } else {
      const now = new Date();
      setTipo(tPadrao);
      setDataLancamento(now.toISOString().slice(0, 10));
      setDataVencimento('');
      setCompetenciaMes(now.getMonth() + 1);
      setCompetenciaAno(now.getFullYear());
      setFornecedorId('');
      setCategoriaId(cats.find((c) => c.ativo)?.id ?? '');
      setSolicitante(curUser?.oculto ? 'Diretoria' : curUser?.nome ?? '');
      setSolicitanteUsuarioId(curUser?.oculto ? '' : curUser?.id ?? '');
      setDescricao('');
      setValorLiquido('');
      setStatus('Solicitado');
      setMotivoDevolucao('');
      setFormaPagamentoId(fps.find((f) => f.ativo)?.id ?? '');

      const restritoASetor =
        curUser &&
        curUser.nivel !== 'master_admin' &&
        curUser.nivel !== 'gerente' &&
        curUser.setores_permitidos.length > 0;

      if (restritoASetor) {
        const ccId = curUser.setores_permitidos[0] ?? '';
        const cc = ccs.find((x) => x.id === ccId);
        setModoRateio('unico');
        setCentroCustoId(ccId);
        setAprovadorUsuarioId(cc?.aprovador_padrao_id ?? cc?.triagem_usuario_id ?? '');
        setPagadorUsuarioId(cc?.pagador_padrao_id ?? '');
      } else {
        setModoRateio('padrao');
        setCentroCustoId(cGeral?.id ?? '');
        setAprovadorUsuarioId(
          cGeral?.aprovador_padrao_id ?? cGeral?.triagem_usuario_id ?? ''
        );
        setPagadorUsuarioId(cGeral?.pagador_padrao_id ?? '');
      }

      setParcelaAtual('');
      setParcelaTotal('');
      setReembolsoPara('');
      setObservacoes('');
      setComprovantePath(null);
      setComprovantePgtoPath(null);
      setRateioLinhas([
        {
          key: crypto.randomUUID(),
          centro_custo_id: cEspecs[0]?.id ?? '',
          participante_nome: '',
          percentual: '50',
        },
        {
          key: crypto.randomUUID(),
          centro_custo_id: cEspecs[1]?.id ?? cEspecs[0]?.id ?? '',
          participante_nome: '',
          percentual: '50',
        },
      ]);
    }
  }, [open, despesaEdit?.id]);

  if (!open) return null;

  const valorNum = parseCurrencyInput(valorLiquido);
  const somaRateio = rateioLinhas.reduce(
    (acc, l) => acc + (Number(String(l.percentual).replace(',', '.')) || 0),
    0
  );

  const handleFornecedorChange = (id: string) => {
    setFornecedorId(id);
    const f = fornecedores.find((x) => x.id === id);
    if (f?.categoria_id) setCategoriaId(f.categoria_id);
  };

  const handleCentroChange = (id: string) => {
    setCentroCustoId(id);
    const cc = centrosCusto.find((x) => x.id === id);
    if (cc && !despesaEdit) {
      setAprovadorUsuarioId(cc.aprovador_padrao_id ?? cc.triagem_usuario_id ?? '');
      setPagadorUsuarioId(cc.pagador_padrao_id ?? '');
    }
  };

  const handleSolicitanteSelect = (nomeVal: string) => {
    setSolicitante(nomeVal);
    const opt = solicitantesOpcoes.find(
      (o) => o.nome.toLowerCase() === nomeVal.toLowerCase()
    );
    setSolicitanteUsuarioId(opt?.usuarioId ?? '');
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
    if (error) return setErrorMsg(`Erro ao criar fornecedor: ${error.message}`);
    await registrarAuditoria('fornecedores', 'criar', data.id, { nome: data.nome });
    await refreshAll();
    setFornecedorId(data.id);
    setQuickFornNome('');
    setShowQuickForn(false);
  };

  const handleQuickCreateCategoria = async () => {
    if (!quickCatNome.trim()) return;
    const { data, error } = await supabase
      .from('categorias')
      .insert({
        nome: quickCatNome.trim(),
        cor: '#D94E34',
        ordem: categorias.length + 1,
        ativo: true,
      })
      .select()
      .single();
    if (error) return setErrorMsg(`Erro ao criar categoria: ${error.message}`);
    await registrarAuditoria('categorias', 'criar', data.id, { nome: data.nome });
    await refreshAll();
    setCategoriaId(data.id);
    setQuickCatNome('');
    setShowQuickCat(false);
  };

  const handleQuickCreateSolicitante = async () => {
    if (!quickSolicNome.trim()) return;
    const { data, error } = await supabase
      .from('participantes')
      .insert({
        nome: quickSolicNome.trim(),
        ativo: true,
      })
      .select()
      .single();
    if (error) return setErrorMsg(`Erro ao cadastrar solicitante: ${error.message}`);
    await registrarAuditoria('participantes', 'criar', data.id, { nome: data.nome });
    await refreshAll();
    setSolicitante(data.nome);
    setSolicitanteUsuarioId('');
    setQuickSolicNome('');
    setShowQuickSolic(false);
  };

  const handleQuickCreateForma = async () => {
    if (!quickFormaNome.trim()) return;
    const { data, error } = await supabase
      .from('formas_pagamento')
      .insert({
        nome: quickFormaNome.trim(),
        ordem: formasPagamento.length + 1,
        ativo: true,
      })
      .select()
      .single();
    if (error) return setErrorMsg(`Erro ao criar forma de pagamento: ${error.message}`);
    await registrarAuditoria('formas_pagamento', 'criar', data.id, { nome: data.nome });
    await refreshAll();
    setFormaPagamentoId(data.id);
    setQuickFormaNome('');
    setShowQuickForma(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!descricao.trim()) return setErrorMsg('Informe a descrição da despesa.');
    if (valorNum < 0) return setErrorMsg('O valor não pode ser negativo.');
    if (status === 'Devolvido' && !motivoDevolucao.trim()) {
      return setErrorMsg('Informe o motivo da devolução para o solicitante corrigir.');
    }
    if (modoRateio === 'unico' && !centroCustoId) {
      return setErrorMsg('Selecione o centro de custo para o rateio único.');
    }
    if (modoRateio === 'personalizado') {
      if (rateioLinhas.length === 0) {
        return setErrorMsg('Adicione ao menos uma linha no rateio diferenciado.');
      }
      if (Math.abs(somaRateio - 100) > 0.05) {
        return setErrorMsg(
          `A soma dos percentuais do rateio diferenciado deve ser 100% (atual: ${somaRateio.toFixed(2)}%).`
        );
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
        if (upErr) throw new Error(`Falha ao enviar anexo: ${upErr.message}`);
        uploadedPath = fileName;
      }

      let uploadedPgtoPath = comprovantePgtoPath;
      if (comprovantePgtoFile) {
        const ext = comprovantePgtoFile.name.split('.').pop() || 'pdf';
        const fileName = `${competenciaAno}/${competenciaMes}/pgto_${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(fileName, comprovantePgtoFile, { upsert: true });
        if (upErr) throw new Error(`Falha ao enviar comprovante de pagamento: ${upErr.message}`);
        uploadedPgtoPath = fileName;
      }

      const historicoAtual: HistoricoMovimento[] = Array.isArray(
        despesaEdit?.historico_movimentacao
      )
        ? [...despesaEdit.historico_movimentacao]
        : [];

      const atorNome = currentUser?.oculto ? 'Sistema' : currentUser?.nome || 'Sistema';
      if (!despesaEdit) {
        historicoAtual.push({
          data: new Date().toISOString(),
          ator: atorNome,
          acao: 'Solicitação criada',
          detalhe: `${formatCurrency(valorNum)} (${status})`,
        });
      } else if (despesaEdit.status !== status) {
        historicoAtual.push({
          data: new Date().toISOString(),
          ator: atorNome,
          acao: `Status alterado: ${despesaEdit.status} → ${status}`,
          detalhe: status === 'Devolvido' ? motivoDevolucao.trim() : undefined,
        });
      } else if (
        despesaEdit.aprovador_usuario_id !== (aprovadorUsuarioId || null) ||
        despesaEdit.pagador_usuario_id !== (pagadorUsuarioId || null)
      ) {
        historicoAtual.push({
          data: new Date().toISOString(),
          ator: atorNome,
          acao: 'Responsável redirecionado',
        });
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
        solicitante: solicitante.trim() || atorNome,
        solicitante_usuario_id: solicitanteUsuarioId || null,
        aprovador_usuario_id: aprovadorUsuarioId || null,
        pagador_usuario_id: pagadorUsuarioId || null,
        descricao: descricao.trim(),
        valor_liquido: valorNum,
        status,
        motivo_devolucao: status === 'Devolvido' ? motivoDevolucao.trim() : null,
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
        comprovante_pagamento_path: uploadedPgtoPath,
        historico_movimentacao: historicoAtual,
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

        const isRedir = Boolean(
          despesaEdit &&
            (despesaEdit.aprovador_usuario_id !== payload.aprovador_usuario_id ||
              despesaEdit.pagador_usuario_id !== payload.pagador_usuario_id)
        );
        if (!despesaEdit || despesaEdit.status !== status || isRedir) {
          await sincronizarNotificacoesDespesa({
            despesa: {
              id: targetId,
              descricao: payload.descricao,
              valor_liquido: payload.valor_liquido,
              status: payload.status,
              centro_custo_id: payload.centro_custo_id,
              solicitante: payload.solicitante,
              solicitante_usuario_id: payload.solicitante_usuario_id,
              aprovador_usuario_id: payload.aprovador_usuario_id,
              pagador_usuario_id: payload.pagador_usuario_id,
              motivo_devolucao: payload.motivo_devolucao,
            },
            remetenteId: currentUser?.id ?? null,
            centrosCusto,
            usuarios,
            isRedirecionamento: isRedir,
          });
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
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar despesa.');
    } finally {
      setSaving(false);
    }
  };

  const canQuickCat = hasPerm('categorias_criar') || hasPerm('configuracoes_editar');
  const canQuickSolic = hasPerm('solicitantes_criar') || hasPerm('configuracoes_editar');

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
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#1E1E1E]">Categoria</label>
                {canQuickCat && (
                  <button
                    type="button"
                    onClick={() => setShowQuickCat(!showQuickCat)}
                    className="text-[11px] font-semibold text-[#D94E34] hover:underline"
                  >
                    {showQuickCat ? 'Cancelar' : '+ Nova categoria rápida'}
                  </button>
                )}
              </div>
              {showQuickCat ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickCatNome}
                    onChange={(e) => setQuickCatNome(e.target.value)}
                    placeholder="Nome da categoria..."
                    className="flex-1 px-3 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateCategoria}
                    className="px-3 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md hover:bg-[#C24129]"
                  >
                    Salvar
                  </button>
                </div>
              ) : (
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
              )}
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
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#1E1E1E]">Solicitante</label>
                {canQuickSolic && (
                  <button
                    type="button"
                    onClick={() => setShowQuickSolic(!showQuickSolic)}
                    className="text-[11px] font-semibold text-[#D94E34] hover:underline"
                  >
                    {showQuickSolic ? 'Cancelar' : '+ Novo solicitante'}
                  </button>
                )}
              </div>
              {showQuickSolic ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={quickSolicNome}
                    onChange={(e) => setQuickSolicNome(e.target.value)}
                    placeholder="Nome..."
                    className="flex-1 px-2.5 py-2 text-sm border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#D94E34]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateSolicitante}
                    className="px-2.5 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md"
                  >
                    OK
                  </button>
                </div>
              ) : (
                <select
                  value={solicitante}
                  onChange={(e) => handleSolicitanteSelect(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
                >
                  <option value="">Selecione...</option>
                  {solicitante &&
                    !solicitantesOpcoes.some(
                      (o) => o.nome.toLowerCase() === solicitante.toLowerCase()
                    ) && <option value={solicitante}>{solicitante}</option>}
                  {solicitantesOpcoes.map((o) => (
                    <option key={o.nome} value={o.nome}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Valor, Forma Pgto, Status, Vencimento */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Valor Líquido (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={valorLiquido}
                onChange={(e) => setValorLiquido(e.target.value)}
                onBlur={() => {
                  if (valorLiquido.trim() !== '') {
                    setValorLiquido(valorNum.toFixed(2).replace('.', ','));
                  }
                }}
                placeholder="0,00"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34] font-semibold"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#1E1E1E]">Forma Pgto</label>
                {hasPerm('configuracoes_editar') && (
                  <button
                    type="button"
                    onClick={() => setShowQuickForma(!showQuickForma)}
                    className="text-[11px] font-semibold text-[#D94E34] hover:underline"
                  >
                    {showQuickForma ? 'Cancelar' : '+ Nova'}
                  </button>
                )}
              </div>
              {showQuickForma ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={quickFormaNome}
                    onChange={(e) => setQuickFormaNome(e.target.value)}
                    placeholder="Forma..."
                    className="flex-1 px-2.5 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateForma}
                    className="px-2.5 py-2 bg-[#D94E34] text-white text-xs font-semibold rounded-md"
                  >
                    OK
                  </button>
                </div>
              ) : (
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
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusDespesa)}
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white focus:outline-none focus:border-[#D94E34]"
              >
                <option value="Solicitado">Solicitado</option>
                {(hasPerm('despesas_aprovar') || status === 'Devolvido') && (
                  <option value="Devolvido">Devolvido p/ Correção</option>
                )}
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

          {status === 'Devolvido' && (
            <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <RotateCcw className="w-3.5 h-3.5 text-[#D94E34]" />
                Motivo da Devolução para Correção *
              </label>
              <input
                type="text"
                required
                value={motivoDevolucao}
                onChange={(e) => setMotivoDevolucao(e.target.value)}
                placeholder="Ex.: Falta anexar nota fiscal ou conferir valor líquido..."
                className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-md"
              />
            </div>
          )}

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
                  onChange={(e) => handleCentroChange(e.target.value)}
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

            {/* Fluxo de Responsaveis (Redirecionamento) */}
            <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1E1E] mb-1">
                  Responsável pela Aprovação
                </label>
                <select
                  disabled={!hasPerm('despesas_redirecionar')}
                  value={aprovadorUsuarioId}
                  onChange={(e) => setAprovadorUsuarioId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-white disabled:bg-slate-100"
                >
                  <option value="">Padrão do setor / Gerência</option>
                  {usuariosAtivosVisiveis.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1E1E] mb-1">
                  Responsável pelo Pagamento
                </label>
                <select
                  disabled={!hasPerm('despesas_redirecionar')}
                  value={pagadorUsuarioId}
                  onChange={(e) => setPagadorUsuarioId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-white disabled:bg-slate-100"
                >
                  <option value="">Padrão do setor / Gerência</option>
                  {usuariosAtivosVisiveis.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Situacoes atipicas e anexos */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">Parcela Nº</label>
                <input
                  type="number"
                  min={1}
                  value={parcelaAtual}
                  onChange={(e) => setParcelaAtual(e.target.value)}
                  placeholder="Ex: 1"
                  className="w-full px-2.5 py-2 text-xs border border-[#E2E8F0] rounded-md"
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
                  className="w-full px-2.5 py-2 text-xs border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Reembolso para
              </label>
              <input
                type="text"
                list="participantes-datalist"
                value={reembolsoPara}
                onChange={(e) => setReembolsoPara(e.target.value)}
                placeholder="Sócio/colaborador"
                className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                NF / Boleto (Solicitação)
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-2 text-xs border border-dashed border-[#CBD5E1] rounded-md cursor-pointer hover:border-[#D94E34] bg-[#F8F9FA]">
                <Upload className="w-3.5 h-3.5 text-[#D94E34] shrink-0" />
                <span className="truncate text-[#5A5E66]">
                  {comprovanteFile
                    ? comprovanteFile.name
                    : comprovantePath
                      ? 'NF vinculada (trocar)'
                      : 'Anexar NF/Boleto'}
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => setComprovanteFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1E1E] mb-1">
                Comprovante de Pgto
              </label>
              <label className="flex items-center gap-1.5 px-2.5 py-2 text-xs border border-dashed border-[#CBD5E1] rounded-md cursor-pointer hover:border-[#D94E34] bg-[#F8F9FA]">
                <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate text-[#5A5E66]">
                  {comprovantePgtoFile
                    ? comprovantePgtoFile.name
                    : comprovantePgtoPath
                      ? 'Recibo salvo (trocar)'
                      : 'Anexar PIX/Recibo'}
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => setComprovantePgtoFile(e.target.files?.[0] ?? null)}
                />
              </label>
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

          {/* Timeline de movimentacao */}
          {despesaEdit &&
            Array.isArray(despesaEdit.historico_movimentacao) &&
            despesaEdit.historico_movimentacao.length > 0 && (
              <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-[#E2E8F0]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A5E66] mb-2 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Histórico da Despesa
                </p>
                <ul className="space-y-1.5 max-h-28 overflow-y-auto">
                  {despesaEdit.historico_movimentacao.map((h, i) => (
                    <li key={i} className="text-[11px] text-[#2D3139] flex items-start gap-2">
                      <span className="text-[#5A5E66] shrink-0">{formatDateTimeBR(h.data)}</span>
                      <span>
                        <strong className="text-[#1E1E1E]">{h.ator}</strong>: {h.acao}
                        {h.detalhe ? ` — ${h.detalhe}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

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
