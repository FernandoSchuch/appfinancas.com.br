import Link from "next/link";
import { formatarMes } from "infra/bloqueio-mes.js";

export default function AvisoFechamento({ situacao }) {
  if (!situacao || !situacao.ultimoFechado) return null;

  return (
    <p style={{ color: "var(--texto-suave)" }}>
      Último mês encerrado:{" "}
      <strong>{formatarMes(situacao.ultimoFechado)}</strong>. Lançamentos a
      partir de {formatarMes(situacao.mesAberto)} estão liberados.{" "}
      <Link href="/fechamento">Fechamento do mês</Link>
    </p>
  );
}
