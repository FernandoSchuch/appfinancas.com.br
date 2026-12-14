import database from "infra/database.js";
import { MES_REGEX } from "infra/recorrentes.js";
import { limitesDoMes } from "infra/periodo.js";

async function lancar(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", ["POST"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const mes = request.body?.mes;
  if (typeof mes !== "string" || !MES_REGEX.test(mes)) {
    return response.status(400).json({ error: "Mês inválido" });
  }
  const { inicio } = limitesDoMes(mes);

  try {
    // um único comando: cria as previsões dos itens ativos ainda não lançados
    // no mês e registra o lançamento de cada um. Se algo falhar (inclusive um
    // segundo clique ao mesmo tempo, barrado pela chave de
    // recorrentes_lancamentos), nada é gravado.
    const result = await database.query({
      text: `
        WITH pendentes AS (
          SELECT r.*,
                 nextval('seq_movimentos') AS novo_mov,
                 $2::date + (LEAST(
                   r.rec_dia,
                   EXTRACT(day FROM ($2::date + interval '1 month')::date - 1)::int
                 ) - 1) AS data
          FROM recorrentes r
          WHERE r.rec_ativo = 'S'
            AND NOT EXISTS (
              SELECT 1 FROM recorrentes_lancamentos l
              WHERE l.rec_recorrente = r.rec_recorrente AND l.rel_mes = $1::char(7)
            )
        ),
        previsoes AS (
          INSERT INTO movimentos
            (mov_movimento, mov_data, mov_valor, mov_descricao, mov_tipo,
             ori_origem, res_responsavel, con_conta, mov_natureza)
          SELECT novo_mov, data, rec_valor, rec_descricao, rec_tipo,
                 ori_origem, res_responsavel, con_conta, 'P'
          FROM pendentes
          RETURNING mov_movimento
        )
        INSERT INTO recorrentes_lancamentos (rec_recorrente, rel_mes, mov_movimento)
        SELECT rec_recorrente, $1::char(7), novo_mov FROM pendentes
      `,
      values: [mes, inicio],
    });
    return response.status(201).json({ lancadas: result.rowCount });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({
        error:
          "Esse mês acabou de ser lançado em outro lugar. Atualize a tela.",
      });
    }
    console.error(error);
    return response.status(500).json({ error: "Erro ao lançar as previsões" });
  }
}

export default lancar;
