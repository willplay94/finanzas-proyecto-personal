BEGIN;

-- Las RPC SECURITY DEFINER no deben ser llamables sin login. La app siempre las usa autenticada.
REVOKE EXECUTE ON FUNCTION public.balance_mensual(uuid, integer, integer)      FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.gastos_por_categoria(uuid, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.iniciar_nuevo_mes(uuid, integer, integer)    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.balance_mensual(uuid, integer, integer)      TO authenticated;
GRANT EXECUTE ON FUNCTION public.gastos_por_categoria(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.iniciar_nuevo_mes(uuid, integer, integer)    TO authenticated;

COMMIT;