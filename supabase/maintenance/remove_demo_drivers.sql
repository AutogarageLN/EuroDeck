-- ============================================================================
-- OPTIONEEL, geen migratie: verwijdert de 12 demochauffeurs uit 0001_init.sql.
-- Alleen draaien als Léon dat wil. Verwijderen is definitief.
--
-- Raakt uitsluitend rijen in public.driver_availability waarvoor ALLES geldt:
--   is_demo = true  EN  driver_id IS NULL  EN  demo_company_name + kenteken staan hieronder.
-- Raakt NIET: echte transporteurs (is_demo = false), profielen, accounts, ritten,
-- biedingen, documenten, foto's, en andere demorijen (bijv. een later toegevoegd scenario).
-- Geen enkele andere tabel verwijst naar deze rijen.
--
-- STAP 1: bekijk eerst alle demorijen. Is dit leeg, dan is stap 2 niet nodig.
-- ============================================================================
SELECT id, demo_company_name, truck_plate, current_label, is_active, expires_at
FROM public.driver_availability
WHERE is_demo = true
ORDER BY demo_company_name;

-- ============================================================================
-- STAP 2: haal de commentaartekens weg en draai alleen dit blok.
-- Geeft de verwijderde rijen terug: maximaal 12, tenzij de seed vaker is gedraaid.
-- ============================================================================
-- DELETE FROM public.driver_availability
-- WHERE is_demo = true
--   AND driver_id IS NULL
--   AND (demo_company_name, truck_plate) IN (
--     ('Brabant AutoLift B.V.', 'V-123-AB'),
--     ('Schelde Trans', '1-ABC-456'),
--     ('Ruhr Car Logistics', 'DU-CL-408'),
--     ('Bayern Express Auto', 'M-BE-882'),
--     ('Hesse Vehicle Move', 'F-VM-204'),
--     ('Elbe Carrier GmbH', 'HH-EC-712'),
--     ('Spree AutoTransport', 'B-AT-901'),
--     ('Schwaben Classic Move', 'S-CM-550'),
--     ('Île-de-France Lift', 'FG-442-KP'),
--     ('Rhône Fleet Trans', 'HJ-901-LY'),
--     ('Lombardia CarLine', 'MI-77312'),
--     ('Vistula EuroCarrier', 'PO-94K2L')
--   )
-- RETURNING demo_company_name, truck_plate;
