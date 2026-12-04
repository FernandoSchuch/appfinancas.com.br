import database from "infra/database.js";
import { limitesDoMes } from "infra/periodo.js";
import {
  MES_REGEX,
  motivoNaoEncerrar,
  situacaoFechamento,
} from "infra/fechamentos.js";

async function previa(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const mes = request.query.mes || "";
  if (!MES_REGEX.test(mes)) {
    return response.status(400).json({ error: "Mês inválido" });
  }

  const situacao = await situacaoFechamento();
  const motivo = motivoNaoEncerrar(mes, situacao);
  const { inicio, fim } = limitesDoMes(mes);

  const contas = await database.query({
    text: `
      SELECT c.con_conta::int AS conta,
             c.con_descricao AS descricao,
             COALESCE(
               (SUM(CASE WHEN m.mov_tipo = 'C' THEN m.mov_valor ELSE -m.mov_valor END)
                  FILTER (WHERE m.mov_natureza <> 'P' AND m.mov_data < $2::date)),
               0
             )::float8 AS saldo,
             (COUNT(m.con_conta)
                FILTER (WHERE m.mov_natureza <> 'P' AND m.mov_data >= $1::date AND m.mov_data < $2::date))::int
               AS movimentos
      FROM contas_bancarias c
      LEFT JOIN movimentos m ON m.con_conta = c.con_conta
      GROUP BY c.con_conta, c.con_descricao
      ORDER BY c.con_descricao
    `,
    values: [inicio, fim],
  });

  const previsoes = await database.query({
    text: `
      SELECT count(*)::int AS quantidade
      FROM movimentos
      WHERE mov_natureza = 'P' AND mov_data >= $1::date AND mov_data < $2::date
    `,
    values: [inicio, fim],
  });

  const total = contas.rows.reduce((soma, c) => soma + c.saldo, 0);

  return response.status(200).json({
    mes,
    permitido: motivo === null,
    motivo,
    mesTerminado: situacao.mesAtual > mes,
    contas: contas.rows,
    total: Math.round(total * 100) / 100,
    previsoesAbertas: previsoes.rows[0].quantidade,
  });
}

export default previa;
