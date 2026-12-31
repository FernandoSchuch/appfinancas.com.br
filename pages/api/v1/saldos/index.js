import database from "infra/database.js";

// Saldo atual de cada conta (realizado) e as previsões em aberto até o fim do
// mês pedido. As duas guias da tela de saldos usam esta mesma resposta.
async function saldos(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  if (request.query.projecao === "1") {
    return projecao(request, response);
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
      WHERE c.con_exibe_saldo = 'S'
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

// Projeção mês a mês: saldo atual mais as previsões em aberto acumuladas até o
// fim de cada mês, de "de" (mês corrente) até o último mês que tem previsão
// (no máximo 12 meses). Previsões de meses anteriores a "de" entram em "de".
async function projecao(request, response) {
  const de = String(request.query.de || "");
  const contas = String(request.query.contas || "")
    .split(",")
    .filter(Boolean)
    .map(Number);

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(de)) {
    return response.status(400).json({ error: "Mês inválido (use AAAA-MM)" });
  }
  if (contas.length === 0 || !contas.every(Number.isInteger)) {
    return response.status(400).json({ error: "Contas inválidas" });
  }

  const meses = [];
  let [ano, mes] = de.split("-").map(Number);
  for (let i = 0; i < 12; i++) {
    meses.push(`${ano}-${String(mes).padStart(2, "0")}`);
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }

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

  const previsoes = await database.query({
    text: `
      SELECT con_conta::int AS conta,
             GREATEST(to_char(mov_data, 'YYYY-MM'), $2::text) AS mes,
             SUM(CASE mov_tipo WHEN 'C' THEN mov_valor ELSE -mov_valor END)::float8 AS liquido
      FROM movimentos
      WHERE mov_natureza = 'P'
        AND con_conta = ANY($1::numeric[])
        AND con_conta IN (
          SELECT con_conta FROM contas_bancarias WHERE con_exibe_saldo = 'S'
        )
      GROUP BY 1, 2
    `,
    values: [contas, de],
  });

  const ultimo = previsoes.rows
    .map((r) => r.mes)
    .filter((m) => meses.includes(m))
    .sort()
    .pop();
  const lista = ultimo ? meses.slice(0, meses.indexOf(ultimo) + 1) : [];

  const acumulado = Object.fromEntries(
    atual.rows.map((c) => [c.conta, c.saldo]),
  );
  const arredonda = (v) => Math.round(v * 100) / 100;

  const resultado = lista.map((m) => {
    for (const r of previsoes.rows) {
      if (r.mes === m) acumulado[r.conta] += r.liquido;
    }
    const doMes = atual.rows.map((c) => ({
      conta: c.conta,
      descricao: c.descricao,
      saldo: arredonda(acumulado[c.conta]),
    }));
    return {
      mes: m,
      total: arredonda(doMes.reduce((t, c) => t + c.saldo, 0)),
      contas: doMes,
    };
  });

  return response.status(200).json({ meses: resultado });
}

export default saldos;
