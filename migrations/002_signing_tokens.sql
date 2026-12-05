-- Migration: Create signing_tokens table for remote client signature links
CREATE TABLE IF NOT EXISTS signing_tokens (
    id SERIAL PRIMARY KEY,
    token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    claim_id TEXT NOT NULL REFERENCES claims(claim_id) ON UPDATE CASCADE ON DELETE CASCADE,
    rental_agreement_id INTEGER NOT NULL REFERENCES rental_agreements(rental_agreement_id) ON DELETE CASCADE,
    client_email TEXT,
    sent_by TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'signed' | 'expired' | 'revoked'
    required_signatures JSONB NOT NULL DEFAULT '["hirer_signature_terms", "hirer_signature_insurance", "declaration_signature", "liability_signature"]'::jsonb,
    expires_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    signed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_signing_tokens_agreement
    ON signing_tokens (rental_agreement_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_signing_tokens_token
    ON signing_tokens (token);
