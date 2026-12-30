/**
 * Stap 1 van de modellenlijst: haalt per merk de groepen op uit de openbare
 * voertuiggegevens (CC0) en bewaart ze als JSON in een map buiten de repo.
 *
 *   node scripts/fetch-vehicle-catalog.mjs /tmp/voertuigen
 *   node scripts/build-vehicle-catalog.mjs /tmp/voertuigen
 *
 * Bestaande bestanden worden overgeslagen, dus opnieuw starten gaat verder waar het stopte.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MAKES } from "./vehicle-makes.mjs";

const SOURCE = "https://opendata.rdw.nl/resource/m9d7-ebf2.json";
const LIMIT = 50000;
const out = process.argv[2];
if (!out) throw new Error("Geef een map op, bijv. /tmp/voertuigen");
mkdirSync(out, { recursive: true });

async function query(soql) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${SOURCE}?$query=${encodeURIComponent(soql)}`, { signal: AbortSignal.timeout(180_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return await res.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
}

const jobs = Object.entries(MAKES).map(([make, aliases]) => ({ make, aliases }));
async function worker() {
  for (let job; (job = jobs.shift()); ) {
    const file = join(out, `${job.make.replace(/[^A-Za-z0-9]/g, "_")}.json`);
    if (existsSync(file)) continue;
    const names = job.aliases.map((a) => `'${a.replaceAll("'", "''")}'`).join(",");
    const rows = await query(
      `select handelsbenaming,type,inrichting,voertuigsoort,floor(datum_eerste_toelating/10000) as jaar,lengte,breedte,hoogte_voertuig,wielbasis,` +
        `case(cilinderinhoud>0,'V',true,'E') as aandrijving,count(*) as n,avg(case(massa_rijklaar>0,massa_rijklaar)) as massa ` +
        `where merk in (${names}) and datum_eerste_toelating>19980000 and ` +
        `(voertuigsoort='Personenauto' or (voertuigsoort='Bedrijfsauto' and toegestane_maximum_massa_voertuig<=5000)) ` +
        `group by handelsbenaming,type,inrichting,voertuigsoort,jaar,lengte,breedte,hoogte_voertuig,wielbasis,aandrijving ` +
        `order by n desc limit ${LIMIT}`,
    );
    writeFileSync(file, JSON.stringify(rows));
    console.log(job.make, rows.length, rows.length === LIMIT ? "(afgekapt op de zeldzaamste)" : "");
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
