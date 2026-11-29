-- 0015_google_email_digest.sql: Google sign-in keeps no email address or display name (security.md: personal data is
-- never stored as found). From now on `google_identities.email` holds `hmac1:<HMAC-SHA-256(EMAIL_PEPPER, email)>`, or ''
-- when EMAIL_PEPPER is not set, and `display_name` is always ''. Rows written before this migration held the plain
-- address: they are cleared here. Identities are found by `google_sub`, so no sign-in or credit is lost; the next
-- sign-in writes the digest.
UPDATE google_identities SET email = '', display_name = '' WHERE email NOT LIKE 'hmac1:%' OR display_name <> '';
