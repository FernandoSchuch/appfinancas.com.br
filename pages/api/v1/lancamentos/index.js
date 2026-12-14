import database from "infra/database.js";
import { limitesDoMes } from "infra/periodo.js";
import { RETORNO, lerLancamento, tratarErroBanco } from "infra/lancamentos.js";

async function lancamentos(request, response) {
  if (request.method === "GET") {
    // conta é opcional: sem ela, devolve as de todas as contas
    const contaTexto = request.query.conta;
    const conta =
      contaTexto === undefined || contaTexto === "" ? null : Number(contaTexto);
    const mes = request.query.mes || "";
    const natureza = request.query.natureza;

    if (
      (conta !== null && !Number.isInteger(conta)) ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)
    ) {
      return response.status(400).json({ error: "Conta ou mês inválido" });
    }
    if (
      natureza !== undefined &&
      natureza !== "I" &&
      natureza !== "P" &&
      natureza !== "M"
    ) {
      return response.status(400).json({ error: "Natureza inválida" });
    }
    const { inicio, fim } = limitesDoMes(mes);

    // sem natureza, devolve tudo: importados, previsões e manuais
    const result = await database.query({
      text: `
        SELECT ${RETORNO}
        FROM movimentos
        WHERE ($1::numeric IS NULL OR con_conta = $1::numeric)
          AND mov_natureza::text = ANY($2::text[])
          AND mov_data >= $3::date
          AND mov_data < $4::date
        ORDER BY mov_data, mov_movimento
      `,
      values: [conta, natureza ? [natureza] : ["I", "P", "M"], inicio, fim],
    });
    return response.status(200).json(result.rows);
  }

  if (request.method === "POST") {
    const { dados, erro } = lerLancamento(request.body);
    if (erro) {
      return response.status(400).json({ error: erro });
    }

    // parcelas: repete a previsão mês a mês (compras parceladas). Só vale para
    // previsão, porque movimento manual altera o saldo na hora.
    const parcelas = request.body.parcelas ?? 1;
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 60) {
      return response
        .status(400)
        .json({ error: "Parcelas deve ser de 1 a 60" });
    }
    if (parcelas > 1 && dados.natureza !== "P") {
      return response
        .status(400)
        .json({ error: "Só previsões podem ser repetidas em parcelas" });
    }
    if (parcelas > 1 && dados.descricao.length > 490) {
      return response
        .status(400)
        .json({ error: "Descrição muito longa para numerar as parcelas" });
    }

    try {
      // um único comando: ou entram todas as parcelas, ou nenhuma. A data de
      // cada parcela soma N meses à data original (31/01 + 1 mês = 28/02)
      const result = await database.query({
        text: `
          INSERT INTO movimentos
            (mov_data, mov_valor, mov_descricao, mov_tipo, ori_origem, res_responsavel, con_conta, mov_natureza)
          SELECT ($1::date + g.n * interval '1 month')::date,
                 $2::numeric,
                 CASE WHEN $9::int > 1
                      THEN $3::text || ' (' || (g.n + 1) || '/' || $9::int || ')'
                      ELSE $3::text END,
                 $4::text, $5::int, $6::int, c.con_conta, $8::text
          FROM contas_bancarias c
          CROSS JOIN generate_series(0, $9::int - 1) AS g(n)
          WHERE c.con_conta = $7::numeric
          ORDER BY g.n
          RETURNING ${RETORNO}
        `,
        values: [
          dados.data,
          dados.valor,
          dados.descricao,
          dados.tipo,
          dados.origem,
          dados.responsavel,
          dados.conta,
          dados.natureza,
          parcelas,
        ],
      });

      if (result.rowCount === 0) {
        return response.status(400).json({ error: "Conta inexistente" });
      }
      return response
        .status(201)
        .json({ ...result.rows[0], criados: result.rowCount });
    } catch (error) {
      return tratarErroBanco(error, response);
    }
  }

  response.setHeader("Allow", ["GET", "POST"]);
  return response.status(405).json({ error: "Método não permitido" });
}

export default lancamentos;
