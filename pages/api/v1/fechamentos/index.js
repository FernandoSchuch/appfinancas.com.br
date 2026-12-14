import database from "infra/database.js";
import { limitesDoMes } from "infra/periodo.js";
import {
  MES_REGEX,
  formatarMes,
  motivoNaoEncerrar,
  situacaoFechamento,
} from "infra/fechamentos.js";

async function fechamentos(request, response) {
  if (request.method === "GET") {
    const situacao = await situacaoFechamento();

    const lista = await database.query(`
      SELECT f.fec_mes AS mes,
             f.fec_data AS "fechadoEm",
             COALESCE(SUM(s.fes_saldo), 0)::float8 AS total,
             COALESCE(
               json_agg(
                 json_build_object(
                   'conta', s.con_conta::int,
                   'descricao', c.con_descricao,
                   'saldo', s.fes_saldo::float8
                 ) ORDER BY c.con_descricao
               ) FILTER (WHERE s.con_conta IS NOT NULL),
               '[]'::json
             ) AS saldos
      FROM fechamentos f
      LEFT JOIN fechamentos_saldos s ON s.fec_mes = f.fec_mes
      LEFT JOIN contas_bancarias c ON c.con_conta = s.con_conta
      GROUP BY f.fec_mes, f.fec_data
      ORDER BY f.fec_mes DESC
    `);

    return response.status(200).json({
      ultimoFechado: situacao.ultimo,
      mesAberto: situacao.mesAberto,
      mesAtual: situacao.mesAtual,
      sugestaoPrimeiro: situacao.primeiroComMovimento,
      fechamentos: lista.rows.map((f) => ({ ...f, mes: f.mes.trim() })),
    });
  }

  if (request.method === "POST") {
    const mes = request.body?.mes;
    if (typeof mes !== "string" || !MES_REGEX.test(mes)) {
      return response.status(400).json({ error: "Mês inválido" });
    }

    const situacao = await situacaoFechamento();
    const motivo = motivoNaoEncerrar(mes, situacao);
    if (motivo) {
      return response.status(409).json({ error: motivo });
    }

    const { fim } = limitesDoMes(mes);

    // só encerra com todas as previsões do mês (e de meses anteriores)
    // concretizadas ou apagadas
    const abertas = await database.query({
      text: `
        SELECT count(*)::int AS quantidade,
               to_char(min(mov_data), 'YYYY-MM') AS "primeiroMes"
        FROM movimentos
        WHERE mov_natureza = 'P' AND mov_data < $1::date
      `,
      values: [fim],
    });
    if (abertas.rows[0].quantidade > 0) {
      const { quantidade, primeiroMes } = abertas.rows[0];
      const onde =
        primeiroMes === mes
          ? ""
          : quantidade === 1
            ? ` (em ${formatarMes(primeiroMes)})`
            : ` (a mais antiga em ${formatarMes(primeiroMes)})`;
      return response.status(409).json({
        error:
          quantidade === 1
            ? `Há 1 previsão em aberto até ${formatarMes(mes)}${onde}. Associe-a a um movimento na importação ou apague-a em Lançamentos.`
            : `Há ${quantidade} previsões em aberto até ${formatarMes(mes)}${onde}. Associe-as a movimentos na importação ou apague-as em Lançamentos.`,
      });
    }

    try {
      // um único comando: registra o encerramento e o saldo de cada conta no
      // fim do mês (créditos menos débitos de tudo que movimenta saldo até
      // o último dia do mês). Ou grava tudo, ou nada.
      await database.query({
        text: `
          WITH novo AS (
            INSERT INTO fechamentos (fec_mes) VALUES ($1::char(7)) RETURNING fec_mes
          ),
          saldos AS (
            SELECT c.con_conta,
                   COALESCE(SUM(CASE WHEN m.mov_tipo = 'C' THEN m.mov_valor ELSE -m.mov_valor END), 0) AS saldo
            FROM contas_bancarias c
            LEFT JOIN movimentos m
              ON m.con_conta = c.con_conta
             AND m.mov_natureza <> 'P'
             AND m.mov_data < $2::date
            GROUP BY c.con_conta
          )
          INSERT INTO fechamentos_saldos (fec_mes, con_conta, fes_saldo)
          SELECT $1::char(7), s.con_conta, s.saldo FROM saldos s
        `,
        values: [mes, fim],
      });
    } catch (error) {
      if (error.code === "23505") {
        return response
          .status(409)
          .json({ error: `O mês ${formatarMes(mes)} já está encerrado` });
      }
      console.error(error);
      return response.status(500).json({ error: "Erro ao encerrar o mês" });
    }

    return response.status(201).json({ mes });
  }

  response.setHeader("Allow", ["GET", "POST"]);
  return response.status(405).json({ error: "Método não permitido" });
}

export default fechamentos;
