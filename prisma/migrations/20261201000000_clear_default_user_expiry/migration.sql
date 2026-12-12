-- Users created through the app were all given a fixed expiry of 2027-12-31, which would lock
-- every one of them out on that day. Access is governed by the app license instead, so clear it.
UPDATE "users" SET "subscription_expiration" = NULL WHERE "subscription_expiration"::date = DATE '2027-12-31';
