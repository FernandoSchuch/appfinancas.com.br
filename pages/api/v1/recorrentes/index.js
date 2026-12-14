import database from "infra/database.js";
import {
  MES_REGEX,
  RETORNO,
  lerRecorrente,
  tratarErroBanco,
} from "infra/recorrentes.js";

async function recorrentes(request, response) {
  if (request.method === "GET") {
    const mes = request.query.mes || "";
    if (!MES_REGEX.test(mes)) {
      return response.status(400).json({ error: "Mês inválido" });
    }

    // situacao no mês: lancado = já houve lançamento (mesmo que a previsão
    // tenha sido apagada ou concretizada); previsaoExiste = a previsão ainda
    // está em aberto
    const result = await database.query({
      text: `
        SELECT ${RETORNO},
               (l.rec_recorrente IS NOT NULL) AS lancado,
               to_char(l.rel_data AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY') AS "lancadoEm",
               (m.mov_movimento IS NOT NULL) AS "previsaoExiste"
        FROM recorrentes r
        LEFT JOIN recorrentes_lancamentos l
          ON l.rec_recorrente = r.rec_recorrente AND l.rel_mes = $1::char(7)
        LEFT JOIN movimentos m ON m.mov_movimento = l.mov_movimento
        ORDER BY r.rec_ativo DESC, r.rec_dia, r.rec_descricao
      `,
      values: [mes],
    });
    return response.status(200).json(result.rows);
  }

  if (request.method === "POST") {
    const { dados, erro } = lerRecorrente(request.body);
    if (erro) {
      return response.status(400).json({ error: erro });
    }
    try {
      const result = await database.query({
        text: `
          INSERT INTO recorrentes AS r
            (rec_descricao, rec_tipo, rec_valor, rec_dia, ori_origem, res_responsavel, con_conta, rec_ativo)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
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
        ],
      });
      return response.status(201).json(result.rows[0]);
    } catch (error) {
      return tratarErroBanco(error, response);
    }
  }

  response.setHeader("Allow", ["GET", "POST"]);
  return response.status(405).json({ error: "Método não permitido" });
}

export default recorrentes;
