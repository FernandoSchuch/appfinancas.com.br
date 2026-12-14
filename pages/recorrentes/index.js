import { useEffect, useState } from "react";
import Link from "next/link";

function converterValor(texto) {
  const t = String(texto).replace(/\s/g, "");
  if (t === "") return NaN;
  const normalizado = t.includes(",")
    ? t.replace(/\./g, "").replace(",", ".")
    : t;
  return Number(normalizado);
}

const moeda = (v) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const formatarMes = (mes) => `${mes.slice(5)}/${mes.slice(0, 4)}`;
const mesAtual = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
};
const rotuloTipo = (tipo) => (tipo === "C" ? "Crédito" : "Débito");

const formularioVazio = {
  descricao: "",
  tipo: "D",
  valor: "",
  dia: "1",
  conta: "",
  origem: "",
  responsavel: "",
  ativo: true,
};

async function chamar(url, metodo, corpo) {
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

function Selecao({ valor, aoMudar, lista }) {
  return (
    <select value={valor} onChange={(e) => aoMudar(e.target.value)}>
      <option value="">Selecione...</option>
      {lista.map((i) => (
        <option key={i.id} value={i.id}>
          {i.descricao}
        </option>
      ))}
    </select>
  );
}

function validarLocal(f) {
  if (f.descricao.trim() === "") return "Informe a descrição";
  const valor = converterValor(f.valor);
  if (!Number.isFinite(valor) || valor <= 0)
    return "Informe um valor maior que zero";
  const dia = Number(f.dia);
  if (!Number.isInteger(dia) || dia < 1 || dia > 31)
    return "O dia deve ser de 1 a 31";
  if (f.conta === "") return "Informe a conta";
  if (f.origem === "") return "Informe a origem";
  if (f.responsavel === "") return "Informe o responsável";
  return null;
}

function paraCorpo(f) {
  return {
    descricao: f.descricao,
    tipo: f.tipo,
    valor: Math.round(converterValor(f.valor) * 100) / 100,
    dia: Number(f.dia),
    conta: Number(f.conta),
    origem: Number(f.origem),
    responsavel: Number(f.responsavel),
    ativo: f.ativo,
  };
}

export default function Recorrentes() {
  const [listas, setListas] = useState({
    contas: [],
    origens: [],
    responsaveis: [],
  });
  const [mes, setMes] = useState(mesAtual());
  const [itens, setItens] = useState([]);
  const [form, setForm] = useState(formularioVazio);
  const [editandoId, setEditandoId] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    chamar("/api/v1/listas", "GET")
      .then(setListas)
      .catch((erro) => setMensagem({ tipo: "erro", texto: erro.message }));
  }, []);

  async function recarregar(mesConsulta = mes) {
    if (!/^\d{4}-\d{2}$/.test(mesConsulta)) return;
    try {
      setItens(await chamar(`/api/v1/recorrentes?mes=${mesConsulta}`, "GET"));
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    }
  }

  useEffect(() => {
    recarregar(mes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  async function executar(acao, sucesso) {
    setOcupado(true);
    setMensagem(null);
    try {
      await acao();
      if (sucesso) setMensagem({ tipo: "ok", texto: sucesso });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    } finally {
      setOcupado(false);
    }
  }

  const nomeDe = (lista, id) =>
    lista.find((i) => i.id === id)?.descricao ?? "—";

  const pendentes = itens.filter((i) => i.ativo && !i.lancado);

  function lancarPendentes() {
    if (
      !window.confirm(
        `Lançar ${pendentes.length} ${pendentes.length === 1 ? "previsão" : "previsões"} em ${formatarMes(mes)}?`,
      )
    )
      return;
    executar(async () => {
      const r = await chamar("/api/v1/recorrentes/lancar", "POST", { mes });
      await recarregar();
      setMensagem({
        tipo: "ok",
        texto: `${r.lancadas} ${r.lancadas === 1 ? "previsão lançada" : "previsões lançadas"} em ${formatarMes(mes)}`,
      });
    });
  }

  function salvar() {
    const erro = validarLocal(form);
    if (erro) {
      setMensagem({ tipo: "erro", texto: erro });
      return;
    }
    executar(
      async () => {
        if (editandoId === null) {
          await chamar("/api/v1/recorrentes", "POST", paraCorpo(form));
        } else {
          await chamar(
            `/api/v1/recorrentes/${editandoId}`,
            "PUT",
            paraCorpo(form),
          );
        }
        setForm(formularioVazio);
        setEditandoId(null);
        await recarregar();
      },
      editandoId === null ? "Item incluído" : "Item alterado",
    );
  }

  function editar(item) {
    setEditandoId(item.id);
    setForm({
      descricao: item.descricao,
      tipo: item.tipo,
      valor: String(item.valor).replace(".", ","),
      dia: String(item.dia),
      conta: String(item.conta),
      origem: String(item.origem),
      responsavel: String(item.responsavel),
      ativo: item.ativo,
    });
    setMensagem(null);
  }

  function cancelarEdicao() {
    setEditandoId(null);
    setForm(formularioVazio);
  }

  function excluir(item) {
    if (
      !window.confirm(
        `Excluir "${item.descricao}" da lista?\nAs previsões já lançadas continuam.`,
      )
    )
      return;
    executar(async () => {
      await chamar(`/api/v1/recorrentes/${item.id}`, "DELETE");
      if (editandoId === item.id) cancelarEdicao();
      await recarregar();
    }, "Item excluído");
  }

  function liberar(item) {
    if (
      !window.confirm(
        `Liberar "${item.descricao}" para ser lançado de novo em ${formatarMes(mes)}?`,
      )
    )
      return;
    executar(async () => {
      await chamar("/api/v1/recorrentes/liberar", "POST", {
        id: item.id,
        mes,
      });
      await recarregar();
    }, "Item liberado");
  }

  function situacao(item) {
    if (!item.ativo) return "Inativo";
    if (!item.lancado) return "Pendente";
    return item.previsaoExiste
      ? `Lançado em ${item.lancadoEm}`
      : `Lançado em ${item.lancadoEm} (previsão apagada ou concretizada)`;
  }

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <p>
        <Link href="/">← Voltar ao menu</Link>
      </p>
      <h1>Lançamentos recorrentes</h1>
      <p style={{ color: "var(--texto-suave)", maxWidth: 720 }}>
        Lista das despesas e receitas que viram previsão todo mês. Cada item só
        pode ser lançado uma vez por mês.
      </p>

      {mensagem && (
        <p
          style={{
            color: mensagem.tipo === "erro" ? "var(--erro)" : "var(--ok)",
          }}
        >
          {mensagem.texto}
        </p>
      )}

      <h2>Lançar no mês</h2>
      <p>
        <label>
          Mês:{" "}
          <input
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
          />
        </label>{" "}
        <button
          onClick={lancarPendentes}
          disabled={ocupado || pendentes.length === 0}
        >
          Lançar pendentes ({pendentes.length})
        </button>
      </p>
      {pendentes.length === 0 && itens.some((i) => i.ativo) && (
        <p style={{ color: "var(--ok)" }}>
          Tudo lançado em {formatarMes(mes)}.
        </p>
      )}

      <h2>{editandoId === null ? "Novo item" : "Alterar item"}</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, maxWidth: 900 }}>
        <input
          placeholder="Descrição"
          value={form.descricao}
          maxLength={500}
          onChange={(e) => setForm({ ...form, descricao: e.target.value })}
        />
        <select
          value={form.tipo}
          onChange={(e) => setForm({ ...form, tipo: e.target.value })}
        >
          <option value="D">Débito</option>
          <option value="C">Crédito</option>
        </select>
        <input
          placeholder="Valor"
          value={form.valor}
          size={10}
          onChange={(e) => setForm({ ...form, valor: e.target.value })}
        />
        <label>
          Dia{" "}
          <input
            type="number"
            min={1}
            max={31}
            value={form.dia}
            style={{ width: 60 }}
            onChange={(e) => setForm({ ...form, dia: e.target.value })}
          />
        </label>
        <Selecao
          valor={form.conta}
          lista={listas.contas}
          aoMudar={(v) => setForm({ ...form, conta: v })}
        />
        <Selecao
          valor={form.origem}
          lista={listas.origens}
          aoMudar={(v) => setForm({ ...form, origem: v })}
        />
        <Selecao
          valor={form.responsavel}
          lista={listas.responsaveis}
          aoMudar={(v) => setForm({ ...form, responsavel: v })}
        />
        <label>
          <input
            type="checkbox"
            checked={form.ativo}
            onChange={(e) => setForm({ ...form, ativo: e.target.checked })}
          />{" "}
          Ativo
        </label>
        <button onClick={salvar} disabled={ocupado}>
          {editandoId === null ? "Incluir" : "Salvar"}
        </button>
        {editandoId !== null && (
          <button onClick={cancelarEdicao} disabled={ocupado}>
            Cancelar
          </button>
        )}
      </div>
      <p style={{ color: "var(--texto-suave)", fontSize: 14 }}>
        Em meses com menos dias, o dia 31 vira o último dia do mês.
      </p>

      <h2>Lista</h2>
      {itens.length === 0 ? (
        <p>Nenhum item cadastrado.</p>
      ) : (
        <table cellPadding={6} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th>Descrição</th>
              <th>Tipo</th>
              <th style={{ textAlign: "right" }}>Valor</th>
              <th>Dia</th>
              <th>Conta</th>
              <th>Origem</th>
              <th>Responsável</th>
              <th>Situação em {formatarMes(mes)}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {itens.map((item) => (
              <tr
                key={item.id}
                style={{
                  borderTop: "1px solid var(--borda)",
                  opacity: item.ativo ? 1 : 0.6,
                }}
              >
                <td>{item.descricao}</td>
                <td>{rotuloTipo(item.tipo)}</td>
                <td style={{ textAlign: "right" }}>{moeda(item.valor)}</td>
                <td>{item.dia}</td>
                <td>{nomeDe(listas.contas, item.conta)}</td>
                <td>{nomeDe(listas.origens, item.origem)}</td>
                <td>{nomeDe(listas.responsaveis, item.responsavel)}</td>
                <td
                  style={{
                    color:
                      item.ativo && !item.lancado ? "var(--alerta)" : "inherit",
                  }}
                >
                  {situacao(item)}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button onClick={() => editar(item)} disabled={ocupado}>
                    Editar
                  </button>{" "}
                  <button onClick={() => excluir(item)} disabled={ocupado}>
                    Excluir
                  </button>
                  {item.lancado && !item.previsaoExiste && (
                    <>
                      {" "}
                      <button onClick={() => liberar(item)} disabled={ocupado}>
                        Liberar de novo
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
