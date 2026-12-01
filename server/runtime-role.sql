-- Migration correction for databases bootstrapped before the explicit membership.
-- Allows the trusted API owner to reduce privileges within a transaction.
grant authenticated to current_user;
