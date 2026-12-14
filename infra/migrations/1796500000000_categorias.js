/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createSequence("seq_categorias", { maxvalue: 99999 });
  pgm.createTable("categorias", {
    cat_categoria: {
      type: "numeric(5)",
      notNull: true,
      default: pgm.func("nextval('seq_categorias')"),
    },
    cat_descricao: { type: "varchar(100)", notNull: true },
  });
  pgm.addConstraint("categorias", "pk_cat", { primaryKey: "cat_categoria" });

  // cada origem pertence a no máximo uma categoria; ao excluir a categoria,
  // as origens dela ficam sem categoria
  pgm.addColumn("origens", { ori_categoria: { type: "numeric(5)" } });
  pgm.addConstraint("origens", "fk_ori_cat", {
    foreignKeys: {
      columns: "ori_categoria",
      references: "categorias(cat_categoria)",
      onDelete: "SET NULL",
    },
  });
};

exports.down = (pgm) => {};
