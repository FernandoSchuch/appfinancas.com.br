const moeda = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const cor = (v) => (v < 0 ? "var(--erro)" : "var(--texto)");

const soma = (lista, campo) =>
  Math.round(lista.reduce((t, c) => t + c[campo], 0) * 100) / 100;

// Cards com o saldo de cada conta. A guia "realizado" mostra só o saldo atual;
// a guia "previsto" acrescenta as previsões em aberto. O mesmo componente
// atende as duas, só muda o que é exibido.
export default function SaldosContas({ contas, previsto }) {
  const campo = previsto ? "previsto" : "realizado";

  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="suave">
          {previsto ? "Total previsto" : "Total atual"}
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 700,
            color: cor(soma(contas, campo)),
          }}
        >
          {moeda(soma(contas, campo))}
        </div>
      </div>

      <div className="grade-menu">
        {contas.map((c) => (
          <div className="card" key={c.conta}>
            <div className="suave">{c.descricao}</div>
            <div
              style={{ fontSize: 22, fontWeight: 700, color: cor(c[campo]) }}
            >
              {moeda(c[campo])}
            </div>
            {previsto && (
              <div className="suave" style={{ marginTop: 8, fontSize: 13 }}>
                <div>Saldo atual: {moeda(c.realizado)}</div>
                <div style={{ color: "var(--ok)" }}>
                  + Entradas previstas: {moeda(c.creditosPrevistos)}
                </div>
                <div style={{ color: "var(--erro)" }}>
                  − Saídas previstas: {moeda(c.debitosPrevistos)}
                </div>
                <div>
                  {c.quantidadePrevisoes}{" "}
                  {c.quantidadePrevisoes === 1
                    ? "previsão em aberto"
                    : "previsões em aberto"}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
