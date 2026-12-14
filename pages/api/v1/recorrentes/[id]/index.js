import database from "infra/database.js";
import { RETORNO, lerRecorrente, tratarErroBanco } from "infra/recorrentes.js";

async function recorrente(request, response) {
  const id = Number(request.query.id);
  if (!Number.isInteger(id) || id <= 0) {
    return response.status(400).json({ error: "Código inválido" });
  }

  if (request.method === "PUT") {
    const { dados, erro } = lerRecorrente(request.body);
    if (erro) {
      return response.status(400).json({ error: erro });
    }
    try {
      const result = await database.query({
        text: `
          UPDATE recorrentes AS r
          SET rec_descricao = $1,
              rec_tipo = $2,
              rec_valor = $3,
              rec_dia = $4,
              ori_origem = $5,
              res_responsavel = $6,
              con_conta = $7,
              rec_ativo = $8
          WHERE r.rec_recorrente = $9::numeric
          RETURNING ${RETORNO}
        `,
        values: [
          dados.descricao,
          dados.tipo,
          dados.valor,
          dados.dia,
          dados.origem,
          dados.responsavel,
          dados.conta,
          dados.ativo,
          id,
        ],
      });
      if (result.rowCount === 0) {
        return response.status(404).json({ error: "Item não encontrado" });
      }
      return response.status(200).json(result.rows[0]);
    } catch (error) {
      return tratarErroBanco(error, response);
    }
  }

  if (request.method === "DELETE") {
    // as previsões já lançadas continuam; só o item e o histórico saem
    const result = await database.query({
      text: "DELETE FROM recorrentes WHERE rec_recorrente = $1::numeric",
      values: [id],
    });
    if (result.rowCount === 0) {
      return response.status(404).json({ error: "Item não encontrado" });
    }
    return response.status(204).end();
  }

  response.setHeader("Allow", ["PUT", "DELETE"]);
  return response.status(405).json({ error: "Método não permitido" });
}

export default recorrente;
