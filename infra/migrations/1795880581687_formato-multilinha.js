/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.addColumn("formatos_importacao", {
    fmt_multilinha: { type: "char(1)", notNull: true, default: "N" },
  });
  pgm.addConstraint("formatos_importacao", "ck_fmt_multilinha", {
    check: "fmt_multilinha IN ('S', 'N')",
  });
};

exports.down = (pgm) => {};
