export const MES_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const RETORNO = `
  r.rec_recorrente::int AS id,
  r.rec_descricao AS descricao,
  r.rec_tipo AS tipo,
  r.rec_valor::float8 AS valor,
  r.rec_dia::int AS dia,
  r.ori_origem::int AS origem,
  r.res_responsavel::int AS responsavel,
  r.con_conta::int AS conta,
  (r.rec_ativo = 'S') AS ativo
`;

export function lerRecorrente(body) {
  if (!body) return { erro: "Dados não informados" };
  const { descricao, tipo, valor, dia, origem, responsavel, conta, ativo } =
    body;

  const texto = typeof descricao === "string" ? descricao.trim() : "";
  if (!texto || texto.length > 500) return { erro: "Descrição inválida" };
  if (tipo !== "C" && tipo !== "D") {
    return { erro: "Tipo deve ser C (crédito) ou D (débito)" };
  }
  if (
    typeof valor !== "number" ||
    !Number.isFinite(valor) ||
    valor <= 0 ||
    valor >= 1e13 ||
    Math.round(valor * 100) / 100 !== valor
  ) {
    return { erro: "Valor inválido (positivo, com até 2 casas decimais)" };
  }
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
    return { erro: "Dia deve ser de 1 a 31" };
  }
  if (!Number.isInteger(conta)) return { erro: "Conta não informada" };
  if (!Number.isInteger(origem)) return { erro: "Origem não informada" };
  if (!Number.isInteger(responsavel))
    return { erro: "Responsável não informado" };
  if (typeof ativo !== "boolean") return { erro: "Informe se está ativo" };

  return {
    dados: {
      descricao: texto,
      tipo,
      valor,
      dia,
      origem,
      responsavel,
      conta,
      ativo: ativo ? "S" : "N",
    },
  };
}

export function tratarErroBanco(error, response) {
  if (error.code === "23503" || error.code === "23502") {
    return response
      .status(400)
      .json({ error: "Conta, origem ou responsável inexistente" });
  }
  console.error(error);
  return response.status(500).json({ error: "Erro ao salvar" });
}
