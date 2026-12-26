-- La versión aplicada de esta migración incluía además correcciones puntuales
-- de datos, omitidas aquí porque no forman parte del esquema. Por eso este
-- archivo no coincide byte a byte con el historial remoto.
-- No debe volver a aplicarse al proyecto alojado.

CREATE UNIQUE INDEX IF NOT EXISTS tarjetas_user_nombre_uidx
  ON tarjetas (user_id, lower(btrim(nombre))) WHERE activa;