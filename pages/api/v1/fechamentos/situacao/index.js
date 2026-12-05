import { situacaoFechamento } from "infra/fechamentos.js";

async function situacao(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", ["GET"]);
    return response.status(405).json({ error: "Método não permitido" });
  }

  const s = await situacaoFechamento();
  return response.status(200).json({
    ultimoFechado: s.ultimo,
    mesAberto: s.mesAberto,
  });
}

export default situacao;
