import type { FeedData, FeedItem, FeedReminder, FeedReminderRow, FeedUpdateRow, UserRole } from "@/types/database";

const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const dateTime = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" });

const company = (d: FeedData, fallback: string) => d.company_name?.trim() || fallback;
const car = (d: FeedData) => `${d.make ?? ""} ${d.model ?? ""}`.trim() || "Auto";
const route = (d: FeedData) => `${d.pickup_city} (${d.pickup_country}) → ${d.dropoff_city} (${d.dropoff_country})`;
const ride = (d: FeedData) => `${car(d)}, ${route(d)}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

function updateText(row: FeedUpdateRow): { title: string; body: string } {
  const d = row.data;
  const carrier = company(d, "Een transporteur");
  const dealer = company(d, "Een autobedrijf");
  const price = d.price_eur != null ? eur.format(d.price_eur) : null;
  switch (row.type) {
    case "shipment_accepted":
      return { title: `${carrier} heeft je rit aangenomen`, body: ride(d) };
    case "shipment_loaded":
      return { title: `${carrier} heeft de auto geladen`, body: ride(d) };
    case "shipment_delivered":
      return { title: `${carrier} heeft de auto afgeleverd`, body: ride(d) };
    case "offer_received":
      return { title: `${carrier} biedt ${price}`, body: ride(d) };
    case "driver_available":
      return {
        title: `${carrier} heeft ${plural(d.free_spots ?? 1, "plek", "plekken")} vrij`,
        body: join(
          d.to_label ? `${d.from_label} → ${d.to_label}` : d.from_label,
          d.departure_date && `Vertrek ${dateOnly.format(new Date(d.departure_date))}`,
          d.arrival_date && `Aankomst ${dateOnly.format(new Date(d.arrival_date))}`,
        ),
      };
    case "offer_accepted":
      return { title: `${dealer} heeft je bod van ${price} geaccepteerd`, body: ride(d) };
    case "offer_rejected":
      return { title: "Deze rit is naar een andere transporteur gegaan", body: join(ride(d), `Jouw bod: ${price}`) };
    case "shipment_cancelled":
      return { title: `${dealer} heeft de rit geannuleerd`, body: ride(d) };
    case "authorization_ready":
      return { title: `De afhaalmachtiging van ${company(d, "het autobedrijf")} staat klaar`, body: ride(d) };
    case "authorization_revoked":
      return { title: `${dealer} heeft de afhaalmachtiging ingetrokken`, body: ride(d) };
    case "shipment_new":
      return { title: `Nieuwe rit van ${company(d, "een autobedrijf")}`, body: join(ride(d), d.pricing_mode === "bid" ? "Bieden" : price) };
    case "aviso_sent":
      return {
        title: `${company(d, "De andere partij")} heeft het ophalen aangemeld`,
        body: join(ride(d), d.planned_pickup_at && `Gepland op ${dateTime.format(new Date(d.planned_pickup_at))}`),
      };
    case "company_approved":
      return { title: "Je bedrijf is goedgekeurd", body: "Je kunt EuroDeck nu volledig gebruiken." };
    case "company_rejected":
      return { title: "Je bewijs van inschrijving is afgewezen", body: "Bekijk de reden en upload een nieuw bewijs." };
  }
}

function reminderText(row: FeedReminderRow, role: UserRole): { title: string; body: string } {
  const d = row.data;
  const due = row.due_at ? dateTime.format(new Date(row.due_at)) : null;
  const late = row.is_late;
  switch (row.type) {
    case "offers_waiting":
      return {
        title: `${plural(d.count ?? 1, "bod wacht", "biedingen wachten")} op je keuze`,
        body: join(ride(d), d.price_eur != null && `Laagste bod: ${eur.format(d.price_eur)}`),
      };
    case "no_transporter":
      return {
        title: late ? "Ophaalmoment voorbij, nog geen transporteur" : "Binnenkort ophalen, nog geen transporteur",
        body: join(ride(d), `Ophalen tot ${due}`),
      };
    case "authorization_missing":
      return role === "dealer"
        ? { title: `Maak de afhaalmachtiging voor ${company(d, "de transporteur")}`, body: join(ride(d), due && `Ophalen tot ${due}`) }
        : { title: `Nog geen afhaalmachtiging van ${company(d, "het autobedrijf")}`, body: join(ride(d), due && `Ophalen tot ${due}`) };
    case "aviso_missing":
      return {
        title: late ? "Ophalen nog niet aangemeld, de termijn is voorbij" : "Meld het ophalen aan bij de locatie",
        body: join(ride(d), due ? `Aanmelden vóór ${due}` : `Minstens ${d.aviso_hours} uur vooraf`),
      };
    case "pickup_due":
      return role === "dealer"
        ? { title: `${company(d, "De transporteur")} heeft de auto nog niet geladen`, body: join(ride(d), `Ophalen tot ${due}`) }
        : { title: late ? "Deze auto had al opgehaald moeten zijn" : "Binnenkort ophalen", body: join(ride(d), `Ophalen tot ${due}`) };
    case "dropoff_due":
      return role === "dealer"
        ? { title: `${company(d, "De transporteur")} heeft de auto nog niet afgeleverd`, body: join(ride(d), `Afleveren tot ${due}`) }
        : { title: late ? "Deze auto had al afgeleverd moeten zijn" : "Binnenkort afleveren", body: join(ride(d), `Afleveren tot ${due}`) };
    case "availability_expired":
      return { title: "Je staat niet meer op de kaart", body: "Werk je vrije plekken bij, dan vinden autobedrijven je weer." };
  }
}

/** Pagina waar een klik op het bericht naartoe gaat; null = niet aanklikbaar. */
function hrefFor(row: FeedUpdateRow | FeedReminderRow): string | null {
  if (row.shipment_id) return `/shipments/${row.shipment_id}`;
  switch (row.type) {
    case "driver_available":
      return "/map";
    case "availability_expired":
      return "/driver";
    case "company_rejected":
      return "/aanmelden/bewijs";
    default:
      return null;
  }
}

export const toFeedItem = (row: FeedUpdateRow): FeedItem => ({ ...row, ...updateText(row), href: hrefFor(row) });

export const toFeedReminder = (row: FeedReminderRow, role: UserRole): FeedReminder => ({
  ...row,
  // Verlopen beschikbaarheid is geen gemiste afspraak: niet als "Te laat" tonen.
  is_late: row.is_late && row.type !== "availability_expired",
  ...reminderText(row, role),
  href: hrefFor(row),
});
