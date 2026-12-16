import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

const LINKS = [
  { href: "/importar", rotulo: "Importar" },
  { href: "/lancamentos", rotulo: "Lançamentos" },
  { href: "/recorrentes", rotulo: "Recorrentes" },
  { href: "/saldos", rotulo: "Saldos" },
  { href: "/fechamento", rotulo: "Fechamento" },
  { href: "/relatorios", rotulo: "Relatórios" },
  { href: "/cadastros", rotulo: "Cadastros" },
  { href: "/formatos", rotulo: "Formatos" },
];

function guardarTema(tema) {
  try {
    localStorage.setItem("tema", tema);
  } catch {
    // sem armazenamento: o tema vale só até recarregar
  }
}

export default function Layout({ children }) {
  const router = useRouter();
  const [tema, setTema] = useState("dark");
  const [pendentes, setPendentes] = useState(0);

  useEffect(() => {
    setTema(
      document.documentElement.dataset.theme === "light" ? "light" : "dark",
    );
  }, []);

  // aviso de recorrentes não lançados no mês atual
  useEffect(() => {
    let cancelado = false;
    fetch("/api/v1/recorrentes/pendencias", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelado && d) setPendentes(d.pendentes);
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [router.asPath]);

  function alternarTema() {
    const novo = tema === "dark" ? "light" : "dark";
    setTema(novo);
    if (novo === "light") {
      document.documentElement.dataset.theme = "light";
    } else {
      delete document.documentElement.dataset.theme;
    }
    guardarTema(novo);
  }

  return (
    <>
      <header className="navbar">
        <div className="navbar-conteudo">
          <Link href="/" className="navbar-marca">
            <span>●</span> App financeiro
          </Link>
          <nav className="navbar-links">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={router.pathname === l.href ? "ativo" : undefined}
              >
                {l.rotulo}
                {l.href === "/recorrentes" && pendentes > 0 && (
                  <span
                    className="selo"
                    title={`${pendentes} faltam lançar neste mês`}
                  >
                    {pendentes}
                  </span>
                )}
              </Link>
            ))}
          </nav>
          <button
            className="botao-tema"
            onClick={alternarTema}
            title={tema === "dark" ? "Usar tema claro" : "Usar tema escuro"}
            aria-label="Alternar tema"
          >
            {tema === "dark" ? "☀️" : "🌙"}
          </button>
        </div>
      </header>
      {children}
    </>
  );
}
