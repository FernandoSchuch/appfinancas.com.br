import Link from "next/link";
import { formatarMes } from "infra/bloqueio-mes.js";

export default function AvisoFechamento({ situacao }) {
  if (!situacao || !situacao.ultimoFechado) return null;

  return (
    <p style={{ color: "var(--texto-suave)" }}>
      Mês aberto para lançamentos:{" "}
      <strong>{formatarMes(situacao.mesAberto)}</strong> (último encerrado:{" "}
      {formatarMes(situacao.ultimoFechado)}).{" "}
      <Link href="/fechamento">Fechamento do mês</Link>
    </p>
  );
}
