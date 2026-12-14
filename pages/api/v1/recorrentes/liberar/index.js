import database from "infra/database.js";
import { MES_REGEX } from "infra/recorrentes.js";

// Remove a marca de "já lançado no mês" de um item, para poder lançá-lo de
// novo. Só vale se a previsão já não existe (foi apagada ou concretizada).
async function liberar(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", ["POST"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const { id, mes } = request.body || {};
  if (!Number.isInteger(id) || id <= 0) {
    return response.status(400).json({ error: "Código inválido" });
  }
  if (typeof mes !== "string" || !MES_REGEX.test(mes)) {
    return response.status(400).json({ error: "Mês inválido" });
  }

  const result = await database.query({
    text: `
      DELETE FROM recorrentes_lancamentos
      WHERE rec_recorrente = $1::numeric
        AND rel_mes = $2::char(7)
        AND mov_movimento IS NULL
    `,
    values: [id, mes],
  });
  if (result.rowCount === 0) {
    return response.status(409).json({
      error:
        "Não há o que liberar: a previsão ainda existe ou o item não foi lançado nesse mês.",
    });
  }
  return response.status(204).end();
}

export default liberar;
