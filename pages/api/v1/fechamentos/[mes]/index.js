import database from "infra/database.js";
import {
  MES_REGEX,
  formatarMes,
  situacaoFechamento,
} from "infra/fechamentos.js";

// Reabre (desfaz o encerramento de) um mês. Só o último mês encerrado pode ser
// reaberto; para mexer num mês anterior, reabre-se do mais recente para trás.
async function reabrir(request, response) {
  if (request.method !== "DELETE") {
    response.setHeader("Allow", ["DELETE"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const mes = request.query.mes || "";
  if (!MES_REGEX.test(mes)) {
    return response.status(400).json({ error: "Mês inválido" });
  }

  const encerrado = await database.query({
    text: "SELECT 1 FROM fechamentos WHERE fec_mes = $1::char(7)",
    values: [mes],
  });
  if (encerrado.rowCount === 0) {
    return response
      .status(404)
      .json({ error: `O mês ${formatarMes(mes)} não está encerrado` });
  }

  const situacao = await situacaoFechamento();
  if (mes !== situacao.ultimo) {
    return response.status(409).json({
      error: `Reabra primeiro o mês ${formatarMes(situacao.ultimo)}: os encerramentos são desfeitos do mais recente para o mais antigo`,
    });
  }

  // os saldos gravados do mês saem junto (exclusão em cascata)
  await database.query({
    text: "DELETE FROM fechamentos WHERE fec_mes = $1::char(7)",
    values: [mes],
  });
  return response.status(204).end();
}

export default reabrir;
