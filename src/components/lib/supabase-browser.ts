export {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
  type TypedSupabaseClient,
} from "@/lib/supabase/client";

export function getMapboxToken(): string | null {
  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim();
  return token && token.length > 10 ? token : null;
}
