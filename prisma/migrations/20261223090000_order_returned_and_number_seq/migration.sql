-- Additive only. 1) A "returned" order status: once shipped, an order is no longer cancelled; it is marked returned when
-- the goods come back, and its stock is put back then. 2) A sequence for order numbers, so simultaneous checkouts can
-- never get the same number. Existing order numbers are left as they are (their formats differ, so they cannot clash).
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'RETURNED';

CREATE SEQUENCE IF NOT EXISTS "order_number_seq" AS BIGINT START WITH 1 INCREMENT BY 1 NO CYCLE;
