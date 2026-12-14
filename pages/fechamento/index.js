import { useEffect, useState } from "react";
import Link from "next/link";

const moeda = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const formatarMes = (mes) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

async function chamar(url, metodo = "GET", corpo) {
  const resposta = await fetch(url, {
    method: metodo,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = resposta.status === 204 ? null : await resposta.json();
  if (!resposta.ok) throw new Error(dados?.error || "Erro na operação");
  return dados;
}

export default function Fechamento() {
  const [dados, setDados] = useState(null);
  const [primeiroMes, setPrimeiroMes] = useState("");
  const [previa, setPrevia] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    try {
      const d = await chamar("/api/v1/fechamentos");
      setDados(d);
      setPrimeiroMes((atual) => atual || d.sugestaoPrimeiro || d.mesAtual);
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  // com algum mês encerrado, o próximo a encerrar é sempre o mês aberto;
  // no primeiro encerramento a pessoa escolhe o mês
  const mesParaEncerrar = dados
    ? dados.ultimoFechado
      ? dados.mesAberto
      : primeiroMes
    : "";

  useEffect(() => {
    let cancelado = false;
    setPrevia(null);
    if (!mesParaEncerrar) return;

    chamar(`/api/v1/fechamentos/previa?mes=${mesParaEncerrar}`)
      .then((p) => {
        if (!cancelado) setPrevia(p);
      })
      .catch((erro) => {
        if (!cancelado) setMensagem({ tipo: "erro", texto: erro.message });
      });

    return () => {
      cancelado = true;
    };
  }, [mesParaEncerrar]);

  async function executar(acao) {
    setOcupado(true);
    setMensagem(null);
    try {
      const texto = await acao();
      setMensagem({ tipo: "ok", texto });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    } finally {
      setOcupado(false);
    }
  }

  function encerrar() {
    const rotulo = formatarMes(mesParaEncerrar);
    const ok = window.confirm(
      `Encerrar ${rotulo}?\n\nDepois disso, não será possível lançar, alterar ou apagar movimentos de ${rotulo} nem de meses anteriores, até reabrir o encerramento.`,
    );
    if (!ok) return;

    executar(async () => {
      await chamar("/api/v1/fechamentos", "POST", { mes: mesParaEncerrar });
      await carregar();
      return `Mês ${rotulo} encerrado. Os saldos das contas foram gravados.`;
    });
  }

  function reabrir(mes) {
    const rotulo = formatarMes(mes);
    const ok = window.confirm(
      `Reabrir ${rotulo}?\n\nO mês volta a aceitar lançamentos e os saldos gravados dele serão apagados. Ao encerrar de novo, os saldos são calculados outra vez.`,
    );
    if (!ok) return;

    executar(async () => {
      await chamar(`/api/v1/fechamentos/${mes}`, "DELETE");
      await carregar();
      return `Mês ${rotulo} reaberto.`;
    });
  }

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <p>
        <Link href="/">← Voltar ao menu</Link>
      </p>
      <h1>Fechamento do mês</h1>

      {mensagem && (
        <p
          style={{
            color: mensagem.tipo === "ok" ? "var(--ok)" : "var(--erro)",
          }}
        >
          {mensagem.texto}
        </p>
      )}

      {dados && (
        <>
          <p>
            {dados.ultimoFechado ? (
              <>
                Último mês encerrado:{" "}
                <strong>{formatarMes(dados.ultimoFechado)}</strong> ·
                Lançamentos liberados a partir de{" "}
                <strong>{formatarMes(dados.mesAberto)}</strong>
              </>
            ) : (
              "Nenhum mês encerrado ainda. Enquanto não houver encerramento, nenhum mês fica bloqueado."
            )}
          </p>

          <h2>Encerrar mês</h2>

          {!dados.ultimoFechado && (
            <p>
              <label>
                Mês a encerrar primeiro:{" "}
                <input
                  type="month"
                  value={primeiroMes}
                  onChange={(e) => setPrimeiroMes(e.target.value)}
                />
              </label>
            </p>
          )}

          {previa && (
            <>
              {!previa.permitido && (
                <p style={{ color: "var(--erro)" }}>{previa.motivo}</p>
              )}
              {previa.permitido && !previa.mesTerminado && (
                <p style={{ color: "var(--alerta)" }}>
                  O mês {formatarMes(previa.mes)} ainda não terminou. Você pode
                  encerrá-lo, mas movimentos com data nele deixam de ser
                  aceitos.
                </p>
              )}
              {previa.previsoesAbertas > 0 && (
                <p style={{ color: "var(--erro)" }}>
                  Há {previa.previsoesAbertas}{" "}
                  {previa.previsoesAbertas === 1 ? "previsão" : "previsões"} em
                  aberto até {formatarMes(previa.mes)}. Para encerrar, associe{" "}
                  {previa.previsoesAbertas === 1
                    ? "a previsão"
                    : "as previsões"}{" "}
                  a movimentos na importação ou apague em{" "}
                  <Link href="/lancamentos">Lançamentos</Link>.
                </p>
              )}

              <p>
                Saldo de cada conta no fim de{" "}
                <strong>{formatarMes(previa.mes)}</strong>:
              </p>
              <table cellPadding={6} style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ textAlign: "left" }}>
                    <th>Conta</th>
                    <th>Movimentos no mês</th>
                    <th style={{ textAlign: "right" }}>Saldo no fim do mês</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.contas.map((c) => (
                    <tr
                      key={c.conta}
                      style={{ borderTop: "1px solid var(--borda)" }}
                    >
                      <td>{c.descricao}</td>
                      <td style={{ textAlign: "right" }}>{c.movimentos}</td>
                      <td style={{ textAlign: "right" }}>{moeda(c.saldo)}</td>
                    </tr>
                  ))}
                  <tr style={{ borderTop: "2px solid var(--borda)" }}>
                    <td>
                      <strong>Total</strong>
                    </td>
                    <td></td>
                    <td style={{ textAlign: "right" }}>
                      <strong>{moeda(previa.total)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>

              <p>
                <button
                  onClick={encerrar}
                  disabled={
                    ocupado || !previa.permitido || previa.previsoesAbertas > 0
                  }
                >
                  Encerrar {formatarMes(previa.mes)}
                </button>
              </p>
            </>
          )}

          <h2>Meses encerrados</h2>
          {dados.fechamentos.length === 0 && <p>Nenhum ainda.</p>}
          {dados.fechamentos.length > 0 && (
            <>
              <p style={{ color: "var(--texto-suave)", maxWidth: 720 }}>
                Para alterar um mês anterior, reabra os encerramentos do mais
                recente para trás, até chegar nele.
              </p>
              <table cellPadding={6} style={{ borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ textAlign: "left" }}>
                    <th>Mês</th>
                    <th>Encerrado em</th>
                    <th style={{ textAlign: "right" }}>Total</th>
                    <th>Saldo por conta</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {dados.fechamentos.map((f, i) => (
                    <tr
                      key={f.mes}
                      style={{ borderTop: "1px solid var(--borda)" }}
                    >
                      <td>{formatarMes(f.mes)}</td>
                      <td>{new Date(f.fechadoEm).toLocaleString("pt-BR")}</td>
                      <td style={{ textAlign: "right" }}>{moeda(f.total)}</td>
                      <td>
                        {f.saldos
                          .map((s) => `${s.descricao}: ${moeda(s.saldo)}`)
                          .join(" · ")}
                      </td>
                      <td>
                        {i === 0 && (
                          <button
                            onClick={() => reabrir(f.mes)}
                            disabled={ocupado}
                          >
                            Reabrir
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </main>
  );
}
