import database from "infra/database.js";

export const MES_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const formatarMes = (mes) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

export function proximoMes(mes) {
  const [ano, numero] = mes.split("-").map(Number);
  return numero === 12
    ? `${ano + 1}-01`
    : `${ano}-${String(numero + 1).padStart(2, "0")}`;
}

// Situação dos encerramentos: último mês encerrado, mês aberto (o seguinte),
// mês atual (horário de Brasília) e o primeiro mês que tem movimentos.
export async function situacaoFechamento() {
  const result = await database.query(`
    SELECT (SELECT max(fec_mes) FROM fechamentos) AS ultimo,
           to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS atual,
           (SELECT to_char(min(mov_data), 'YYYY-MM')
              FROM movimentos WHERE mov_natureza <> 'P') AS "primeiroComMovimento"
  `);
  const { ultimo, atual, primeiroComMovimento } = result.rows[0];
  const ultimoFechado = ultimo ? ultimo.trim() : null;
  return {
    ultimo: ultimoFechado,
    mesAberto: ultimoFechado ? proximoMes(ultimoFechado) : null,
    mesAtual: atual,
    primeiroComMovimento,
  };
}

// Devolve o motivo de não poder encerrar o mês, ou null se pode.
export function motivoNaoEncerrar(mes, situacao) {
  if (mes > situacao.mesAtual) return "Não é possível encerrar um mês futuro";
  if (situacao.ultimo) {
    if (mes <= situacao.ultimo)
      return `O mês ${formatarMes(mes)} já está encerrado`;
    if (mes !== situacao.mesAberto) {
      return `O próximo mês a encerrar é ${formatarMes(situacao.mesAberto)}`;
    }
  }
  return null;
}
