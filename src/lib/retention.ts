import type { TypedSupabaseClient } from "@/lib/supabase/client";

/** Per run. Wat overblijft, komt de volgende nacht aan de beurt. */
const SHIPMENTS_PER_RUN = 50;
const FILES_PER_CALL = 500;

/**
 * Verwijdert ritten na de bewaartermijn. De termijnen staan alleen in migratie 0015.
 * Eerst de bestanden, dan de rit: mislukt het opruimen van een bestand, dan blijft de rit staan
 * en probeert de volgende run het opnieuw. Zo blijven er geen foto's zonder rit achter.
 */
export async function purgeExpiredShipments(admin: TypedSupabaseClient): Promise<number> {
  const { data: expired, error } = await admin.rpc("expired_shipment_ids", { p_limit: SHIPMENTS_PER_RUN });
  if (error) throw error;
  if (!expired?.length) return 0;
  const ids = expired.map((e) => e.shipment_id);

  const { data: files, error: filesError } = await admin.rpc("expired_shipment_files", { p_ids: ids });
  if (filesError) throw filesError;
  const byBucket = new Map<string, string[]>();
  for (const f of files ?? []) byBucket.set(f.bucket_id, [...(byBucket.get(f.bucket_id) ?? []), f.name]);
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += FILES_PER_CALL) {
      const { error: removeError } = await admin.storage.from(bucket).remove(names.slice(i, i + FILES_PER_CALL));
      if (removeError) throw removeError;
    }
  }

  const { data: deleted, error: deleteError } = await admin.rpc("delete_expired_shipments", { p_ids: ids });
  if (deleteError) throw deleteError;
  return deleted ?? 0;
}

/** Verwijdert beschikbaarheid (met locatie) die al weken van de kaart is. */
export async function purgeExpiredAvailability(admin: TypedSupabaseClient): Promise<number> {
  const { data, error } = await admin.rpc("purge_expired_availability");
  if (error) throw error;
  return data ?? 0;
}
