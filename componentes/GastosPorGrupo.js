import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatarMes } from "infra/bloqueio-mes.js";

const CORES = [
  "#6cb6ff",
  "#e3b341",
  "#5fd18a",
  "#bc8cff",
  "#ff9e64",
  "#4cc9f0",
  "#f78fb3",
  "#a3be8c",
  "#9aa4af",
];

const LIMITE_GRUPOS = 8;

const moeda = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const mesAtual = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// Gráfico empilhado por mês, com um segmento por categoria ou por origem.
export default function GastosPorGrupo({
  meses,
  contasSel,
  considerarPrevisoes,
  somenteQueConstam,
}) {
  const [montado, setMontado] = useState(false);
  const [agrupar, setAgrupar] = useState("categoria");
  const [tipo, setTipo] = useState("D");
  const [mostrarTodos, setMostrarTodos] = useState(false);
  const [dados, setDados] = useState(null);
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
      ate: mesAtual(),
      contas: chaveContas,
      tipo,
      agrupar,
      previsoes: considerarPrevisoes ? "1" : "0",
      filtrar: somenteQueConstam ? "1" : "0",
    });
    fetch(`/api/v1/relatorios/por-grupo?${params}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json();
        if (!r.ok)
          throw new Error(corpo.error || "Erro ao carregar o relatório");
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
  }, [
    meses,
    chaveContas,
    tipo,
    agrupar,
    considerarPrevisoes,
    somenteQueConstam,
  ]);

  // os maiores grupos ficam separados e o resto vira "Demais"
  let grupos = dados ? dados.grupos : [];
  const mudouTudo = grupos.length > LIMITE_GRUPOS && !mostrarTodos;
  if (mudouTudo) {
    const principais = grupos.slice(0, LIMITE_GRUPOS);
    const resto = grupos.slice(LIMITE_GRUPOS);
    const demais = {
      id: "demais",
      nome: "Demais",
      valores: dados.meses.map(
        (_, i) =>
          Math.round(resto.reduce((soma, g) => soma + g.valores[i], 0) * 100) /
          100,
      ),
      total:
        Math.round(resto.reduce((soma, g) => soma + g.total, 0) * 100) / 100,
    };
    grupos = [...principais, demais];
  }

  const linhasGrafico = dados
    ? dados.meses.map((mes, i) => ({
        rotulo: formatarMes(mes),
        ...Object.fromEntries(grupos.map((g) => [g.nome, g.valores[i]])),
      }))
    : [];

  const totaisDoMes = dados
    ? dados.meses.map(
        (_, i) =>
          Math.round(grupos.reduce((soma, g) => soma + g.valores[i], 0) * 100) /
          100,
      )
    : [];

  const rotuloTipo = tipo === "D" ? "Débitos" : "Créditos";
  const rotuloGrupo = agrupar === "categoria" ? "Categoria" : "Origem";

  return (
    <section>
      <h2>
        {rotuloTipo} por {agrupar === "categoria" ? "categoria" : "origem"} e
        mês
      </h2>

      <div
        style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 12 }}
      >
        <label>
          Agrupar por:{" "}
          <select value={agrupar} onChange={(e) => setAgrupar(e.target.value)}>
            <option value="categoria">Categoria</option>
            <option value="origem">Origem</option>
          </select>
        </label>
        <label>
          Mostrar:{" "}
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="D">Débitos (gastos)</option>
            <option value="C">Créditos (ganhos)</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={mostrarTodos}
            onChange={(e) => setMostrarTodos(e.target.checked)}
          />{" "}
          Mostrar todos (sem juntar em &quot;Demais&quot;)
        </label>
      </div>

      {erro && <p style={{ color: "var(--erro)" }}>{erro}</p>}

      {dados && dados.grupos.length === 0 && (
        <p style={{ color: "var(--texto-suave)" }}>
          Nenhum movimento neste período com as contas e filtros escolhidos.
        </p>
      )}

      {dados && grupos.length > 0 && (
        <>
          {montado && (
            <div style={{ width: "100%", height: 340 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={linhasGrafico}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="rotulo" />
                  <YAxis tickFormatter={(v) => v.toLocaleString("pt-BR")} />
                  <Tooltip formatter={(v) => moeda(v)} />
                  <Legend />
                  {grupos.map((g, i) => (
                    <Bar
                      key={g.nome}
                      dataKey={g.nome}
                      stackId="empilhado"
                      fill={CORES[i % CORES.length]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div style={{ overflowX: "auto", marginTop: 16 }}>
            <table cellPadding={8} style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ textAlign: "left" }}>
                  <th>{rotuloGrupo}</th>
                  {dados.meses.map((mes) => (
                    <th key={mes} style={{ textAlign: "right" }}>
                      {formatarMes(mes)}
                    </th>
                  ))}
                  <th style={{ textAlign: "right" }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((g) => (
                  <tr
                    key={g.nome}
                    style={{ borderTop: "1px solid var(--borda)" }}
                  >
                    <td>{g.nome}</td>
                    {g.valores.map((v, i) => (
                      <td key={i} style={{ textAlign: "right" }}>
                        {v === 0 ? "—" : moeda(v)}
                      </td>
                    ))}
                    <td style={{ textAlign: "right" }}>
                      <strong>{moeda(g.total)}</strong>
                    </td>
                  </tr>
                ))}
                <tr style={{ borderTop: "2px solid var(--borda)" }}>
                  <td>
                    <strong>Total</strong>
                  </td>
                  {totaisDoMes.map((v, i) => (
                    <td key={i} style={{ textAlign: "right" }}>
                      <strong>{moeda(v)}</strong>
                    </td>
                  ))}
                  <td style={{ textAlign: "right" }}>
                    <strong>
                      {moeda(totaisDoMes.reduce((s, v) => s + v, 0))}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
