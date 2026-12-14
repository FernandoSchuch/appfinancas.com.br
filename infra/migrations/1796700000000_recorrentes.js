/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  // lista de despesas e receitas que viram previsão todo mês
  pgm.createSequence("seq_recorrentes", { maxvalue: 99999 });
  pgm.createTable("recorrentes", {
    rec_recorrente: {
      type: "numeric(5)",
      notNull: true,
      default: pgm.func("nextval('seq_recorrentes')"),
    },
    rec_descricao: { type: "varchar(500)", notNull: true },
    rec_tipo: { type: "char(1)", notNull: true },
    rec_valor: { type: "numeric(16,2)", notNull: true },
    rec_dia: { type: "smallint", notNull: true },
    ori_origem: { type: "numeric(5)", notNull: true },
    res_responsavel: { type: "numeric(5)", notNull: true },
    con_conta: { type: "numeric(5)", notNull: true },
    rec_ativo: { type: "char(1)", notNull: true, default: "S" },
  });
  pgm.addConstraint("recorrentes", "pk_rec", {
    primaryKey: "rec_recorrente",
  });
  pgm.addConstraint("recorrentes", "ck_rec_tipo", {
    check: "rec_tipo IN ('C', 'D')",
  });
  pgm.addConstraint("recorrentes", "ck_rec_valor", { check: "rec_valor > 0" });
  pgm.addConstraint("recorrentes", "ck_rec_dia", {
    check: "rec_dia BETWEEN 1 AND 31",
  });
  pgm.addConstraint("recorrentes", "ck_rec_ativo", {
    check: "rec_ativo IN ('S', 'N')",
  });
  pgm.addConstraint("recorrentes", "fk_rec_ori", {
    foreignKeys: {
      columns: "ori_origem",
      references: "origens(ori_origem)",
    },
  });
  pgm.addConstraint("recorrentes", "fk_rec_res", {
    foreignKeys: {
      columns: "res_responsavel",
      references: "responsaveis(res_responsavel)",
    },
  });
  pgm.addConstraint("recorrentes", "fk_rec_con", {
    foreignKeys: {
      columns: "con_conta",
      references: "contas_bancarias(con_conta)",
    },
  });

  // um registro por recorrente e mês já lançado. A chave primária garante que
  // nada seja lançado duas vezes no mesmo mês, mesmo que a previsão seja
  // apagada ou concretizada depois (aí mov_movimento fica nulo).
  pgm.createTable("recorrentes_lancamentos", {
    rec_recorrente: { type: "numeric(5)", notNull: true },
    rel_mes: { type: "char(7)", notNull: true },
    rel_data: { type: "timestamp", notNull: true, default: pgm.func("now()") },
    mov_movimento: { type: "numeric(10)" },
  });
  pgm.addConstraint("recorrentes_lancamentos", "pk_rel", {
    primaryKey: ["rec_recorrente", "rel_mes"],
  });
  pgm.addConstraint("recorrentes_lancamentos", "ck_rel_mes", {
    check: "rel_mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'",
  });
  pgm.addConstraint("recorrentes_lancamentos", "fk_rel_rec", {
    foreignKeys: {
      columns: "rec_recorrente",
      references: "recorrentes(rec_recorrente)",
      onDelete: "CASCADE",
    },
  });
  pgm.addConstraint("recorrentes_lancamentos", "fk_rel_mov", {
    foreignKeys: {
      columns: "mov_movimento",
      references: "movimentos(mov_movimento)",
      onDelete: "SET NULL",
    },
  });
};

exports.down = (pgm) => {};
