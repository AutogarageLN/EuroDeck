-- ============================================================================
-- ALLEEN LEZEN: wijzigt niets. Controleert of er in deze database iets openstaat dat
-- niet uit de migraties komt (bijv. uit een lokaal demoscenario). Draaien na 0008.
-- Verwacht resultaat: geen rijen.
-- ============================================================================
SELECT * FROM (
  SELECT 'tabel zonder RLS' AS probleem, c.relname::text AS naam
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')

  UNION ALL
  SELECT 'onbekende tabel', c.relname::text
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
    AND c.relname NOT IN ('profiles', 'driver_availability', 'shipments', 'shipment_offers', 'shipment_photos',
                          'transport_documents', 'locations', 'shipment_avisos', 'shipment_notifications', 'company_documents')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')

  UNION ALL
  SELECT 'view (kan RLS omzeilen)', c.relname::text
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v', 'm')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')

  UNION ALL
  SELECT 'onbekende functie die RLS omzeilt', p.oid::regprocedure::text
  FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND p.proname NOT IN ('handle_new_user', 'current_user_role', 'current_user_is_verified', 'get_live_drivers',
                          'find_shipments_along_route', 'get_open_shipments', 'accept_fixed_shipment', 'accept_offer',
                          'transition_shipment_status', 'replace_shipment_photo', 'verify_authorization',
                          'shipment_accepts_offers', 'get_open_dealers')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')

  UNION ALL
  SELECT 'onbekende leesregel op ' || tablename, policyname::text
  FROM pg_policies
  WHERE schemaname = 'public' AND cmd IN ('SELECT', 'ALL')
    AND policyname NOT IN ('profiles_select_own_or_counterpart', 'driver_avail_select_active_or_own', 'shipments_select_visible',
                           'offers_select_participants', 'photos_select_participants', 'docs_select_participants',
                           'locations_select_public_or_own', 'avisos_select_participants')

  UNION ALL
  SELECT 'realtime op tabel', schemaname || '.' || tablename
  FROM pg_publication_tables
  WHERE pubname = 'supabase_realtime' AND NOT (schemaname = 'public' AND tablename = 'driver_availability')
) x
ORDER BY 1, 2;
