/**
 * Stap 2 van de modellenlijst: maakt van de opgehaalde groepen het bestand
 * `src/lib/vehicles/catalog-data.json`. Zie `fetch-vehicle-catalog.mjs`.
 *
 * Uitvoering = carrosserie + generatie + aandrijving (elektrisch of niet). Gewicht en
 * wielbasis zijn de mediaan, de maten de vaakst geregistreerde waarde.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MAKES } from "./vehicle-makes.mjs";
import { BY_WHEELBASE, MODELS } from "./vehicle-models.mjs";

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const tokens = (s) => plain(s).match(/[A-Z0-9+#]+/g) ?? [];

/** Eindigt de alias op een woordgrens, of op een overgang tussen letter en cijfer? */
function endsCleanly(toks, start, alias) {
  let rest = alias;
  for (let i = start; i < toks.length; i++) {
    if (rest.length > toks[i].length) {
      if (!rest.startsWith(toks[i])) return false;
      rest = rest.slice(toks[i].length);
      continue;
    }
    if (!toks[i].startsWith(rest)) return false;
    const next = toks[i][rest.length];
    if (next === undefined) return true;
    return /\d/.test(next) !== /\d/.test(rest.at(-1)) && next !== "+";
  }
  return false;
}

export function matcher(make) {
  const models = MODELS[make];
  const patterns = models.filter((m) => m.pattern);
  const aliases = models
    .flatMap((m) => m.aliases.map((a) => ({ name: m.name, alias: tokens(a).join("") })))
    .sort((a, b) => b.alias.length - a.alias.length);
  const prefixes = [make, ...MAKES[make]].map((p) => plain(p)).sort((a, b) => b.length - a.length);
  const cache = new Map();
  return (raw) => {
    if (cache.has(raw)) return cache.get(raw);
    let s = plain(raw ?? "").replace(/^[^A-Z0-9#]+/, "");
    for (let again = true; again; ) {
      again = false;
      for (const p of prefixes)
        if (s.startsWith(p) && s.length > p.length && !/^[A-Z]/.test(s.slice(p.length))) {
          s = s.slice(p.length).replace(/^[^A-Z0-9#]+/, "");
          again = true;
        }
    }
    let hit = patterns.find((m) => m.pattern.test(s))?.name;
    const toks = tokens(s);
    for (let i = 0; !hit && i < toks.length; i++) hit = aliases.find((a) => endsCleanly(toks, i, a.alias))?.name;
    cache.set(raw, hit);
    return hit;
  };
}

const NAME_BODY = [
  [/\b(CABRIO\w*|CONVERTIBLE|ROADSTER|SPIDER|SPYDER|VOLANTE|TWIN ?TOP|DROPHEAD)\b/, "Cabriolet"],
  [/\b(GRAN ?COUPE|SPORTBACK)\b/, "Sportback / Gran Coupé"],
  [/\b(AVANT|VARIANT|TOURING|SPORTS? ?TOURER|SPORTSTOURER|COMBI|ESTATE|WAGON|SPORTWAGON|CARAVAN|SW|T-MODELL|SPORTBRAKE)\b/, "Stationwagen"],
  [/\b(LIMOUSINE|SEDAN|BERLINA|SALOON|4DR)\b/, "Sedan"],
  [/\bCOUPE\b/, "Coupé"],
];
function bodyOf(row) {
  const name = plain(row.handelsbenaming ?? "");
  const i = (row.inrichting ?? "").toLowerCase();
  if (row.voertuigsoort === "Bedrijfsauto") {
    if (/pick-?up|open laad/.test(i)) return "Pick-up";
    return /gesloten opbouw|bestel/.test(i) ? "Bestelwagen" : null;
  }
  if (/kampeer|lijkwagen|ambulance|rolstoel|brandweer|taxi|gepantserd|voor vervoer|geconditioneerd/.test(i)) return null;
  if (i === "cabriolet") return "Cabriolet";
  for (const [re, body] of NAME_BODY) if (re.test(name)) return body;
  if (i === "sedan") return "Sedan";
  if (i === "coupe") return "Coupé";
  if (i.startsWith("pick")) return "Pick-up";
  // "hatchback", "stationwagen" en "MPV" worden in de bron door elkaar gebruikt
  // (elke Golf 7 staat er als stationwagen); verderop scheiden we op lengte.
  return "";
}

const PLUG_IN =
  /PLUG|PHEV|E-HYBRID|\bGTE\b|\bDM-I\b|TWIN ENGINE|\bTFSI ?E\b|\bSDRIVE ?\d\dE|\bXDRIVE ?\d\dE|\b\d{3} ?D?E\b|\b\d{2}E XDRIVE|\b225XE|\bEM-I\b|IPERFORMANCE/;
const driveOf = (r) => (r.aandrijving === "E" ? "elektrisch" : PLUG_IN.test(plain(r.handelsbenaming ?? "")) ? "plug-in hybride" : "");

const num = (v) => (v === undefined || v === null ? 0 : Math.round(Number(v)) || 0);
const total = (rows) => rows.reduce((s, r) => s + r.n, 0);
function mode(rows, field) {
  const c = new Map();
  for (const r of rows) if (r[field] > 0) c.set(r[field], (c.get(r[field]) ?? 0) + r.n);
  return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
function quantile(rows, field, q) {
  const s = rows.filter((r) => r[field] > 0).sort((a, b) => a[field] - b[field]);
  let left = total(s) * q;
  for (const r of s) if ((left -= r.n) <= 0) return r[field];
  return s.at(-1)?.[field] ?? 0;
}

/** Eén typecode dekt soms twee generaties (C-Klasse 204 en 205); de wielbasis scheidt ze. */
function wheelbaseGroups(rows) {
  const count = new Map();
  for (const r of rows) if (r.wielbasis) count.set(r.wielbasis, (count.get(r.wielbasis) ?? 0) + r.n);
  const centers = [];
  for (const [cm] of [...count].sort((a, b) => b[1] - a[1])) if (centers.every((c) => Math.abs(c - cm) > 3)) centers.push(cm);
  if (!centers.length) return [rows];
  const groups = centers.map(() => []);
  for (const r of rows) {
    const d = centers.map((c) => (r.wielbasis ? Math.abs(c - r.wielbasis) : 0));
    groups[d.indexOf(Math.min(...d))].push(r);
  }
  return groups;
}

/** Lengtes (cm) die meer dan 10 cm uit elkaar liggen en elk genoeg voorkomen. */
function lengthGroups(rows, van) {
  const withLength = rows.filter((r) => r.lengte > 0);
  if (!withLength.length) return [rows];
  const centers = [];
  const count = new Map();
  for (const r of withLength) count.set(r.lengte, (count.get(r.lengte) ?? 0) + r.n);
  const share = total(withLength) * (van ? 0.03 : 0.05);
  for (const [cm] of [...count].sort((a, b) => b[1] - a[1])) {
    const near = [...count].filter(([x]) => Math.abs(x - cm) <= 3).reduce((s, [, n]) => s + n, 0);
    if (near >= share && centers.every((c) => Math.abs(c - cm) >= 6)) centers.push(cm);
  }
  if (centers.length < 2) return [rows];
  const groups = centers.map((cm) => ({ cm, rows: [], extra: [] }));
  const rest = [];
  for (const r of rows) {
    if (!r.lengte) rest.push(r);
    else {
      const g = groups.reduce((a, b) => (Math.abs(b.cm - r.lengte) < Math.abs(a.cm - r.lengte) ? b : a));
      if (Math.abs(g.cm - r.lengte) <= 6) g.rows.push(r);
    }
  }
  // Zonder lengte: bij de grootste groep met dezelfde wielbasis.
  for (const r of rest) {
    const fit = groups.filter((g) => r.wielbasis && Math.abs(mode(g.rows, "wielbasis") - r.wielbasis) <= 1);
    if (fit.length) fit.reduce((a, b) => (total(b.rows) > total(a.rows) ? b : a)).extra.push(r);
  }
  return groups.map((g) => [...g.rows, ...g.extra]).filter((g) => g.length);
}

const SOURCE_BODY = ["hatchback", "stationwagen", "MPV"];
function summary(rows, body, drive) {
  return {
    rows, body, drive, n: total(rows),
    from: quantile(rows, "jaar", 0.03), to: quantile(rows, "jaar", 0.96),
    weight: quantile(rows, "massa", 0.5),
    length: mode(rows, "lengte"), width: mode(rows, "breedte"), height: mode(rows, "hoogte"), wheelbase: mode(rows, "wielbasis"),
    source: mode(rows.map((r) => ({ ...r, i: SOURCE_BODY.indexOf(r.inrichting) + 1 })), "i"),
  };
}
const close = (a, b, d) => !a || !b || Math.abs(a - b) <= d;
/** Deel van de kortste looptijd waarin beide uitvoeringen te koop waren. */
const overlap = (a, b) => (Math.min(a.to, b.to) - Math.max(a.from, b.from) + 1) / (Math.min(a.to - a.from, b.to - b.from) + 1);
const similar = (a, b) => {
  // Zelfde generatie: bumpers en facelifts mogen iets schelen. Opvolgers alleen bij vrijwel gelijke maten.
  const same = overlap(a, b) >= 0.6;
  return (
    a.body === b.body && a.drive === b.drive && overlap(a, b) >= 0 &&
    close(a.length, b.length, same ? 4 : 1) && close(a.wheelbase, b.wheelbase, same ? 3 : 1) && close(a.width, b.width, 6) &&
    ((a.wheelbase && b.wheelbase) || (a.length && b.length))
  );
};

function versionsOf(rows) {
  const byKey = new Map();
  for (const r of rows) {
    const k = [r.body, r.drive, r.type].join("|");
    byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  let out = [];
  for (const same of byKey.values())
    for (const g of wheelbaseGroups(same))
      for (const sub of lengthGroups(g, g[0].body === "Bestelwagen")) out.push(summary(sub, sub[0].body, sub[0].drive));
  out.sort((a, b) => b.n - a.n);
  const merged = [];
  for (const v of out) {
    const i = merged.findIndex((m) => similar(m, v));
    if (i < 0) merged.push(v);
    else merged[i] = summary([...merged[i].rows, ...v.rows], v.body, v.drive);
  }
  const all = total(rows);
  const kept = merged.filter((v) => v.weight && v.n >= Math.max(all > 500 ? 10 : 2, all * 0.004) && (v.length || v.n >= all * 0.03));
  return nameBodies(kept, rows);
}

/** Vult de carrosserie in waar de bron zelf niet betrouwbaar is. */
function nameBodies(kept, rows) {
  const vans = total(rows.filter((r) => r.body === "Bestelwagen"));
  const isVan = vans > total(rows) / 2;
  const together = (a, b) => a !== b && a.length && b.length && overlap(a, b) >= 0.5;
  // "hatchback" of "MPV" zegt in de bron weinig; hoogte (cm) scheidt gewone auto's van SUV's en busjes.
  const low = (v) => !v.height || v.height <= 160;
  const source = (v) => (SOURCE_BODY[v.source - 1] === "MPV" && v.height && v.height <= 155 ? "stationwagen" : SOURCE_BODY[v.source - 1]);
  for (const v of kept) {
    v.label = v.body;
    if (v.body !== "") continue;
    if (isVan) v.label = "Personenbus";
    else if (source(v) === "MPV") v.label = "MPV";
    // Even lang als de sedan van die jaren, of duidelijk langer dan de gewone versie.
    else if (source(v) === "stationwagen" && low(v) && kept.some((o) => together(o, v) && (
      (o.body === "Sedan" && Math.abs(o.length - v.length) <= 10 && close(o.wheelbase, v.wheelbase, 4)) ||
      (o.body === "" && v.length - o.length >= 15 && v.length - o.length <= 45 && close(o.wheelbase, v.wheelbase, 12))
    ))) v.label = "Stationwagen";
  }
  for (const v of kept)
    if (v.label === "" && low(v) && (SOURCE_BODY[v.source - 1] === "hatchback" || kept.some((o) => together(o, v) && o.label === "Stationwagen" && o.length > v.length))) v.label = "Hatchback";
  // Personenauto op grijs kenteken: zelfde auto, dus geen aparte uitvoering.
  return kept.filter((v) => isVan || v.body !== "Bestelwagen" || !kept.some((o) => o.body !== "Bestelwagen" && o.drive === v.drive && close(o.length, v.length, 6)));
}

const plausible = (cm, min, max) => (cm * 10 >= min && cm * 10 <= max ? cm * 10 : 0);

function build(dir) {
  const makes = {};
  const report = [];
  for (const make of Object.keys(MAKES)) {
    const raw = JSON.parse(readFileSync(join(dir, `${make.replace(/[^A-Za-z0-9]/g, "_")}.json`), "utf8"));
    const match = matcher(make);
    const perModel = new Map();
    const missed = new Map();
    let all = 0, hit = 0;
    for (const r of raw) {
      const n = Number(r.n);
      const body = bodyOf(r);
      if (body === null) continue;
      all += n;
      const model = match(r.handelsbenaming) ?? BY_WHEELBASE[make]?.(r);
      if (!model) { missed.set(r.handelsbenaming, (missed.get(r.handelsbenaming) ?? 0) + n); continue; }
      hit += n;
      const row = {
        n, body, drive: driveOf(r), inrichting: r.inrichting, type: r.type ?? "", jaar: num(r.jaar), massa: num(r.massa),
        lengte: num(r.lengte), breedte: num(r.breedte), hoogte: num(r.hoogte_voertuig), wielbasis: num(r.wielbasis),
      };
      if (!perModel.has(model)) perModel.set(model, []);
      perModel.get(model).push(row);
    }
    const models = {};
    for (const [model, rows] of perModel) {
      const v = versionsOf(rows);
      if (!v.length) continue;
      models[model] = v.map((x) => [
        [x.label, x.drive].filter(Boolean).join(", "),
        x.from, x.to,
        x.weight >= 400 && x.weight <= 15000 ? Math.round(x.weight / 5) * 5 : 0,
        plausible(x.length, 1500, 12000), plausible(x.width, 1000, 3000), plausible(x.height, 800, 4000), plausible(x.wheelbase, 1000, 8000),
      ]);
    }
    if (Object.keys(models).length) makes[make] = models;
    const absent = MODELS[make].map((m) => m.name).filter((n) => !models[n]);
    report.push({ make, share: all ? hit / all : 0, absent: [...new Set(absent)], missed: [...missed].sort((a, b) => b[1] - a[1]).slice(0, 8) });
  }
  return { makes, report };
}

if (process.argv[1] === import.meta.filename) {
  const dir = process.argv[2];
  if (!dir) throw new Error("Geef de map van fetch-vehicle-catalog.mjs op");
  const { makes, report } = build(dir);
  const target = join(import.meta.dirname, "../src/lib/vehicles/catalog-data.json");
  const lines = Object.entries(makes).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  writeFileSync(target, `{"generated_at":"${new Date().toISOString().slice(0, 10)}","makes":{\n${lines.join(",\n")}\n}}\n`);
  for (const r of report)
    console.log(`${r.make}: ${(r.share * 100).toFixed(1)}% herkend; zonder gegevens: ${r.absent.join(", ") || "-"}; niet herkend: ${r.missed.map(([k, n]) => `${k} ${n}`).join(" | ")}`);
}
