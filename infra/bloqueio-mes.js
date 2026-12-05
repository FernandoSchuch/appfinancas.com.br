// Regras de bloqueio por encerramento, sem acesso ao banco: pode ser usada nas
// telas. O banco continua sendo a barreira final (gatilho em movimentos).
export const formatarMes = (mes) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

// situacao: { ultimoFechado, mesAberto } ou null. Devolve o motivo do bloqueio
// de um mês (AAAA-MM) para movimentos que mexem no saldo, ou null se liberado.
export function bloqueioDoMes(mes, situacao) {
  if (!situacao || !situacao.ultimoFechado) return null;
  if (mes <= situacao.ultimoFechado) {
    return `O mês ${formatarMes(mes)} está encerrado. Reabra o encerramento em Fechamento do mês para alterá-lo.`;
  }
  if (mes > situacao.mesAberto) {
    return `O mês ${formatarMes(mes)} ainda não foi liberado. Encerre ${formatarMes(situacao.mesAberto)} antes de lançar nele.`;
  }
  return null;
}
