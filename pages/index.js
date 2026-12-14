import { useEffect, useState } from "react";
import Link from "next/link";

const TELAS = [
  {
    href: "/importar",
    titulo: "Importar CSV",
    descricao:
      "Importa o extrato ou a fatura de uma conta e classifica os movimentos",
  },
  {
    href: "/cadastros",
    titulo: "Cadastros",
    descricao: "Contas bancárias, origens e responsáveis",
  },
  {
    href: "/lancamentos",
    titulo: "Lançamentos manuais",
    descricao: "Previsões e movimentos manuais, como ajustes de saldo",
  },
  {
    href: "/recorrentes",
    titulo: "Lançamentos recorrentes",
    descricao:
      "Lista do que vira previsão todo mês, sem esquecer nem lançar duas vezes",
  },
  {
    href: "/relatorios",
    titulo: "Relatórios",
    descricao: "Gráficos de créditos e débitos por mês",
  },
  {
    href: "/formatos",
    titulo: "Formatos de importação",
    descricao: "Define como ler o CSV de cada banco ou cartão",
  },
  {
    href: "/fechamento",
    titulo: "Fechamento do mês",
    descricao:
      "Encerra o mês, grava o saldo das contas e libera o mês seguinte",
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
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>App financeiro</h1>
      <nav>
        <ul
          style={{
            listStyle: "none",
            padding: 0,
            display: "grid",
            gap: 12,
            maxWidth: 480,
          }}
        >
          {TELAS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                style={{
                  display: "block",
                  padding: 16,
                  border: "1px solid var(--borda)",
                  borderRadius: 8,
                  textDecoration: "none",
                  color: "inherit",
                }}
              >
                <strong>{t.titulo}</strong>
                {t.href === "/recorrentes" && pendencias?.pendentes > 0 && (
                  <span style={{ color: "var(--alerta)", marginLeft: 8 }}>
                    ⚠ Faltam {pendencias.pendentes} em {pendencias.mes.slice(5)}
                    /{pendencias.mes.slice(0, 4)}
                  </span>
                )}
                <br />
                <span style={{ fontSize: 14, color: "var(--texto-suave)" }}>
                  {t.descricao}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
