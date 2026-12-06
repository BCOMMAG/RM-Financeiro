export const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatCurrency(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isNaN(num) ? 0 : num);
}

export function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBR(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getMonthName(mes: number): string {
  return MESES_PT[mes - 1] ?? `Mês ${mes}`;
}

/**
 * Converte string monetária em formatos BR ("R$ 1.234,56", "1234,56")
 * ou US ("1234.56") para número decimal seguro.
 */
export function parseCurrencyInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? '').replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!s) return 0;

  // Se tiver vírgula e ponto (ex: "1.234,56"), ponto é milhar e vírgula é decimal
  if (s.includes(',') && s.includes('.')) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      const normalized = s.replace(/\./g, '').replace(',', '.');
      return Number(normalized) || 0;
    }
    const normalized = s.replace(/,/g, '');
    return Number(normalized) || 0;
  }

  if (s.includes(',')) {
    return Number(s.replace(',', '.')) || 0;
  }

  return Number(s) || 0;
}
