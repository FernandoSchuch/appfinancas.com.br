import { useEffect, useState } from "react";
import Link from "next/link";

const TELAS = [
  {
    href: "/importar",
    icone: "📥",
    titulo: "Importar CSV",
    descricao:
      "Importa o extrato ou a fatura de uma conta e classifica os movimentos",
  },
  {
    href: "/lancamentos",
    icone: "📝",
    titulo: "Lançamentos",
    descricao:
      "Todos os movimentos do mês: filtrar, incluir, alterar e excluir",
  },
  {
    href: "/recorrentes",
    icone: "🔁",
    titulo: "Lançamentos recorrentes",
    descricao:
      "Lista do que vira previsão todo mês, sem esquecer nem lançar duas vezes",
  },
  {
    href: "/saldos",
    icone: "💰",
    titulo: "Saldos",
    descricao: "Saldo atual de cada conta e saldo previsto com as previsões",
  },
  {
    href: "/fechamento",
    icone: "✅",
    titulo: "Fechamento do mês",
    descricao: "Encerra o mês e grava o saldo das contas",
  },
  {
    href: "/relatorios",
    icone: "📊",
    titulo: "Relatórios",
    descricao: "Créditos e débitos, evolução do saldo e gastos por categoria",
  },
  {
    href: "/cadastros",
    icone: "🗂️",
    titulo: "Cadastros",
    descricao: "Contas bancárias, origens, categorias e responsáveis",
  },
  {
    href: "/formatos",
    icone: "⚙️",
    titulo: "Formatos de importação",
    descricao: "Define como ler o CSV de cada banco ou cartão",
  },
];

export default function Menu() {
  const [pendencias, setPendencias] = useState(null);

  useEffect(() => {
    fetch("/api/v1/recorrentes/pendencias", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setPendencias)
      .catch(() => {});
  }, []);

  return (
    <main>
      <h1>App financeiro</h1>
      <p className="suave">Escolha uma tela para começar.</p>

      {pendencias?.pendentes > 0 && (
        <p className="msg alerta">
          ⚠ Faltam {pendencias.pendentes} lançamentos recorrentes em{" "}
          {pendencias.mes.slice(5)}/{pendencias.mes.slice(0, 4)}.{" "}
          <Link href="/recorrentes">Lançar agora</Link>
        </p>
      )}

      <ul className="grade-menu">
        {TELAS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="cartao-menu">
              <span className="icone">{t.icone}</span>
              <span>
                <strong>{t.titulo}</strong>
                <span className="descricao">{t.descricao}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
