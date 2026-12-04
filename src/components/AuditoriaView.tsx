import React from 'react';
import { History } from 'lucide-react';
import { useFinanceiro } from '../context/FinanceiroContext';
import { formatDateTimeBR } from '../utils/formatters';

export const AuditoriaView: React.FC = () => {
  const { auditoriaLogs } = useFinanceiro();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#1E1E1E]">Auditoria de Ações</h2>
        <p className="text-xs text-[#5A5E66]">
          Registro cronológico das alterações feitas no sistema financeiro
        </p>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F9FA] border-b border-[#E2E8F0] text-[#5A5E66]">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Data / Hora</th>
                <th className="py-3 px-4 text-left font-semibold">Responsável</th>
                <th className="py-3 px-4 text-left font-semibold">Módulo</th>
                <th className="py-3 px-4 text-left font-semibold">Ação</th>
                <th className="py-3 px-4 text-left font-semibold">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {auditoriaLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#5A5E66]">
                    <History className="w-5 h-5 mx-auto mb-2 opacity-40" />
                    Nenhuma ação registrada ainda.
                  </td>
                </tr>
              ) : (
                auditoriaLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8F9FA]/70">
                    <td className="py-2.5 px-4 whitespace-nowrap text-[#5A5E66]">
                      {formatDateTimeBR(log.created_at)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#1E1E1E]">
                      {log.ator_nome || 'Sistema'}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-[#1E1E1E]">{log.entidade}</td>
                    <td className="py-2.5 px-4">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F8F9FA] border border-[#E2E8F0] font-medium text-[#1E1E1E]">
                        {log.acao}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-[#5A5E66] font-mono text-[11px] max-w-md truncate">
                      {JSON.stringify(log.detalhes)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
