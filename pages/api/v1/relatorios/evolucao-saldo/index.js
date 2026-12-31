import database from "infra/database.js";

// Evolução do saldo: o saldo de cada conta no fim dos últimos meses encerrados
// (gravado em fechamentos_saldos) e o saldo atual das contas.
async function evolucaoSaldo(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const meses = Number(request.query.meses);
  const contas = (request.query.contas || "")
    .split(",")
    .filter(Boolean)
    .map(Number);

  if (!Number.isInteger(meses) || meses < 1 || meses > 60) {
    return response.status(400).json({ error: "Meses deve ser de 1 a 60" });
  }
  if (!contas.every(Number.isInteger)) {
    return response.status(400).json({ error: "Contas inválidas" });
  }
  if (contas.length === 0) {
    return response.status(200).json({ meses: [], atual: null });
  }

  const listaMeses = await database.query({
    text: `
      SELECT fec_mes AS mes
      FROM (SELECT fec_mes FROM fechamentos ORDER BY fec_mes DESC LIMIT $1::int) f
      ORDER BY fec_mes
    `,
    values: [meses],
  });
  const nomesMeses = listaMeses.rows.map((r) => r.mes.trim());

  const saldos = await database.query({
    text: `
      SELECT s.fec_mes AS mes,
             s.con_conta::int AS conta,
             c.con_descricao AS descricao,
             s.fes_saldo::float8 AS saldo
      FROM fechamentos_saldos s
      JOIN contas_bancarias c ON c.con_conta = s.con_conta
      WHERE s.con_conta = ANY($1::numeric[])
        AND c.con_exibe_saldo = 'S'
        AND s.fec_mes = ANY($2::char(7)[])
      ORDER BY s.fec_mes, c.con_descricao
    `,
    values: [contas, nomesMeses],
  });

  const atual = await database.query({
    text: `
      SELECT c.con_conta::int AS conta,
             c.con_descricao AS descricao,
             COALESCE(b.sal_valor, 0)::float8 AS saldo
      FROM contas_bancarias c
      LEFT JOIN saldos_conta_bancaria b ON b.con_conta = c.con_conta
      WHERE c.con_conta = ANY($1::numeric[])
        AND c.con_exibe_saldo = 'S'
      ORDER BY c.con_descricao
    `,
    values: [contas],
  });

  const soma = (lista) =>
    Math.round(lista.reduce((total, c) => total + c.saldo, 0) * 100) / 100;

  const porMes = nomesMeses.map((mes) => {
    const doMes = saldos.rows
      .filter((s) => s.mes.trim() === mes)
      .map(({ conta, descricao, saldo }) => ({ conta, descricao, saldo }));
    return { mes, total: soma(doMes), contas: doMes };
  });

  return response.status(200).json({
    meses: porMes,
    atual: { total: soma(atual.rows), contas: atual.rows },
  });
}

export default evolucaoSaldo;
