/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.addColumn("contas_bancarias", {
    con_exibe_saldo: { type: "char(1)", notNull: true, default: "S" },
  });
  pgm.addConstraint("contas_bancarias", "ck_con_exibe_saldo", {
    check: "con_exibe_saldo IN ('S', 'N')",
  });
  // cartões de crédito (negativo no extrato é crédito) deixam de aparecer nos saldos
  pgm.sql(
    "UPDATE contas_bancarias SET con_exibe_saldo = 'N' WHERE con_negativo_credito",
  );
};

exports.down = (pgm) => {};
