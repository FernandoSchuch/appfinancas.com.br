import { useEffect, useState } from "react";
import SaldosContas from "componentes/SaldosContas.js";

const mesAtual = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export default function Saldos() {
  const [aba, setAba] = useState("realizado");
  const [ate, setAte] = useState(mesAtual());
  const [contas, setContas] = useState(null);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(ate)) return;
    let cancelado = false;
    setErro(null);
    fetch(`/api/v1/saldos?ate=${ate}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json();
        if (!r.ok) throw new Error(corpo.error || "Erro ao carregar os saldos");
        return corpo;
      })
      .then((d) => {
        if (!cancelado) setContas(d.contas);
      })
      .catch((e) => {
        if (!cancelado) setErro(e.message);
      });
    return () => {
      cancelado = true;
    };
  }, [ate]);

  return (
    <main>
      <h1>Saldos</h1>

      <div className="abas">
        <button
          className={aba === "realizado" ? "ativa" : ""}
          onClick={() => setAba("realizado")}
        >
          Realizado
        </button>
        <button
          className={aba === "previsto" ? "ativa" : ""}
          onClick={() => setAba("previsto")}
        >
          Previsto
        </button>
      </div>

      {aba === "previsto" && (
        <div className="filtros">
          <label>
            Previsões até o fim de:{" "}
            <input
              type="month"
              value={ate}
              onChange={(e) => setAte(e.target.value)}
            />
          </label>
        </div>
      )}

      {erro && <p className="msg erro">{erro}</p>}
      {contas && contas.length === 0 && (
        <p className="suave">Nenhuma conta cadastrada.</p>
      )}
      {contas && contas.length > 0 && (
        <SaldosContas contas={contas} previsto={aba === "previsto"} />
      )}
    </main>
  );
}
