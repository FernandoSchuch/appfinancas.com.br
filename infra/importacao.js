// Leitura genérica de arquivos CSV de extratos e faturas.
// Funções puras, sem dependências: rodam no navegador (leitura do arquivo e
// assistente de formatos) e podem ser testadas fora do Next.

export const SEPARADORES = {
  virgula: ",",
  ponto_virgula: ";",
  tab: "\t",
  barra: "|",
};

export const CODIFICACOES = ["auto", "utf-8", "windows-1252"];

export const FORMATOS_DATA = {
  "dd/mm/aaaa": {
    regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T].*)?$/,
    ordem: ["d", "m", "a"],
  },
  "dd/mm/aa": {
    regex: /^(\d{1,2})\/(\d{1,2})\/(\d{2})(?:[ T].*)?$/,
    ordem: ["d", "m", "a"],
  },
  "mm/dd/aaaa": {
    regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T].*)?$/,
    ordem: ["m", "d", "a"],
  },
  "aaaa-mm-dd": {
    regex: /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/,
    ordem: ["a", "m", "d"],
  },
  "dd-mm-aaaa": {
    regex: /^(\d{1,2})-(\d{1,2})-(\d{4})(?:[ T].*)?$/,
    ordem: ["d", "m", "a"],
  },
  "dd.mm.aaaa": {
    regex: /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ T].*)?$/,
    ordem: ["d", "m", "a"],
  },
};

export const FORMATOS_VALOR = ["virgula", "ponto"];

const TAMANHO_MAXIMO_DESCRICAO = 500;

const normalizar = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const linhaVazia = (linha) => linha.every((c) => c === "");

// Decodifica os bytes do arquivo. No modo automático tenta UTF-8 e, se houver
// bytes inválidos, usa Windows-1252 (comum em exportações de bancos).
export function decodificar(buffer, codificacao = "auto") {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let texto;
  let usada = codificacao;

  if (codificacao === "auto" || codificacao === "utf-8") {
    try {
      texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      usada = "utf-8";
    } catch {
      if (codificacao === "utf-8") {
        texto = new TextDecoder("utf-8").decode(bytes);
      } else {
        texto = new TextDecoder("windows-1252").decode(bytes);
        usada = "windows-1252";
      }
    }
  } else {
    texto = new TextDecoder(codificacao).decode(bytes);
  }
  return { texto: texto.replace(/^\uFEFF/, ""), codificacaoUsada: usada };
}

// conta o caractere só fora das aspas (valores como "1.234,56" não contam)
function contarForaDasAspas(linha, caractere) {
  let total = 0;
  let dentro = false;
  for (const c of linha) {
    if (c === '"') dentro = !dentro;
    else if (!dentro && c === caractere) total++;
  }
  return total;
}

// Escolhe o separador que aparece a mesma quantidade de vezes no maior número
// de linhas. Linhas de título ou de rodapé, com contagem diferente, não pesam.
export function detectarSeparador(texto) {
  const linhas = texto
    .split(/\r\n|\r|\n/)
    .filter((l) => l.trim() !== "")
    .slice(0, 40);
  let melhor = "virgula";
  let melhorPontos = 0;

  for (const [nome, caractere] of Object.entries(SEPARADORES)) {
    const contagens = linhas
      .map((l) => contarForaDasAspas(l, caractere))
      .filter((n) => n > 0);
    if (contagens.length === 0) continue;

    const frequencias = new Map();
    for (const n of contagens)
      frequencias.set(n, (frequencias.get(n) || 0) + 1);
    let moda = 0;
    let vezes = 0;
    for (const [n, f] of frequencias) {
      if (f > vezes || (f === vezes && n > moda)) {
        moda = n;
        vezes = f;
      }
    }
    const pontos = vezes * 1000 + moda;
    if (pontos > melhorPontos) {
      melhor = nome;
      melhorPontos = pontos;
    }
  }
  return melhor;
}

// Divide o texto em linhas e colunas, respeitando aspas (inclusive aspas
// duplas escapadas e quebras de linha dentro de um campo entre aspas).
// Aceita fim de linha \n, \r\n e só \r.
export function lerLinhasCsv(texto, separador) {
  const linhas = [];
  let linha = [];
  let campo = "";
  let entreAspas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreAspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          entreAspas = false;
        }
      } else {
        campo += c;
      }
    } else if (c === '"' && campo.trim() === "") {
      campo = "";
      entreAspas = true;
    } else if (c === separador) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else {
      campo += c;
    }
  }
  if (campo !== "" || linha.length > 0) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas.map((l) => l.map((s) => s.trim()));
}

// Devolve a data como AAAA-MM-DD, ou null se não bater com o formato.
export function converterData(texto, formato) {
  const definicao = FORMATOS_DATA[formato];
  const partes =
    definicao &&
    String(texto ?? "")
      .trim()
      .match(definicao.regex);
  if (!partes) return null;

  const campos = {};
  definicao.ordem.forEach((chave, i) => {
    campos[chave] = Number(partes[i + 1]);
  });
  const ano = campos.a < 100 ? 2000 + campos.a : campos.a;
  const { m: mes, d: dia } = campos;

  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    data.getUTCFullYear() !== ano ||
    data.getUTCMonth() !== mes - 1 ||
    data.getUTCDate() !== dia
  ) {
    return null;
  }
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// Aceita "R$", espaços, sinal na frente ou atrás, parênteses e o menos tipográfico.
export function converterValor(texto, formatoValor) {
  let t = String(texto ?? "")
    .replace(/[\s\u00a0]/g, "")
    .replace(/R\$/gi, "")
    .replace(/[\u2212\u2013]/g, "-");
  if (t === "") return NaN;

  let sinal = 1;
  if (/^\(.*\)$/.test(t)) {
    sinal = -1;
    t = t.slice(1, -1);
  }
  if (t.endsWith("-")) {
    sinal = -1;
    t = t.slice(0, -1);
  }
  if (t.startsWith("-")) {
    sinal = -1;
    t = t.slice(1);
  } else if (t.startsWith("+")) {
    t = t.slice(1);
  }

  t =
    formatoValor === "virgula"
      ? t.replace(/\./g, "").replace(",", ".")
      : t.replace(/,/g, "");

  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(t)) return NaN;
  const n = sinal * Number(t);
  return n === 0 ? 0 : n;
}

// Lê o texto do arquivo conforme o formato. Devolve o mesmo formato que a tela
// de importação já usa: { linhas, erros, ignoradas, mes, mesesDisponiveis }.
// negativoCredito só é usado quando débito e crédito vêm em colunas separadas.
// Com formato.multilinha, linhas sem data complementam o lançamento anterior
// (ou são ignoradas, como totais e rodapés) e linhas sem valor são ignoradas.
export function lerComFormato(
  texto,
  formato,
  { negativoCredito = false } = {},
) {
  const resultado = {
    linhas: [],
    erros: [],
    ignoradas: [],
    mes: "",
    mesesDisponiveis: [],
    colunas: null,
  };

  const nomeSeparador =
    formato.separador === "auto" ? detectarSeparador(texto) : formato.separador;
  const separador = SEPARADORES[nomeSeparador];
  if (!separador) {
    resultado.erros.push("Separador do formato inválido");
    return resultado;
  }

  const todas = lerLinhasCsv(texto, separador);
  let posicao = Math.max(0, Number(formato.linhasPular) || 0);

  let cabecalho = null;
  if (formato.cabecalho) {
    while (posicao < todas.length && linhaVazia(todas[posicao])) posicao++;
    cabecalho = todas[posicao];
    posicao++;
    if (!cabecalho) {
      resultado.erros.push("Arquivo sem cabeçalho");
      return resultado;
    }
    resultado.colunas = cabecalho;
  }

  const cabecalhoNormalizado = cabecalho ? cabecalho.map(normalizar) : [];
  const problemas = [];
  const resolver = (especificacao, rotulo) => {
    if (cabecalho) {
      const indice = cabecalhoNormalizado.indexOf(normalizar(especificacao));
      if (indice < 0) {
        problemas.push(
          `Coluna "${especificacao}" (${rotulo}) não encontrada no cabeçalho. Colunas do arquivo: ${cabecalho.filter(Boolean).join(", ")}`,
        );
      }
      return indice;
    }
    const numero = Number(especificacao);
    if (!Number.isInteger(numero) || numero < 1) {
      problemas.push(
        `Número de coluna inválido para ${rotulo}: "${especificacao}"`,
      );
      return -1;
    }
    return numero - 1;
  };

  const iData = resolver(formato.colData, "data");
  const iDescricao = resolver(formato.colDescricao, "descrição");
  let iValor = -1;
  let iDebito = -1;
  let iCredito = -1;
  if (formato.valorModo === "separado") {
    iDebito = resolver(formato.colDebito, "débito");
    iCredito = resolver(formato.colCredito, "crédito");
  } else {
    iValor = resolver(formato.colValor, "valor");
  }
  if (problemas.length > 0) {
    resultado.erros.push(...problemas);
    return resultado;
  }

  const ignorar = (formato.ignorar || []).map((t) => normalizar(t));
  const multilinha = Boolean(formato.multilinha);
  let ultimo = null;

  for (let r = posicao; r < todas.length; r++) {
    const linha = todas[r];
    if (linhaVazia(linha)) continue;
    const n = r + 1;

    const descricaoCompleta = (linha[iDescricao] ?? "").trim();
    const textoValor =
      formato.valorModo === "separado"
        ? [linha[iDebito], linha[iCredito]].filter(Boolean).join(" / ")
        : (linha[iValor] ?? "");
    const temValor = textoValor !== "";

    if (multilinha) {
      if (!converterData(linha[iData], formato.formatoData)) {
        const semData = (linha[iData] ?? "") === "";
        if (semData && descricaoCompleta && !temValor && ultimo) {
          ultimo.descricao = `${ultimo.descricao} - ${descricaoCompleta}`.slice(
            0,
            TAMANHO_MAXIMO_DESCRICAO,
          );
        } else {
          resultado.ignoradas.push(
            `Linha ${n}: ${descricaoCompleta || linha.filter(Boolean).join(" ")} (sem data)`,
          );
          ultimo = null;
        }
        continue;
      }
      if (!temValor) {
        resultado.ignoradas.push(
          `Linha ${n}: ${descricaoCompleta} (sem valor)`,
        );
        ultimo = null;
        continue;
      }
    }

    if (ignorar.includes(normalizar(descricaoCompleta))) {
      resultado.ignoradas.push(
        `Linha ${n}: ${descricaoCompleta} (${textoValor})`,
      );
      ultimo = null;
      continue;
    }

    const data = converterData(linha[iData], formato.formatoData);
    if (!data) {
      resultado.erros.push(
        `Linha ${n}: data inválida ("${linha[iData] ?? ""}"; formato esperado ${formato.formatoData})`,
      );
      continue;
    }
    if (!descricaoCompleta) {
      resultado.erros.push(`Linha ${n}: descrição vazia`);
      continue;
    }

    let valor;
    if (formato.valorModo === "separado") {
      const debito = converterValor(linha[iDebito], formato.formatoValor);
      const credito = converterValor(linha[iCredito], formato.formatoValor);
      const temDebito = Number.isFinite(debito) && debito !== 0;
      const temCredito = Number.isFinite(credito) && credito !== 0;
      if (temDebito === temCredito) {
        resultado.erros.push(
          `Linha ${n}: informe só um valor, no débito ou no crédito`,
        );
        continue;
      }
      const modulo = Math.abs(temCredito ? credito : debito);
      // o sinal segue a convenção da conta: negativo é crédito ou débito
      const positivoEhCredito = !negativoCredito;
      valor = temCredito === positivoEhCredito ? modulo : -modulo;
    } else {
      valor = converterValor(linha[iValor], formato.formatoValor);
      if (!Number.isFinite(valor)) {
        resultado.erros.push(
          `Linha ${n}: valor inválido ("${linha[iValor] ?? ""}"; formato esperado ${formato.formatoValor === "virgula" ? "1.234,56" : "1234.56"})`,
        );
        continue;
      }
    }

    ultimo = {
      data,
      descricao: descricaoCompleta.slice(0, TAMANHO_MAXIMO_DESCRICAO),
      valor,
      origem: "",
      responsavel: "",
      previsao: null,
    };
    resultado.linhas.push(ultimo);
  }

  if (resultado.erros.length === 0 && resultado.linhas.length === 0) {
    resultado.erros.push("Arquivo sem transações");
  }

  // meses encontrados; quando há mais de um, quem chama escolhe qual importar
  const contagem = new Map();
  for (const l of resultado.linhas) {
    const mes = l.data.slice(0, 7);
    contagem.set(mes, (contagem.get(mes) || 0) + 1);
  }
  resultado.mesesDisponiveis = [...contagem.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, quantidade]) => ({ mes, quantidade }));
  resultado.mes =
    resultado.mesesDisponiveis.length === 1
      ? resultado.mesesDisponiveis[0].mes
      : "";
  return resultado;
}

// Fica só com os movimentos do mês escolhido (AAAA-MM). Os de outros meses
// viram um aviso na lista de ignoradas.
export function filtrarMes(resultado, mes) {
  const linhas = resultado.linhas.filter((l) => l.data.slice(0, 7) === mes);
  const fora = resultado.linhas.length - linhas.length;
  const ignoradas =
    fora > 0
      ? [
          ...resultado.ignoradas,
          `${fora} movimento${fora > 1 ? "s" : ""} de outros meses não ${fora > 1 ? "serão importados" : "será importado"} agora`,
        ]
      : resultado.ignoradas;
  return {
    ...resultado,
    linhas,
    ignoradas,
    mes,
    mesesDisponiveis: [{ mes, quantidade: linhas.length }],
  };
}

// Propõe um formato a partir de um arquivo de amostra (usado pelo assistente).
export function detectarFormato(texto) {
  const avisos = [];
  const separador = detectarSeparador(texto);
  const brutas = lerLinhasCsv(texto, SEPARADORES[separador]);
  const todas = brutas
    .map((linha, indiceBruto) => ({ linha, indiceBruto }))
    .filter((x) => !linhaVazia(x.linha));
  if (todas.length === 0) return null;

  const pareceData = (s) =>
    Object.keys(FORMATOS_DATA).some((f) => converterData(s, f));
  const pareceNumero = (s) =>
    Number.isFinite(converterValor(s, "virgula")) ||
    Number.isFinite(converterValor(s, "ponto"));
  const preenchidas = (l) => l.filter((c) => c !== "").length;

  // primeira linha de dados: a primeira com uma data e ao menos duas células preenchidas
  let indiceDados = todas.findIndex(
    (x) => x.linha.some(pareceData) && preenchidas(x.linha) >= 2,
  );
  if (indiceDados < 0) indiceDados = Math.min(1, todas.length - 1);

  // a linha logo acima é o cabeçalho; linhas de título antes dela são puladas
  let cabecalho = false;
  let linhasPular = todas[indiceDados].indiceBruto;
  if (indiceDados > 0) {
    const anterior = todas[indiceDados - 1];
    if (!anterior.linha.some(pareceData) && preenchidas(anterior.linha) >= 2) {
      cabecalho = true;
      linhasPular = anterior.indiceBruto;
    }
  } else {
    linhasPular = todas[0].indiceBruto;
  }

  const linhaCabecalho = cabecalho ? todas[indiceDados - 1].linha : null;
  const dados = todas.slice(indiceDados, indiceDados + 40).map((x) => x.linha);
  const largura = Math.max(
    ...dados.map((l) => l.length),
    linhaCabecalho?.length ?? 0,
  );

  const valoresDe = (c) => dados.map((l) => l[c] ?? "").filter((v) => v !== "");
  const fracao = (valores, teste) =>
    valores.length === 0 ? 0 : valores.filter(teste).length / valores.length;
  const nomeColuna = (c) => (cabecalho ? linhaCabecalho[c] : String(c + 1));
  const nomesNormalizados = cabecalho ? linhaCabecalho.map(normalizar) : [];

  // data
  let indiceData = -1;
  for (let c = 0; c < largura && indiceData < 0; c++) {
    if (fracao(valoresDe(c), pareceData) >= 0.6) indiceData = c;
  }
  let formatoData = "dd/mm/aaaa";
  if (indiceData >= 0) {
    let melhor = 0;
    for (const f of Object.keys(FORMATOS_DATA)) {
      const acertos = valoresDe(indiceData).filter((v) =>
        converterData(v, f),
      ).length;
      if (acertos > melhor) {
        melhor = acertos;
        formatoData = f;
      }
    }
  } else {
    avisos.push("Não encontrei a coluna da data");
  }

  // valor: uma coluna com sinal ou débito e crédito separados
  let valorModo = "unico";
  let indiceValor = -1;
  let indiceDebito = -1;
  let indiceCredito = -1;

  if (cabecalho) {
    indiceDebito = nomesNormalizados.findIndex((n) => n.includes("debito"));
    indiceCredito = nomesNormalizados.findIndex((n) => n.includes("credito"));
    if (
      indiceDebito >= 0 &&
      indiceCredito >= 0 &&
      indiceDebito !== indiceCredito
    ) {
      valorModo = "separado";
    } else {
      indiceDebito = -1;
      indiceCredito = -1;
    }
  }

  if (valorModo === "unico") {
    let melhorPontos = -1;
    for (let c = 0; c < largura; c++) {
      if (c === indiceData) continue;
      const valores = valoresDe(c);
      if (valores.length === 0 || fracao(valores, pareceNumero) < 0.6) continue;
      let pontos = 0;
      if (
        cabecalho &&
        /valor|amount|quantia|montante|value/.test(nomesNormalizados[c])
      )
        pontos += 100;
      if (valores.some((v) => /[.,]\d{1,2}$/.test(v.replace(/\s/g, ""))))
        pontos += 10;
      if (pontos > melhorPontos) {
        melhorPontos = pontos;
        indiceValor = c;
      }
    }
    if (indiceValor < 0) avisos.push("Não encontrei a coluna do valor");
  }

  // formato do número: vírgula ou ponto como separador decimal
  const colunasValor =
    valorModo === "separado" ? [indiceDebito, indiceCredito] : [indiceValor];
  const amostrasValor = colunasValor
    .filter((c) => c >= 0)
    .flatMap((c) => valoresDe(c))
    .map((v) => v.replace(/[\s\u00a0]/g, ""));
  const comVirgula = amostrasValor.filter((v) =>
    /,\d{1,2}\)?-?$/.test(v),
  ).length;
  const comPonto = amostrasValor.filter((v) =>
    /\.\d{1,2}\)?-?$/.test(v),
  ).length;
  const formatoValor = comPonto > comVirgula ? "ponto" : "virgula";

  // descrição: a coluna de texto mais provável entre as que sobraram
  const usadas = new Set([
    indiceData,
    indiceValor,
    indiceDebito,
    indiceCredito,
  ]);
  let indiceDescricao = -1;
  let melhorPontosDescricao = -1;
  for (let c = 0; c < largura; c++) {
    if (usadas.has(c)) continue;
    const valores = valoresDe(c);
    if (valores.length === 0) continue;
    const media = valores.reduce((s, v) => s + v.length, 0) / valores.length;
    const pontos =
      (cabecalho &&
      /descri|titulo|title|historico|lancamento|memo|detalhe/.test(
        nomesNormalizados[c],
      )
        ? 1000
        : 0) + media;
    if (pontos > melhorPontosDescricao) {
      melhorPontosDescricao = pontos;
      indiceDescricao = c;
    }
  }
  if (indiceDescricao < 0) avisos.push("Não encontrei a coluna da descrição");

  // linhas sem data depois do primeiro lançamento (complementos, totais, rodapés)
  const multilinha =
    indiceData >= 0 && dados.some((l) => !pareceData(l[indiceData] ?? ""));

  return {
    formato: {
      nome: "",
      codificacao: "auto",
      separador,
      cabecalho,
      linhasPular,
      colData: indiceData >= 0 ? nomeColuna(indiceData) : "",
      colDescricao: indiceDescricao >= 0 ? nomeColuna(indiceDescricao) : "",
      valorModo,
      colValor:
        valorModo === "unico" && indiceValor >= 0
          ? nomeColuna(indiceValor)
          : "",
      colDebito: valorModo === "separado" ? nomeColuna(indiceDebito) : "",
      colCredito: valorModo === "separado" ? nomeColuna(indiceCredito) : "",
      formatoData,
      formatoValor,
      multilinha,
      ignorar: [],
    },
    avisos,
  };
}
