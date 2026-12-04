import * as XLSX from 'xlsx';
import type {
  Categoria,
  CentroCusto,
  Despesa,
  DespesaRateio,
  FormaPagamento,
  Fornecedor,
} from '../types/financeiro';
import { getMonthName } from './formatters';

export interface ResumoCentroCusto {
  centro: CentroCusto;
  percentualPadrao: number;
  diretas: number;
  parcelaPadrao: number;
  parcelaPersonalizada: number;
  totalAtribuido: number;
}

export interface ResumoParticipante {
  nome: string;
  total: number;
  quantidade: number;
}

export interface ResumoFinanceiroCalculado {
  fixasLancado: number;
  fixasPago: number;
  fixasPendente: number;
  variaveisLancado: number;
  variaveisPago: number;
  variaveisPendente: number;
  totalLancado: number;
  totalPago: number;
  totalPendente: number;
  totalGeralRateio: number;
  porCentro: ResumoCentroCusto[];
  porParticipante: ResumoParticipante[];
  porCategoria: {
    categoriaId: string;
    nome: string;
    cor: string;
    fixas: number;
    variaveis: number;
    total: number;
  }[];
}

export function calcularResumoFinanceiro(
  despesas: Despesa[],
  rateios: DespesaRateio[],
  centros: CentroCusto[],
  categorias: Categoria[]
): ResumoFinanceiroCalculado {
  const ativas = despesas.filter((d) => d.status !== 'Cancelado');

  const sumBy = (list: Despesa[]) => list.reduce((acc, d) => acc + Number(d.valor_liquido || 0), 0);

  const fixas = ativas.filter((d) => d.tipo === 'fixa');
  const variaveis = ativas.filter((d) => d.tipo === 'variavel');

  const fixasLancado = sumBy(fixas);
  const fixasPago = sumBy(fixas.filter((d) => d.status === 'Pago'));
  const fixasPendente = fixasLancado - fixasPago;

  const variaveisLancado = sumBy(variaveis);
  const variaveisPago = sumBy(variaveis.filter((d) => d.status === 'Pago'));
  const variaveisPendente = variaveisLancado - variaveisPago;

  const totalLancado = fixasLancado + variaveisLancado;
  const totalPago = fixasPago + variaveisPago;
  const totalPendente = totalLancado - totalPago;

  // Despesas no modo 'padrao' (Geral / Rateio)
  const totalGeralRateio = sumBy(ativas.filter((d) => d.modo_rateio === 'padrao'));

  const rateiosPorDespesa = new Map<string, DespesaRateio[]>();
  for (const r of rateios) {
    const arr = rateiosPorDespesa.get(r.despesa_id) ?? [];
    arr.push(r);
    rateiosPorDespesa.set(r.despesa_id, arr);
  }

  const centrosRateaveis = centros.filter((c) => !c.is_geral_rateio && c.ativo);

  const porCentro: ResumoCentroCusto[] = centrosRateaveis.map((centro) => {
    const diretas = sumBy(
      ativas.filter((d) => d.modo_rateio === 'unico' && d.centro_custo_id === centro.id)
    );
    const pct = Number(centro.percentual_rateio_padrao || 0);
    const parcelaPadrao = totalGeralRateio * (pct / 100);

    let parcelaPersonalizada = 0;
    for (const d of ativas) {
      if (d.modo_rateio === 'personalizado') {
        const linhas = rateiosPorDespesa.get(d.id) ?? [];
        for (const l of linhas) {
          if (l.centro_custo_id === centro.id) {
            parcelaPersonalizada += Number(d.valor_liquido || 0) * (Number(l.percentual || 0) / 100);
          }
        }
      }
    }

    return {
      centro,
      percentualPadrao: pct,
      diretas,
      parcelaPadrao,
      parcelaPersonalizada,
      totalAtribuido: diretas + parcelaPadrao + parcelaPersonalizada,
    };
  });

  // Participantes (rateios diferenciados por pessoa ou reembolsos)
  const partMap = new Map<string, { total: number; ids: Set<string> }>();
  for (const d of ativas) {
    if (d.modo_rateio === 'personalizado') {
      const linhas = rateiosPorDespesa.get(d.id) ?? [];
      for (const l of linhas) {
        if (l.participante_nome && l.participante_nome.trim()) {
          const nome = l.participante_nome.trim();
          const entry = partMap.get(nome) ?? { total: 0, ids: new Set() };
          entry.total += Number(d.valor_liquido || 0) * (Number(l.percentual || 0) / 100);
          entry.ids.add(d.id);
          partMap.set(nome, entry);
        }
      }
    }
  }

  const porParticipante: ResumoParticipante[] = Array.from(partMap.entries())
    .map(([nome, v]) => ({ nome, total: v.total, quantidade: v.ids.size }))
    .sort((a, b) => b.total - a.total);

  const porCategoria = categorias
    .filter((c) => c.ativo)
    .map((cat) => {
      const fx = sumBy(fixas.filter((d) => d.categoria_id === cat.id));
      const vr = sumBy(variaveis.filter((d) => d.categoria_id === cat.id));
      return {
        categoriaId: cat.id,
        nome: cat.nome,
        cor: cat.cor || '#5A5E66',
        fixas: fx,
        variaveis: vr,
        total: fx + vr,
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    fixasLancado,
    fixasPago,
    fixasPendente,
    variaveisLancado,
    variaveisPago,
    variaveisPendente,
    totalLancado,
    totalPago,
    totalPendente,
    totalGeralRateio,
    porCentro,
    porParticipante,
    porCategoria,
  };
}

export function exportarRelatorioXLSX(params: {
  despesas: Despesa[];
  resumo: ResumoFinanceiroCalculado;
  categorias: Categoria[];
  fornecedores: Fornecedor[];
  formasPagamento: FormaPagamento[];
  centrosCusto: CentroCusto[];
  tituloPeriodo: string;
}) {
  const { despesas, resumo, categorias, fornecedores, formasPagamento, centrosCusto, tituloPeriodo } =
    params;

  const catMap = new Map(categorias.map((c) => [c.id, c.nome]));
  const fornMap = new Map(fornecedores.map((f) => [f.id, f.nome]));
  const fpMap = new Map(formasPagamento.map((f) => [f.id, f.nome]));
  const ccMap = new Map(centrosCusto.map((c) => [c.id, c.nome]));

  const wb = XLSX.utils.book_new();

  const rowsDespesas = despesas.map((d) => ({
    Tipo: d.tipo === 'fixa' ? 'Recorrente (Fixa)' : 'Variável',
    Data: d.data_lancamento,
    Mês: `${getMonthName(d.competencia_mes)}/${d.competencia_ano}`,
    Categoria: catMap.get(d.categoria_id ?? '') ?? '',
    Fornecedor: fornMap.get(d.fornecedor_id ?? '') ?? '',
    Solicitante: d.solicitante,
    Descrição: d.descricao,
    'Valor Líquido (R$)': Number(d.valor_liquido || 0),
    Status: d.status,
    'Forma Pgto': fpMap.get(d.forma_pagamento_id ?? '') ?? '',
    'Modo Rateio':
      d.modo_rateio === 'padrao'
        ? 'Rateio Padrão'
        : d.modo_rateio === 'personalizado'
          ? 'Rateio Diferenciado'
          : 'Setor Único',
    'Centro de Custo':
      d.modo_rateio === 'personalizado'
        ? 'Rateio Diferenciado'
        : ccMap.get(d.centro_custo_id ?? '') ?? '',
    Vencimento: d.data_vencimento ?? '',
    Observações: d.observacoes ?? '',
  }));

  const rowsRateio = resumo.porCentro.map((item) => ({
    'Centro de Custo': item.centro.nome,
    '% Rateio Padrão': `${item.percentualPadrao}%`,
    'Despesas Diretas (R$)': Number(item.diretas.toFixed(2)),
    'Parcela Rateio Geral (R$)': Number(item.parcelaPadrao.toFixed(2)),
    'Rateio Diferenciado (R$)': Number(item.parcelaPersonalizada.toFixed(2)),
    'Total Atribuído (R$)': Number(item.totalAtribuido.toFixed(2)),
  }));

  const rowsCategorias = resumo.porCategoria.map((c) => ({
    Categoria: c.nome,
    'Fixas (R$)': Number(c.fixas.toFixed(2)),
    'Variáveis (R$)': Number(c.variaveis.toFixed(2)),
    'Total (R$)': Number(c.total.toFixed(2)),
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsRateio), 'Rateio por Setor');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsCategorias), 'Por Categoria');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsDespesas), 'Despesas');

  const safePeriod = tituloPeriodo.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Razuk_Martins_Financeiro_${safePeriod}.xlsx`);
}
