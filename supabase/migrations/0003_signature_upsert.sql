-- ============================================================================
-- EuroDeck MVP — Supabase Migration 0003_signature_upsert.sql
-- /profile slaat de standaardhandtekening op met storage.upload(..., { upsert: true })
-- naar signatures/defaults/{user_id}.png. Een tweede keer opslaan overschrijft het
-- bestaande object en heeft daarvoor een UPDATE-policy op storage.objects nodig.
-- 0001 had alleen SELECT/INSERT, dus opnieuw tekenen faalde met een RLS-fout.
-- ============================================================================

DROP POLICY IF EXISTS "storage_signatures_update_default_own" ON storage.objects;

CREATE POLICY "storage_signatures_update_default_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'signatures'
    AND name = 'defaults/' || auth.uid()::text || '.png'
  )
  WITH CHECK (
    bucket_id = 'signatures'
    AND name = 'defaults/' || auth.uid()::text || '.png'
  );
