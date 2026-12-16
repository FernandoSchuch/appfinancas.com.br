import database from "infra/database.js";

// Saldo atual de cada conta (realizado) e as previsões em aberto até o fim do
// mês pedido. As duas guias da tela de saldos usam esta mesma resposta.
async function saldos(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const ate = String(request.query.ate || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ate)) {
    return response.status(400).json({ error: "Mês inválido (use AAAA-MM)" });
  }

  const resultado = await database.query({
    text: `
      SELECT c.con_conta::int AS conta,
             c.con_descricao AS descricao,
             COALESCE(b.sal_valor, 0)::float8 AS realizado,
             COALESCE(p.creditos, 0)::float8 AS "creditosPrevistos",
             COALESCE(p.debitos, 0)::float8 AS "debitosPrevistos",
             COALESCE(p.quantidade, 0)::int AS "quantidadePrevisoes"
      FROM contas_bancarias c
      LEFT JOIN saldos_conta_bancaria b ON b.con_conta = c.con_conta
      LEFT JOIN (
        SELECT con_conta,
               SUM(mov_valor) FILTER (WHERE mov_tipo = 'C') AS creditos,
               SUM(mov_valor) FILTER (WHERE mov_tipo = 'D') AS debitos,
               COUNT(*) AS quantidade
        FROM movimentos
        WHERE mov_natureza = 'P'
          AND mov_data < (to_date($1 || '-01', 'YYYY-MM-DD') + interval '1 month')
        GROUP BY con_conta
      ) p ON p.con_conta = c.con_conta
      ORDER BY c.con_descricao
    `,
    values: [ate],
  });

  const contas = resultado.rows.map((c) => ({
    ...c,
    previsto:
      Math.round(
        (c.realizado + c.creditosPrevistos - c.debitosPrevistos) * 100,
      ) / 100,
  }));

  return response.status(200).json({ ate, contas });
}

export default saldos;
