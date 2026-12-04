import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { StatusDespesa } from '../types/financeiro';

interface StatusStepperProps {
  status: StatusDespesa;
  canApprove?: boolean;
  canPay?: boolean;
  onAdvance?: (nextStatus: StatusDespesa) => void;
  compact?: boolean;
}

const STEPS: StatusDespesa[] = ['Solicitado', 'Aprovado', 'Pago'];

export const StatusStepper: React.FC<StatusStepperProps> = ({
  status,
  canApprove = false,
  canPay = false,
  onAdvance,
  compact = false,
}) => {
  if (status === 'Cancelado') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-[#5A5E66] border border-[#E2E8F0]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#5A5E66]" />
        Cancelado
      </span>
    );
  }

  if (status === 'Devolvido') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-300">
        <RotateCcw className="w-3 h-3 text-[#D94E34]" />
        Devolvido p/ Correção
      </span>
    );
  }

  const currentIdx = STEPS.indexOf(status);

  const canClickStep = (target: StatusDespesa) => {
    if (!onAdvance) return false;
    if (target === 'Aprovado' && status === 'Solicitado' && canApprove) return true;
    if (target === 'Pago' && (status === 'Solicitado' || status === 'Aprovado') && canPay) return true;
    return false;
  };

  return (
    <div className="inline-flex items-center gap-1">
      {STEPS.map((step, idx) => {
        const isDone = idx < currentIdx;
        const isCurrent = idx === currentIdx;
        const clickable = canClickStep(step);

        let pillClass =
          'bg-[#F8F9FA] text-[#5A5E66] border border-[#E2E8F0]';
        if (isCurrent) {
          if (step === 'Pago') {
            pillClass = 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold';
          } else if (step === 'Aprovado') {
            pillClass = 'bg-amber-50 text-amber-800 border border-amber-200 font-semibold';
          } else {
            pillClass = 'bg-[#D94E34]/10 text-[#D94E34] border border-[#D94E34]/30 font-semibold';
          }
        } else if (isDone) {
          pillClass = 'bg-[#1E1E1E] text-white border border-[#1E1E1E] font-medium';
        }

        return (
          <React.Fragment key={step}>
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onAdvance?.(step)}
              title={clickable ? `Clique para avançar para ${step}` : step}
              className={`inline-flex items-center gap-1 rounded-md transition-all ${
                compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
              } ${pillClass} ${
                clickable
                  ? 'hover:ring-2 hover:ring-[#D94E34]/40 cursor-pointer'
                  : 'cursor-default'
              }`}
            >
              {isCurrent && (
                <span
                  className="inline-block w-0 h-0 border-y-[3.5px] border-y-transparent border-l-[5px]"
                  style={{
                    borderLeftColor:
                      step === 'Pago'
                        ? '#047857'
                        : step === 'Aprovado'
                          ? '#B45309'
                          : '#D94E34',
                  }}
                />
              )}
              <span>{step}</span>
            </button>
            {idx < STEPS.length - 1 && (
              <span
                className="inline-block w-0 h-0 border-y-[3px] border-y-transparent border-l-[4px] border-l-[#CBD5E1]"
                aria-hidden="true"
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
