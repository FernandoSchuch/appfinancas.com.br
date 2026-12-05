import { useCallback, useEffect, useState } from "react";
import { bloqueioDoMes } from "infra/bloqueio-mes.js";

// Busca o mês aberto e o último mês encerrado, e responde se um mês está
// bloqueado para movimentos que mexem no saldo.
export default function useSituacaoFechamento() {
  const [situacao, setSituacao] = useState(null);

  const recarregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/v1/fechamentos/situacao", {
        cache: "no-store",
      });
      const dados = await resposta.json();
      if (resposta.ok) setSituacao(dados);
    } catch {
      // sem a situação, quem barra é o banco
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  const bloqueio = (mes) => bloqueioDoMes(mes, situacao);

  return { situacao, recarregar, bloqueio };
}
