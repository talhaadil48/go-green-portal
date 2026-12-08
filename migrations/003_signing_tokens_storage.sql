-- Migration: Extend signing_tokens to support storage_form in addition to rental_agreement
ALTER TABLE signing_tokens
    ALTER COLUMN rental_agreement_id DROP NOT NULL;

ALTER TABLE signing_tokens
    ADD COLUMN IF NOT EXISTS form_type TEXT NOT NULL DEFAULT 'rental_agreement';

CREATE INDEX IF NOT EXISTS idx_signing_tokens_claim_form
    ON signing_tokens (claim_id, form_type, created_at DESC);
