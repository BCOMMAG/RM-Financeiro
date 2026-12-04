export type NivelAcesso =
  | 'master_admin'
  | 'gerente'
  | 'gestor_setor'
  | 'operador'
  | 'visualizador';

export interface Permissoes {
  dashboard: boolean;
  despesas_ver: boolean;
  despesas_criar: boolean;
  despesas_editar: boolean;
  despesas_excluir: boolean;
  despesas_aprovar: boolean;
  despesas_pagar: boolean;
  despesas_redirecionar: boolean;
  rateio_personalizado: boolean;
  rateio_padrao_editar: boolean;
  fornecedores_ver: boolean;
  fornecedores_gerenciar: boolean;
  categorias_criar: boolean;
  solicitantes_criar: boolean;
  fluxo_setor_configurar: boolean;
  notificacoes_gerir_todas: boolean;
  configuracoes_editar: boolean;
  usuarios_gerenciar: boolean;
  auditoria_ver: boolean;
}

export type StatusDespesa = 'Solicitado' | 'Devolvido' | 'Aprovado' | 'Pago' | 'Cancelado';
export type TipoDespesa = 'fixa' | 'variavel';
export type ModoRateio = 'unico' | 'padrao' | 'personalizado';

export interface Categoria {
  id: string;
  nome: string;
  cor: string;
  orcamento_mensal: number;
  ativo: boolean;
  ordem: number;
  created_at: string;
}

export interface FormaPagamento {
  id: string;
  nome: string;
  ativo: boolean;
  ordem: number;
  created_at: string;
}

export interface CentroCusto {
  id: string;
  nome: string;
  is_geral_rateio: boolean;
  percentual_rateio_padrao: number;
  orcamento_mensal: number;
  triagem_usuario_id: string | null;
  aprovador_padrao_id: string | null;
  pagador_padrao_id: string | null;
  ativo: boolean;
  ordem: number;
  created_at: string;
}

export interface Participante {
  id: string;
  nome: string;
  cargo_setor: string | null;
  usuario_id: string | null;
  ativo: boolean;
  created_at: string;
}

export interface UsuarioSistema {
  id: string;
  auth_user_id: string | null;
  email: string;
  nome: string;
  nivel: NivelAcesso;
  oculto: boolean;
  ativo: boolean;
  setores_permitidos: string[];
  permissoes: Permissoes;
  session_version?: number;
  created_at: string;
  updated_at: string;
}

export interface Fornecedor {
  id: string;
  nome: string;
  categoria_id: string | null;
  contato: string | null;
  email: string | null;
  documento: string | null;
  dados_pagamento: string | null;
  observacoes: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface HistoricoMovimento {
  data: string;
  ator: string;
  acao: string;
  detalhe?: string;
}

export interface Despesa {
  id: string;
  tipo: TipoDespesa;
  data_lancamento: string;
  data_vencimento: string | null;
  data_pagamento: string | null;
  competencia_mes: number;
  competencia_ano: number;
  categoria_id: string | null;
  fornecedor_id: string | null;
  solicitante: string;
  solicitante_usuario_id: string | null;
  aprovador_usuario_id: string | null;
  pagador_usuario_id: string | null;
  descricao: string;
  valor_liquido: number;
  status: StatusDespesa;
  motivo_devolucao: string | null;
  forma_pagamento_id: string | null;
  modo_rateio: ModoRateio;
  centro_custo_id: string | null;
  parcela_atual: number | null;
  parcela_total: number | null;
  reembolso_para: string | null;
  observacoes: string | null;
  comprovante_path: string | null;
  comprovante_pagamento_path: string | null;
  historico_movimentacao?: HistoricoMovimento[];
  created_by: string | null;
  updated_by: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DespesaRateio {
  id: string;
  despesa_id: string;
  centro_custo_id: string | null;
  participante_nome: string | null;
  percentual: number;
  valor_calculado: number;
  created_at: string;
}

export type TipoNotificacao =
  | 'aguardando_aprovacao'
  | 'aguardando_pagamento'
  | 'devolvido_correcao'
  | 'redirecionado'
  | 'lembrete_cobranca';

export interface Notificacao {
  id: string;
  destinatario_usuario_id: string;
  remetente_usuario_id: string | null;
  despesa_id: string | null;
  tipo: TipoNotificacao;
  titulo: string;
  mensagem: string;
  urgente: boolean;
  lida: boolean;
  resolvida: boolean;
  resolvida_em: string | null;
  cobranca_count: number;
  ultima_cobranca_em: string | null;
  created_at: string;
}

export interface AuditoriaLog {
  id: string;
  entidade: string;
  registro_id: string | null;
  acao: string;
  ator_auth_id: string | null;
  ator_nome: string | null;
  ator_oculto: boolean;
  detalhes: Record<string, unknown>;
  created_at: string;
}

export type AppTab =
  | 'dashboard'
  | 'pendencias'
  | 'fixas'
  | 'variaveis'
  | 'rateio'
  | 'fornecedores'
  | 'acessos'
  | 'configuracoes'
  | 'auditoria';

export const PERMISSION_PRESETS: Record<Exclude<NivelAcesso, 'master_admin'>, Permissoes> = {
  gerente: {
    dashboard: true,
    despesas_ver: true,
    despesas_criar: true,
    despesas_editar: true,
    despesas_excluir: true,
    despesas_aprovar: true,
    despesas_pagar: true,
    despesas_redirecionar: true,
    rateio_personalizado: true,
    rateio_padrao_editar: true,
    fornecedores_ver: true,
    fornecedores_gerenciar: true,
    categorias_criar: true,
    solicitantes_criar: true,
    fluxo_setor_configurar: true,
    notificacoes_gerir_todas: true,
    configuracoes_editar: true,
    usuarios_gerenciar: true,
    auditoria_ver: true,
  },
  gestor_setor: {
    dashboard: true,
    despesas_ver: true,
    despesas_criar: true,
    despesas_editar: true,
    despesas_excluir: false,
    despesas_aprovar: true,
    despesas_pagar: false,
    despesas_redirecionar: true,
    rateio_personalizado: true,
    rateio_padrao_editar: false,
    fornecedores_ver: true,
    fornecedores_gerenciar: false,
    categorias_criar: false,
    solicitantes_criar: true,
    fluxo_setor_configurar: false,
    notificacoes_gerir_todas: false,
    configuracoes_editar: false,
    usuarios_gerenciar: false,
    auditoria_ver: false,
  },
  operador: {
    dashboard: true,
    despesas_ver: true,
    despesas_criar: true,
    despesas_editar: true,
    despesas_excluir: false,
    despesas_aprovar: false,
    despesas_pagar: false,
    despesas_redirecionar: false,
    rateio_personalizado: false,
    rateio_padrao_editar: false,
    fornecedores_ver: true,
    fornecedores_gerenciar: true,
    categorias_criar: false,
    solicitantes_criar: true,
    fluxo_setor_configurar: false,
    notificacoes_gerir_todas: false,
    configuracoes_editar: false,
    usuarios_gerenciar: false,
    auditoria_ver: false,
  },
  visualizador: {
    dashboard: true,
    despesas_ver: true,
    despesas_criar: false,
    despesas_editar: false,
    despesas_excluir: false,
    despesas_aprovar: false,
    despesas_pagar: false,
    despesas_redirecionar: false,
    rateio_personalizado: false,
    rateio_padrao_editar: false,
    fornecedores_ver: true,
    fornecedores_gerenciar: false,
    categorias_criar: false,
    solicitantes_criar: false,
    fluxo_setor_configurar: false,
    notificacoes_gerir_todas: false,
    configuracoes_editar: false,
    usuarios_gerenciar: false,
    auditoria_ver: false,
  },
};

export const NIVEL_LABELS: Record<NivelAcesso, string> = {
  master_admin: 'Master Admin',
  gerente: 'Gerente Geral',
  gestor_setor: 'Gestor de Setor',
  operador: 'Operador Financeiro',
  visualizador: 'Visualizador',
};
