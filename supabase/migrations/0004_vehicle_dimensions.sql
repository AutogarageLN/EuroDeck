-- ============================================================================
-- 0004 — Voertuigafmetingen + ophaalgegevens op ritten
--
-- Stap 1 uit de TransConnect-analyse: gewicht en afmetingen per voertuig
-- automatisch invullen (RDW) zodat vervoerders kunnen inschatten of een auto
-- op hun trailer past. Daarnaast twee ophaalvelden die de aviso (0006) nodig heeft.
--
-- Idempotent: veilig om opnieuw te draaien.
-- ============================================================================

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS width_mm INTEGER,
  ADD COLUMN IF NOT EXISTS height_mm INTEGER,
  -- Vrijgave-/ophaalcode die de afzender (veiling, compound) per voertuig afgeeft.
  ADD COLUMN IF NOT EXISTS pickup_reference TEXT,
  -- Zakelijk e-mailadres van het ophaalpunt; ontvanger van de aviso als de
  -- gekozen locatie (0005) zelf geen aviso-adres heeft.
  ADD COLUMN IF NOT EXISTS pickup_contact_email TEXT;

DO $$ BEGIN
  ALTER TABLE public.shipments
    ADD CONSTRAINT shipments_width_mm_range CHECK (width_mm IS NULL OR width_mm BETWEEN 1000 AND 3000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.shipments
    ADD CONSTRAINT shipments_height_mm_range CHECK (height_mm IS NULL OR height_mm BETWEEN 800 AND 4000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.shipments
    ADD CONSTRAINT shipments_pickup_reference_len CHECK (pickup_reference IS NULL OR char_length(pickup_reference) <= 80);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.shipments
    ADD CONSTRAINT shipments_pickup_contact_email_format
    CHECK (pickup_contact_email IS NULL OR pickup_contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
