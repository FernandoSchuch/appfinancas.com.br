/* eslint-disable camelcase */

exports.shorthands = undefined;

exports.up = (pgm) => {
  // Com algum mês encerrado, movimentos que mexem no saldo (importados e
  // manuais) não podem ser criados, alterados ou apagados em mês encerrado.
  // Meses futuros ficam liberados. Previsões (P) continuam livres.
  pgm.sql(`
    CREATE OR REPLACE FUNCTION tg_biud_mov_fechamento()
    RETURNS trigger AS $$
    DECLARE
      ultimo text;
    BEGIN
      SELECT max(fec_mes) INTO ultimo FROM fechamentos;

      IF ultimo IS NOT NULL THEN
        IF TG_OP IN ('UPDATE', 'DELETE') THEN
          IF OLD.mov_natureza <> 'P' AND to_char(OLD.mov_data, 'YYYY-MM') <= ultimo THEN
            RAISE EXCEPTION 'O mês % está encerrado. Reabra o encerramento para alterá-lo.',
              to_char(OLD.mov_data, 'MM/YYYY')
              USING ERRCODE = 'FC001';
          END IF;
        END IF;

        IF TG_OP IN ('INSERT', 'UPDATE') THEN
          IF NEW.mov_natureza <> 'P' AND to_char(NEW.mov_data, 'YYYY-MM') <= ultimo THEN
            RAISE EXCEPTION 'O mês % está encerrado. Reabra o encerramento para alterá-lo.',
              to_char(NEW.mov_data, 'MM/YYYY')
              USING ERRCODE = 'FC001';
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
};

exports.down = (pgm) => {};
