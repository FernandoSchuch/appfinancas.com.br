export const CADASTROS = {
  contas: {
    tabela: "contas_bancarias",
    id: "con_conta",
    nome: "con_descricao",
    extras: [
      {
        coluna: "con_negativo_credito",
        campo: "negativoCredito",
        tipo: "boolean",
        erro: "Informe se, no extrato, o valor negativo é crédito",
      },
      {
        coluna: "con_formato",
        campo: "formato",
        tipo: "ref",
        erro: "Formato de importação inválido",
      },
      {
        coluna: "con_exibe_saldo",
        campo: "exibeSaldo",
        tipo: "sn",
        erro: "Informe se a conta aparece nos saldos",
      },
    ],
  },
  origens: {
    tabela: "origens",
    id: "ori_origem",
    nome: "ori_descricao",
    extras: [
      {
        coluna: "ori_consta_relatorios",
        campo: "constaRelatorios",
        tipo: "sn",
        erro: "Informe se a origem consta nos relatórios",
      },
      {
        coluna: "ori_categoria",
        campo: "categoria",
        tipo: "ref",
        erro: "Categoria inválida",
      },
    ],
  },
  categorias: {
    tabela: "categorias",
    id: "cat_categoria",
    nome: "cat_descricao",
    extras: [],
    // movimentos não apontam direto para a categoria: o vínculo é pela origem
    semVinculoMovimentos: true,
  },
  responsaveis: {
    tabela: "responsaveis",
    id: "res_responsavel",
    nome: "res_nome",
    extras: [],
  },
};

export function buscarCadastro(tipo) {
  return Object.hasOwn(CADASTROS, tipo) ? CADASTROS[tipo] : null;
}

export function colunasRetorno(cadastro) {
  const extras = cadastro.extras
    .map((e) => {
      if (e.tipo === "valor") return `, ${e.coluna}::float8 AS "${e.campo}"`;
      if (e.tipo === "ref") return `, ${e.coluna}::int AS "${e.campo}"`;
      if (e.tipo === "sn") return `, (${e.coluna} = 'S') AS "${e.campo}"`;
      return `, ${e.coluna} AS "${e.campo}"`;
    })
    .join("");
  return `${cadastro.id}::int AS id, ${cadastro.nome} AS nome${extras}`;
}

export function lerCorpo(cadastro, body) {
  const nome = typeof body?.nome === "string" ? body.nome.trim() : "";
  if (!nome) return { erro: "Nome obrigatório" };
  if (nome.length > 100) return { erro: "Nome com no máximo 100 caracteres" };

  const extras = [];
  for (const e of cadastro.extras) {
    const valor = body?.[e.campo];
    if (e.tipo === "boolean" || e.tipo === "sn") {
      if (typeof valor !== "boolean") return { erro: e.erro };
      extras.push(valor);
    } else if (e.tipo === "ref") {
      // referência opcional a outro cadastro: vazio ou o código
      if (valor === null || valor === undefined) extras.push(null);
      else if (Number.isInteger(valor) && valor > 0) extras.push(valor);
      else return { erro: e.erro };
    } else if (valor === null || valor === undefined) {
      extras.push(null);
    } else if (
      typeof valor === "number" &&
      Number.isFinite(valor) &&
      valor > 0 &&
      valor < 1e13 &&
      Math.round(valor * 100) / 100 === valor
    ) {
      extras.push(valor);
    } else {
      return { erro: e.erro };
    }
  }
  return { dados: { nome, extras } };
}

// expressão SQL de cada coluna, a partir do parâmetro posicional ($1, $2...)
const EXPRESSAO = {
  boolean: (p) => `${p}::boolean`,
  valor: (p) => `${p}::numeric`,
  ref: (p) => `${p}::numeric`,
  sn: (p) => `CASE WHEN ${p}::boolean THEN 'S' ELSE 'N' END`,
};

// colunas, valores e expressões na mesma ordem; o nome é sempre o $1
export function colunasEscrita(cadastro, dados) {
  return {
    colunas: [cadastro.nome, ...cadastro.extras.map((e) => e.coluna)],
    valores: [dados.nome, ...dados.extras],
    expressoes: [
      "$1::varchar",
      ...cadastro.extras.map((e, i) => EXPRESSAO[e.tipo](`$${i + 2}`)),
    ],
  };
}
