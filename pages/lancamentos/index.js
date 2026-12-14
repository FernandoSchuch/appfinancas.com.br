import { useEffect, useMemo, useState } from "react";
import useSituacaoFechamento from "componentes/useSituacaoFechamento.js";
import AvisoFechamento from "componentes/AvisoFechamento.js";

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
const ROTULO_NATUREZA = { I: "Importado", P: "Previsão", M: "Manual" };

// soma meses a uma data AAAA-MM-DD, ajustando ao último dia do mês quando
// preciso (31/01 + 1 mês = 28/02), como faz o servidor
function somarMeses(data, n) {
  const [ano, mes, dia] = data.split("-").map(Number);
  const total = ano * 12 + (mes - 1) + n;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const ultimo = new Date(novoAno, novoMes, 0).getDate();
  return `${novoAno}-${String(novoMes).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

const formatarData = (data) => data.split("-").reverse().join("/");

const ordenar = (lista) =>
  [...lista].sort(
    (a, b) =>
      a.data.localeCompare(b.data) ||
      a.descricao.localeCompare(b.descricao, "pt-BR", { sensitivity: "base" }),
  );

const formularioVazio = (mes, conta) => ({
  id: null,
  conta: conta || "",
  data: `${mes}-01`,
  descricao: "",
  tipo: "D",
  valor: "",
  origem: "",
  responsavel: "",
  natureza: "P",
  parcelas: "1",
});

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

function Selecao({ valor, aoMudar, lista, vazio = "Selecione..." }) {
  return (
    <select value={valor} onChange={(e) => aoMudar(e.target.value)}>
      <option value="">{vazio}</option>
      {lista.map((i) => (
        <option key={i.id} value={i.id}>
          {i.descricao}
        </option>
      ))}
    </select>
  );
}

function validarLocal(f) {
  if (f.conta === "") return "Informe a conta";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) return "Informe a data";
  if (f.descricao.trim() === "") return "Informe a descrição";
  const valor = converterValor(f.valor);
  if (!Number.isFinite(valor) || valor <= 0)
    return "Informe um valor maior que zero";
  if (f.origem === "") return "Informe a origem";
  if (f.responsavel === "") return "Informe o responsável";
  if (f.id === null && f.natureza === "P") {
    const parcelas = Number(f.parcelas);
    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 60)
      return "Parcelas deve ser de 1 a 60";
  }
  return null;
}

// texto da prévia das parcelas na janela
function resumoParcelas(form) {
  const parcelas = Number(form.parcelas);
  if (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 60)
    return "Uma única previsão.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.data)) return "";
  const valor = converterValor(form.valor);
  const total = Number.isFinite(valor)
    ? ` · total ${moeda(valor * parcelas)}`
    : "";
  return `${parcelas} previsões, de ${formatarData(form.data)} até ${formatarData(somarMeses(form.data, parcelas - 1))}${total}`;
}

// janela para criar e alterar lançamentos (previsão ou movimento manual)
function Modal({ form, setForm, listas, aoSalvar, aoFechar, ocupado, erro }) {
  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && aoFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  const mudar = (campo) => (valor) => setForm({ ...form, [campo]: valor });
  const editando = form.id !== null;

  return (
    <div className="modal-fundo" onClick={aoFechar}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ marginTop: 0 }}>
          {editando ? "Alterar lançamento" : "Novo lançamento"}
        </h3>

        {erro && <p className="msg erro">{erro}</p>}

        <div className="form-grade">
          <label>
            Natureza
            <select
              value={form.natureza}
              onChange={(e) => mudar("natureza")(e.target.value)}
            >
              <option value="P">Previsão (não altera o saldo)</option>
              <option value="M">Movimento manual (altera o saldo)</option>
            </select>
          </label>
          <label>
            Data
            <input
              type="date"
              value={form.data}
              onChange={(e) => mudar("data")(e.target.value)}
            />
          </label>
          <label className="largo">
            Nome
            <input
              autoFocus
              value={form.descricao}
              maxLength={500}
              onChange={(e) => mudar("descricao")(e.target.value)}
            />
          </label>
          <label>
            Tipo
            <select
              value={form.tipo}
              onChange={(e) => mudar("tipo")(e.target.value)}
            >
              <option value="D">Débito</option>
              <option value="C">Crédito</option>
            </select>
          </label>
          <label>
            Valor
            <input
              placeholder="Ex.: 68,84"
              inputMode="decimal"
              value={form.valor}
              onChange={(e) => mudar("valor")(e.target.value)}
            />
          </label>
          <label>
            Conta
            <Selecao
              valor={form.conta}
              aoMudar={mudar("conta")}
              lista={listas.contas}
            />
          </label>
          <label>
            Origem
            <Selecao
              valor={form.origem}
              aoMudar={mudar("origem")}
              lista={listas.origens}
            />
          </label>
          <label>
            Responsável
            <Selecao
              valor={form.responsavel}
              aoMudar={mudar("responsavel")}
              lista={listas.responsaveis}
            />
          </label>
        </div>

        {!editando && form.natureza === "P" && (
          <div className="form-grade" style={{ marginTop: 12 }}>
            <label>
              Parcelas (repete todo mês)
              <input
                type="number"
                min={1}
                max={60}
                value={form.parcelas}
                onChange={(e) => mudar("parcelas")(e.target.value)}
              />
            </label>
            <span className="suave" style={{ alignSelf: "end", fontSize: 13 }}>
              {resumoParcelas(form)}
            </span>
          </div>
        )}

        {form.natureza === "M" && (
          <p className="msg alerta">
            Movimento manual altera o saldo da conta imediatamente.
          </p>
        )}

        <div className="modal-botoes">
          <button onClick={aoFechar} disabled={ocupado}>
            Cancelar
          </button>
          <button className="primario" onClick={aoSalvar} disabled={ocupado}>
            {editando ? "Salvar" : "Incluir"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Lancamentos() {
  const [listas, setListas] = useState({
    contas: [],
    origens: [],
    responsaveis: [],
  });
  const [mes, setMes] = useState(mesAtual());
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [filtroConta, setFiltroConta] = useState("");
  const [filtroResp, setFiltroResp] = useState("");
  const [filtroNatureza, setFiltroNatureza] = useState("");
  const [filtroTexto, setFiltroTexto] = useState("");
  const [marcados, setMarcados] = useState(() => new Set());
  const [modal, setModal] = useState(null);
  const [erroModal, setErroModal] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const { situacao, bloqueio } = useSituacaoFechamento();

  useEffect(() => {
    chamar("/api/v1/listas", "GET")
      .then(setListas)
      .catch((erro) => setMensagem({ tipo: "erro", texto: erro.message }));
  }, []);

  async function atualizarListas() {
    try {
      setListas(await chamar("/api/v1/listas", "GET"));
      setMensagem({ tipo: "ok", texto: "Listas atualizadas" });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    }
  }

  // o mês e a conta vêm do servidor; responsável, natureza e nome são filtros
  // locais, aplicados na hora
  async function recarregar(mesConsulta = mes, contaConsulta = filtroConta) {
    if (!/^\d{4}-\d{2}$/.test(mesConsulta)) return;
    const consulta = contaConsulta ? `&conta=${contaConsulta}` : "";
    setCarregando(true);
    try {
      const dados = await chamar(
        `/api/v1/lancamentos?mes=${mesConsulta}${consulta}`,
        "GET",
      );
      setItens(dados);
      setMarcados(new Set());
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    recarregar(mes, filtroConta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes, filtroConta]);

  const nomeDe = (lista, id) => lista.find((i) => i.id === id)?.descricao ?? id;

  const visiveis = useMemo(() => {
    const texto = filtroTexto.trim().toLowerCase();
    return ordenar(itens).filter(
      (i) =>
        (filtroResp === "" || String(i.responsavel) === filtroResp) &&
        (filtroNatureza === "" || i.natureza === filtroNatureza) &&
        (texto === "" || i.descricao.toLowerCase().includes(texto)),
    );
  }, [itens, filtroResp, filtroNatureza, filtroTexto]);

  // importados e manuais de mês encerrado não podem ser apagados nem alterados
  const travado = (item) =>
    item.natureza !== "P" && Boolean(bloqueio(item.data.slice(0, 7)));

  const selecionaveis = visiveis.filter((i) => !travado(i));
  // só conta o que está visível: marcas escondidas por um filtro não valem
  const selecionados = visiveis.filter((i) => marcados.has(i.id));
  const todosMarcados =
    selecionaveis.length > 0 && selecionaveis.every((i) => marcados.has(i.id));

  function alternar(id) {
    setMarcados((atuais) => {
      const novo = new Set(atuais);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function alternarTodos() {
    setMarcados(
      todosMarcados ? new Set() : new Set(selecionaveis.map((i) => i.id)),
    );
  }

  const somar = (lista, tipo) =>
    lista.filter((i) => i.tipo === tipo).reduce((s, i) => s + i.valor, 0);

  async function executar(acao, textoOk) {
    setOcupado(true);
    setMensagem(null);
    try {
      await acao();
      if (textoOk) setMensagem({ tipo: "ok", texto: textoOk });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: erro.message });
    } finally {
      setOcupado(false);
    }
  }

  function excluirLista(lista) {
    if (lista.length === 0) return;
    const porNatureza = ["I", "P", "M"]
      .map((n) => [n, lista.filter((i) => i.natureza === n).length])
      .filter(([, qtd]) => qtd > 0)
      .map(([n, qtd]) => `${qtd} ${ROTULO_NATUREZA[n].toLowerCase()}`)
      .join(", ");
    const afetaSaldo = lista.some((i) => i.natureza !== "P");
    const creditos = somar(lista, "C");
    const debitos = somar(lista, "D");
    const texto =
      `Excluir ${lista.length} ${lista.length === 1 ? "lançamento" : "lançamentos"} de ${formatarMes(mes)}?\n` +
      `(${porNatureza})\n` +
      `Créditos ${moeda(creditos)} · Débitos ${moeda(debitos)}` +
      (afetaSaldo
        ? "\n\nO saldo das contas será ajustado (importados e manuais)."
        : "") +
      "\n\nEsta ação não pode ser desfeita.";
    if (!window.confirm(texto)) return;

    executar(
      async () => {
        await chamar("/api/v1/lancamentos/excluir", "POST", {
          ids: lista.map((i) => i.id),
          mes,
          conta: filtroConta ? Number(filtroConta) : null,
        });
        await recarregar();
      },
      `${lista.length} ${lista.length === 1 ? "lançamento excluído" : "lançamentos excluídos"}`,
    );
  }

  function abrirNovo() {
    setErroModal(null);
    setModal(formularioVazio(mes, filtroConta));
  }

  function abrirEdicao(item) {
    setErroModal(null);
    setModal({
      id: item.id,
      conta: String(item.conta),
      data: item.data,
      descricao: item.descricao,
      tipo: item.tipo,
      valor: String(item.valor).replace(".", ","),
      origem: String(item.origem),
      responsavel: String(item.responsavel),
      natureza: item.natureza,
      naturezaOriginal: item.natureza,
      dataOriginal: item.data,
    });
  }

  async function salvarModal() {
    const erro = validarLocal(modal);
    if (erro) {
      setErroModal(erro);
      return;
    }
    const bloqueado = [modal.data, modal.dataOriginal]
      .filter(Boolean)
      .map((d) => d.slice(0, 7))
      .map((m) =>
        modal.natureza === "M" || modal.naturezaOriginal === "M"
          ? bloqueio(m)
          : null,
      )
      .find(Boolean);
    if (bloqueado) {
      setErroModal(bloqueado);
      return;
    }
    if (
      modal.naturezaOriginal &&
      modal.natureza !== modal.naturezaOriginal &&
      !window.confirm(
        "Mudar a natureza altera o saldo da conta: o movimento manual entra no saldo, a previsão não. Continuar?",
      )
    )
      return;

    const corpo = {
      conta: Number(modal.conta),
      data: modal.data,
      descricao: modal.descricao,
      tipo: modal.tipo,
      valor: Math.round(converterValor(modal.valor) * 100) / 100,
      origem: Number(modal.origem),
      responsavel: Number(modal.responsavel),
      natureza: modal.natureza,
    };
    if (modal.id === null && modal.natureza === "P") {
      corpo.parcelas = Number(modal.parcelas);
    }

    setOcupado(true);
    setErroModal(null);
    try {
      const salvo =
        modal.id === null
          ? await chamar("/api/v1/lancamentos", "POST", corpo)
          : await chamar(`/api/v1/lancamentos/${modal.id}`, "PUT", corpo);
      const mesSalvo = salvo.data.slice(0, 7);
      setModal(null);
      setMensagem({
        tipo: "ok",
        texto:
          modal.id === null
            ? salvo.criados > 1
              ? `${salvo.criados} previsões incluídas (parcelas)`
              : "Lançamento incluído"
            : "Lançamento alterado",
      });
      if (mesSalvo !== mes) setMes(mesSalvo);
      else await recarregar();
    } catch (erro) {
      setErroModal(erro.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main>
      <h1>Lançamentos</h1>
      <AvisoFechamento situacao={situacao} />

      <div className="filtros">
        <label>
          Mês:{" "}
          <input
            type="month"
            value={mes}
            onChange={(e) => e.target.value && setMes(e.target.value)}
          />
        </label>
        <label>
          Conta:{" "}
          <Selecao
            valor={filtroConta}
            aoMudar={setFiltroConta}
            lista={listas.contas}
            vazio="Todas"
          />
        </label>
        <label>
          Responsável:{" "}
          <Selecao
            valor={filtroResp}
            aoMudar={setFiltroResp}
            lista={listas.responsaveis}
            vazio="Todos"
          />
        </label>
        <label>
          Natureza:{" "}
          <select
            value={filtroNatureza}
            onChange={(e) => setFiltroNatureza(e.target.value)}
          >
            <option value="">Todas</option>
            <option value="I">Importado</option>
            <option value="P">Previsão</option>
            <option value="M">Manual</option>
          </select>
        </label>
        <input
          placeholder="Buscar pelo nome"
          value={filtroTexto}
          onChange={(e) => setFiltroTexto(e.target.value)}
        />
        <button onClick={atualizarListas}>Atualizar listas</button>
        <button
          className="primario"
          style={{ marginLeft: "auto" }}
          onClick={abrirNovo}
        >
          + Novo lançamento
        </button>
      </div>

      {mensagem && (
        <p className={`msg ${mensagem.tipo === "ok" ? "ok" : "erro"}`}>
          {mensagem.texto}
        </p>
      )}

      <p className="suave">
        {carregando
          ? "Carregando..."
          : `${visiveis.length} de ${itens.length} lançamentos em ${formatarMes(mes)} · Créditos ${moeda(somar(visiveis, "C"))} · Débitos ${moeda(somar(visiveis, "D"))}`}
      </p>

      {selecionados.length > 0 && (
        <div className="barra-selecao">
          <span>
            <strong>{selecionados.length}</strong> selecionados · Créditos{" "}
            {moeda(somar(selecionados, "C"))} · Débitos{" "}
            {moeda(somar(selecionados, "D"))}
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setMarcados(new Set())} disabled={ocupado}>
              Limpar seleção
            </button>
            <button
              className="perigo"
              onClick={() => excluirLista(selecionados)}
              disabled={ocupado}
            >
              Excluir selecionados ({selecionados.length})
            </button>
          </span>
        </div>
      )}

      <div className="rolagem">
        <table>
          <thead>
            <tr>
              <th style={{ width: 36 }}>
                <input
                  type="checkbox"
                  checked={todosMarcados}
                  onChange={alternarTodos}
                  disabled={selecionaveis.length === 0 || ocupado}
                  title="Selecionar todos os que aparecem"
                  aria-label="Selecionar todos"
                />
              </th>
              <th>Natureza</th>
              <th>Data</th>
              <th>Nome</th>
              <th>Conta</th>
              <th>Tipo</th>
              <th style={{ textAlign: "right" }}>Valor</th>
              <th>Origem</th>
              <th>Responsável</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((item) => {
              const bloqueada = travado(item);
              return (
                <tr
                  key={item.id}
                  style={
                    marcados.has(item.id)
                      ? { background: "var(--fundo-neutro)" }
                      : undefined
                  }
                >
                  <td>
                    <input
                      type="checkbox"
                      checked={marcados.has(item.id)}
                      onChange={() => alternar(item.id)}
                      disabled={bloqueada || ocupado}
                      title={bloqueada ? "Mês encerrado" : ""}
                      aria-label={`Selecionar ${item.descricao}`}
                    />
                  </td>
                  <td>
                    <span className={`etiqueta ${item.natureza}`}>
                      {ROTULO_NATUREZA[item.natureza]}
                    </span>
                  </td>
                  <td>{item.data}</td>
                  <td>{item.descricao}</td>
                  <td>{nomeDe(listas.contas, item.conta)}</td>
                  <td>{rotuloTipo(item.tipo)}</td>
                  <td style={{ textAlign: "right" }}>{moeda(item.valor)}</td>
                  <td>{nomeDe(listas.origens, item.origem)}</td>
                  <td>{nomeDe(listas.responsaveis, item.responsavel)}</td>
                  <td className="acoes">
                    {item.natureza !== "I" && (
                      <button
                        onClick={() => abrirEdicao(item)}
                        disabled={ocupado || bloqueada}
                        title={bloqueada ? "Mês encerrado" : ""}
                      >
                        Editar
                      </button>
                    )}
                    <button
                      className="perigo"
                      onClick={() => excluirLista([item])}
                      disabled={ocupado || bloqueada}
                      title={bloqueada ? "Mês encerrado" : ""}
                    >
                      Excluir
                    </button>
                  </td>
                </tr>
              );
            })}
            {!carregando && visiveis.length === 0 && (
              <tr>
                <td colSpan={10} className="suave">
                  Nenhum lançamento encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal
          form={modal}
          setForm={setModal}
          listas={listas}
          aoSalvar={salvarModal}
          aoFechar={() => !ocupado && setModal(null)}
          ocupado={ocupado}
          erro={erroModal}
        />
      )}
    </main>
  );
}
