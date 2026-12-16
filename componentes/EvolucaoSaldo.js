import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatarMes } from "infra/bloqueio-mes.js";

const CORES = [
  "#6cb6ff",
  "#e3b341",
  "#bc8cff",
  "#ff9e64",
  "#4cc9f0",
  "#f78fb3",
];

const SUFIXO = " (prev.)";
const NAO_CONTA = ["rotulo", "total", "totalPrev", "prev"];

const moeda = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Evolução do somatório dos saldos das contas escolhidas, mês a mês, a partir
// dos saldos gravados nos encerramentos.
export default function EvolucaoSaldo({ meses, contasSel }) {
  const [montado, setMontado] = useState(false);
  const [dados, setDados] = useState(null);
  const [incluirAtual, setIncluirAtual] = useState(true);
  const [porConta, setPorConta] = useState(false);
  const [considerarPrevisoes, setConsiderarPrevisoes] = useState(false);
  const [projecao, setProjecao] = useState([]);
  const [erro, setErro] = useState(null);

  const chaveContas = contasSel.join(",");

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (chaveContas === "") {
      setDados(null);
      return;
    }
    let cancelado = false;
    setErro(null);

    const params = new URLSearchParams({
      meses: String(meses),
      contas: chaveContas,
    });
    fetch(`/api/v1/relatorios/evolucao-saldo?${params}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json();
        if (!r.ok)
          throw new Error(corpo.error || "Erro ao carregar a evolução");
        return corpo;
      })
      .then((d) => {
        if (!cancelado) setDados(d);
      })
      .catch((e) => {
        if (!cancelado) setErro(e.message);
      });

    return () => {
      cancelado = true;
    };
  }, [meses, chaveContas]);

  useEffect(() => {
    if (!considerarPrevisoes || chaveContas === "") {
      setProjecao([]);
      return;
    }
    let cancelado = false;
    const d = new Date();
    const de = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const params = new URLSearchParams({
      projecao: "1",
      de,
      contas: chaveContas,
    });
    fetch(`/api/v1/saldos?${params}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json();
        if (!r.ok) throw new Error(corpo.error || "Erro ao carregar previsões");
        return corpo;
      })
      .then((d) => {
        if (!cancelado) setProjecao(d.meses);
      })
      .catch((e) => {
        if (!cancelado) setErro(e.message);
      });
    return () => {
      cancelado = true;
    };
  }, [considerarPrevisoes, chaveContas]);

  const pontos = [];
  if (dados) {
    for (const m of dados.meses) {
      pontos.push({
        rotulo: formatarMes(m.mes),
        total: m.total,
        ...Object.fromEntries(m.contas.map((c) => [c.descricao, c.saldo])),
      });
    }
    if (incluirAtual && dados.meses.length > 0 && dados.atual) {
      pontos.push({
        rotulo: "Atual",
        total: dados.atual.total,
        // a linha tracejada da projeção parte do saldo atual
        ...(projecao.length > 0 ? { totalPrev: dados.atual.total } : {}),
        ...Object.fromEntries(
          dados.atual.contas.map((c) => [c.descricao, c.saldo]),
        ),
        ...(projecao.length > 0
          ? Object.fromEntries(
              dados.atual.contas.map((c) => [
                `${c.descricao}${SUFIXO}`,
                c.saldo,
              ]),
            )
          : {}),
      });
    }
    if (considerarPrevisoes && dados.meses.length > 0) {
      for (const m of projecao) {
        pontos.push({
          rotulo: `${formatarMes(m.mes)} (prev.)`,
          prev: true,
          totalPrev: m.total,
          ...Object.fromEntries(
            m.contas.map((c) => [`${c.descricao}${SUFIXO}`, c.saldo]),
          ),
        });
      }
    }
  }

  const nomesContas = [
    ...new Set(
      pontos.flatMap((p) =>
        Object.keys(p).filter(
          (k) => !NAO_CONTA.includes(k) && !k.endsWith(SUFIXO),
        ),
      ),
    ),
  ];

  return (
    <section>
      <h2>Evolução do saldo</h2>

      {erro && <p className="msg erro">{erro}</p>}

      {dados && dados.meses.length === 0 && (
        <p className="suave">
          Nenhum mês encerrado ainda nas contas escolhidas. O gráfico aparece
          depois do primeiro encerramento, em Fechamento do mês.
        </p>
      )}

      {pontos.length > 0 && (
        <>
          <div className="filtros">
            <label>
              <input
                type="checkbox"
                checked={incluirAtual}
                onChange={(e) => setIncluirAtual(e.target.checked)}
              />{" "}
              Incluir o saldo atual
            </label>
            <label>
              <input
                type="checkbox"
                checked={considerarPrevisoes}
                onChange={(e) => setConsiderarPrevisoes(e.target.checked)}
              />{" "}
              Considerar previsões
            </label>
            <label>
              <input
                type="checkbox"
                checked={porConta}
                onChange={(e) => setPorConta(e.target.checked)}
              />{" "}
              Uma linha por conta
            </label>
          </div>

          {montado && (
            <div className="card" style={{ width: "100%", height: 340 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pontos}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="rotulo" />
                  <YAxis tickFormatter={(v) => v.toLocaleString("pt-BR")} />
                  <Tooltip formatter={(v) => moeda(v)} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="total"
                    name="Total das contas"
                    stroke="#5fd18a"
                    strokeWidth={3}
                    dot
                  />
                  {considerarPrevisoes && (
                    <Line
                      type="monotone"
                      dataKey="totalPrev"
                      name="Total previsto"
                      stroke="#5fd18a"
                      strokeWidth={3}
                      strokeDasharray="6 4"
                      dot
                    />
                  )}
                  {porConta &&
                    nomesContas.map((nome, i) => (
                      <Line
                        key={nome}
                        type="monotone"
                        dataKey={nome}
                        stroke={CORES[i % CORES.length]}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    ))}
                  {porConta &&
                    considerarPrevisoes &&
                    nomesContas.map((nome, i) => (
                      <Line
                        key={`${nome}${SUFIXO}`}
                        type="monotone"
                        dataKey={`${nome}${SUFIXO}`}
                        name={`${nome}${SUFIXO}`}
                        stroke={CORES[i % CORES.length]}
                        strokeWidth={1.5}
                        strokeDasharray="6 4"
                        dot={false}
                        legendType="none"
                      />
                    ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <table style={{ marginTop: 16 }}>
            <thead>
              <tr>
                <th>Mês</th>
                {nomesContas.map((nome) => (
                  <th key={nome} style={{ textAlign: "right" }}>
                    {nome}
                  </th>
                ))}
                <th style={{ textAlign: "right" }}>Total</th>
                <th style={{ textAlign: "right" }}>Variação</th>
              </tr>
            </thead>
            <tbody>
              {pontos.map((p, i) => {
                const totalDe = (x) => x.total ?? x.totalPrev;
                const variacao =
                  i > 0
                    ? Math.round((totalDe(p) - totalDe(pontos[i - 1])) * 100) /
                      100
                    : null;
                return (
                  <tr
                    key={p.rotulo}
                    style={
                      p.prev
                        ? { fontStyle: "italic", opacity: 0.85 }
                        : undefined
                    }
                  >
                    <td>{p.rotulo}</td>
                    {nomesContas.map((nome) => (
                      <td key={nome} style={{ textAlign: "right" }}>
                        {(p[nome] ?? p[`${nome}${SUFIXO}`]) === undefined
                          ? "—"
                          : moeda(p[nome] ?? p[`${nome}${SUFIXO}`])}
                      </td>
                    ))}
                    <td style={{ textAlign: "right" }}>
                      <strong>{moeda(totalDe(p))}</strong>
                    </td>
                    <td
                      style={{
                        textAlign: "right",
                        color:
                          variacao === null
                            ? "var(--texto-suave)"
                            : variacao >= 0
                              ? "var(--ok)"
                              : "var(--erro)",
                      }}
                    >
                      {variacao === null ? "—" : moeda(variacao)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
