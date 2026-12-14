import database from "infra/database.js";

// lista de meses (AAAA-MM) da janela, do mais antigo ao mais recente
function mesesDaJanela(ate, quantidade) {
  const [ano, mes] = ate.split("-").map(Number);
  const lista = [];
  for (let i = quantidade - 1; i >= 0; i--) {
    const total = ano * 12 + (mes - 1) - i;
    lista.push(
      `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`,
    );
  }
  return lista;
}

const arredondar = (v) => Math.round(v * 100) / 100;

// Soma de débitos (ou créditos) por mês, agrupada por categoria ou por origem.
async function porGrupo(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const meses = Number(request.query.meses);
  const ate = request.query.ate || "";
  const contas = (request.query.contas || "")
    .split(",")
    .filter(Boolean)
    .map(Number);
  const tipo = request.query.tipo;
  const agrupar = request.query.agrupar;
  const previsoes = request.query.previsoes === "1";
  const filtrar = request.query.filtrar === "1";

  if (!Number.isInteger(meses) || meses < 1 || meses > 36) {
    return response.status(400).json({ error: "Meses deve ser de 1 a 36" });
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ate)) {
    return response.status(400).json({ error: "Mês final inválido" });
  }
  if (!contas.every(Number.isInteger)) {
    return response.status(400).json({ error: "Contas inválidas" });
  }
  if (tipo !== "D" && tipo !== "C") {
    return response.status(400).json({ error: "Tipo deve ser D ou C" });
  }
  if (agrupar !== "categoria" && agrupar !== "origem") {
    return response
      .status(400)
      .json({ error: "Agrupar deve ser categoria ou origem" });
  }

  const listaMeses = mesesDaJanela(ate, meses);
  if (contas.length === 0) {
    return response.status(200).json({ meses: listaMeses, grupos: [] });
  }

  // os trechos abaixo são fixos (não vêm do navegador)
  const grupo =
    agrupar === "categoria"
      ? {
          id: "c.cat_categoria::int",
          nome: "COALESCE(c.cat_descricao, 'Sem categoria')",
        }
      : { id: "o.ori_origem::int", nome: "o.ori_descricao" };

  const result = await database.query({
    text: `
      WITH janela AS (
        SELECT (date_trunc('month', $1::date) - g.n * interval '1 month')::date AS inicio
        FROM generate_series(0, $2::int - 1) AS g(n)
      )
      SELECT to_char(j.inicio, 'YYYY-MM') AS mes,
             ${grupo.id} AS grupo,
             ${grupo.nome} AS nome,
             SUM(m.mov_valor)::float8 AS total
      FROM janela j
      JOIN movimentos m
        ON m.mov_data >= j.inicio
       AND m.mov_data < (j.inicio + interval '1 month')
       AND m.con_conta = ANY($3::numeric[])
       AND m.mov_tipo = $4::text
       AND (m.mov_natureza <> 'P' OR $5::boolean)
      JOIN origens o ON o.ori_origem = m.ori_origem
      LEFT JOIN categorias c ON c.cat_categoria = o.ori_categoria
      WHERE (NOT $6::boolean OR o.ori_consta_relatorios = 'S')
      GROUP BY 1, 2, 3
      ORDER BY 1
    `,
    values: [`${ate}-01`, meses, contas, tipo, previsoes, filtrar],
  });

  const indice = new Map(listaMeses.map((m, i) => [m, i]));
  const grupos = new Map();
  for (const linha of result.rows) {
    const chave = String(linha.grupo ?? "sem");
    if (!grupos.has(chave)) {
      grupos.set(chave, {
        id: linha.grupo,
        nome: linha.nome,
        valores: listaMeses.map(() => 0),
        total: 0,
      });
    }
    const g = grupos.get(chave);
    g.valores[indice.get(linha.mes)] = arredondar(linha.total);
    g.total += linha.total;
  }

  const lista = [...grupos.values()]
    .map((g) => ({ ...g, total: arredondar(g.total) }))
    .sort((a, b) => b.total - a.total);

  return response.status(200).json({ meses: listaMeses, grupos: lista });
}

export default porGrupo;
