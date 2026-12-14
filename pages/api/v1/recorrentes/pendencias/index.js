import database from "infra/database.js";

// Quantos itens ativos ainda não foram lançados no mês atual (para o aviso do
// menu).
async function pendencias(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const result = await database.query(`
    WITH atual AS (
      SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS mes
    )
    SELECT a.mes,
           (SELECT count(*)
              FROM recorrentes r
              WHERE r.rec_ativo = 'S'
                AND NOT EXISTS (
                  SELECT 1 FROM recorrentes_lancamentos l
                  WHERE l.rec_recorrente = r.rec_recorrente AND l.rel_mes = a.mes
                ))::int AS pendentes
    FROM atual a
  `);
  return response.status(200).json(result.rows[0]);
}

export default pendencias;
