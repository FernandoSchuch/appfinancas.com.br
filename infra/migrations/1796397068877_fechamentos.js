/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  // um registro por mês encerrado
  pgm.createTable("fechamentos", {
    fec_mes: { type: "char(7)", notNull: true },
    fec_data: { type: "timestamp", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("fechamentos", "pk_fec", { primaryKey: "fec_mes" });
  pgm.addConstraint("fechamentos", "ck_fec_mes", {
    check: "fec_mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'",
  });

  // saldo de cada conta no fim do mês encerrado
  pgm.createTable("fechamentos_saldos", {
    fec_mes: { type: "char(7)", notNull: true },
    con_conta: { type: "numeric(5)", notNull: true },
    fes_saldo: { type: "numeric(16,2)", notNull: true },
  });
  pgm.addConstraint("fechamentos_saldos", "pk_fes", {
    primaryKey: ["fec_mes", "con_conta"],
  });
  pgm.addConstraint("fechamentos_saldos", "fk_fes_fec", {
    foreignKeys: {
      columns: "fec_mes",
      references: "fechamentos(fec_mes)",
      onDelete: "CASCADE",
    },
  });
  pgm.addConstraint("fechamentos_saldos", "fk_fes_con", {
    foreignKeys: {
      columns: "con_conta",
      references: "contas_bancarias(con_conta)",
      onDelete: "CASCADE",
    },
  });

  // Trava: com algum mês encerrado, movimentos que mexem no saldo (importados
  // e manuais) só podem ser criados, alterados ou apagados no mês aberto, que é
  // o seguinte ao último encerrado. Previsões (P) continuam livres.
  pgm.sql(`
    CREATE OR REPLACE FUNCTION tg_biud_mov_fechamento()
    RETURNS trigger AS $$
    DECLARE
      ultimo text;
      aberto text;
    BEGIN
      SELECT max(fec_mes) INTO ultimo FROM fechamentos;

      IF ultimo IS NOT NULL THEN
        aberto := to_char((ultimo || '-01')::date + interval '1 month', 'YYYY-MM');

        IF TG_OP IN ('UPDATE', 'DELETE') THEN
          IF OLD.mov_natureza <> 'P' AND to_char(OLD.mov_data, 'YYYY-MM') <= ultimo THEN
            RAISE EXCEPTION 'O mês % está encerrado. Reabra o encerramento para alterá-lo.',
              to_char(OLD.mov_data, 'MM/YYYY')
              USING ERRCODE = 'FC001';
          END IF;
        END IF;

        IF TG_OP IN ('INSERT', 'UPDATE') THEN
          IF NEW.mov_natureza <> 'P' THEN
            IF to_char(NEW.mov_data, 'YYYY-MM') <= ultimo THEN
              RAISE EXCEPTION 'O mês % está encerrado. Reabra o encerramento para alterá-lo.',
                to_char(NEW.mov_data, 'MM/YYYY')
                USING ERRCODE = 'FC001';
            ELSIF to_char(NEW.mov_data, 'YYYY-MM') > aberto THEN
              RAISE EXCEPTION 'O mês % ainda não foi liberado. Encerre % antes de lançar nele.',
                to_char(NEW.mov_data, 'MM/YYYY'),
                to_char((aberto || '-01')::date, 'MM/YYYY')
                USING ERRCODE = 'FC002';
            END IF;
          END IF;
        END IF;
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `);

  pgm.sql(`
    CREATE TRIGGER tg_biud_mov_fechamento
    BEFORE INSERT OR UPDATE OR DELETE ON movimentos
    FOR EACH ROW EXECUTE FUNCTION tg_biud_mov_fechamento();
  `);
};

exports.down = (pgm) => {};
