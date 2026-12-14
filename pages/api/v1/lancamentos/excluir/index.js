import database from "infra/database.js";
import { MES_REGEX } from "infra/recorrentes.js";

const MAXIMO = 500;

// Exclui vários movimentos de uma vez (importados, previsões e manuais). Ou
// apaga todos, ou nenhum: se algum não existir mais, estiver fora do mês
// informado ou cair em mês encerrado, a operação inteira é desfeita.
async function excluir(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", ["POST"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const { ids, mes, conta } = request.body || {};
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    !ids.every((id) => Number.isInteger(id) && id > 0)
  ) {
    return response.status(400).json({ error: "Nenhum lançamento informado" });
  }
  const unicos = [...new Set(ids)];
  if (unicos.length > MAXIMO) {
    return response
      .status(400)
      .json({ error: `Máximo de ${MAXIMO} lançamentos por exclusão` });
  }
  if (typeof mes !== "string" || !MES_REGEX.test(mes)) {
    return response.status(400).json({ error: "Mês inválido" });
  }
  if (conta !== undefined && conta !== null && !Number.isInteger(conta)) {
    return response.status(400).json({ error: "Conta inválida" });
  }

  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    const result = await client.query({
      text: `
        DELETE FROM movimentos
        WHERE mov_movimento = ANY($1::numeric[])
          AND to_char(mov_data, 'YYYY-MM') = $2
          AND ($3::numeric IS NULL OR con_conta = $3::numeric)
      `,
      values: [unicos, mes, conta ?? null],
    });
    if (result.rowCount !== unicos.length) {
      await client.query("ROLLBACK");
      return response.status(409).json({
        error:
          "Alguns lançamentos não existem mais ou não são deste mês e conta. Atualize a tela e tente de novo. Nada foi excluído.",
      });
    }
    await client.query("COMMIT");
    return response.status(200).json({ excluidos: result.rowCount });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "FC001" || error.code === "FC002") {
      return response
        .status(409)
        .json({ error: `${error.message} Nada foi excluído.` });
    }
    console.error(error);
    return response.status(500).json({ error: "Erro ao excluir" });
  } finally {
    await client.end();
  }
}

export default excluir;
