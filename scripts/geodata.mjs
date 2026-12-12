// Builds the regions of map tabs in src/geodata/ from Natural Earth (public domain, https://www.naturalearthdata.com):
// the countries from the 1:50m admin-0 countries, the first-level subdivisions of each country from the 1:10m admin-1
// states and provinces. Each region set is simplified for its own extent, quantized as TopoJSON and written as one file
// that the widget loads only when a map tab shows it.
//
//   npm install --no-save mapshaper@0.6
//   node --max-old-space-size=4096 scripts/geodata.mjs ne_50m_admin_0_countries.shp ne_10m_admin_1_states_provinces.shp [aliases.json]
//
// The optional third argument writes the region names and codes of every set without shapes, for services that need to
// know which names a map tab matches (the edumix ingest service embeds it).
import fs from "node:fs";
import path from "node:path";
import mapshaper from "mapshaper";

const [admin0, admin1, aliasesFile] = process.argv.slice(2);
if (!admin0 || !admin1) {
  console.error("usage: node scripts/geodata.mjs <admin-0 countries .shp> <admin-1 states and provinces .shp> [aliases.json]");
  process.exit(1);
}
const out = path.resolve("src/geodata");

/** The key of a region name: as normalizeRegion in src/model/regions.ts. Keep the two equal. */
const normalizeKey = (text) =>
  String(text).toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");
const transliterate = (text) =>
  text.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss");
/** The keys of names: each as written and without accents; German names also with their umlauts written out. */
function keysOf(names, german = []) {
  const keys = new Set();
  for (const name of [...names, ...german]) {
    if (typeof name !== "string" || !name.trim() || name === "-99" || name === "-1") continue;
    const variants = german.includes(name) ? [name, fold(name), transliterate(name), fold(transliterate(name))] : [name, fold(name)];
    for (const variant of variants) {
      const key = normalizeKey(variant);
      if (key) keys.add(key);
    }
  }
  return keys;
}
const split = (text) => (text ? String(text).split(/[|,]/).map((part) => part.trim()).filter(Boolean) : []);
const valid = (code, length) => typeof code === "string" && new RegExp(`^[A-Z]{${length}}$`).test(code);

async function run(commands, input) {
  return mapshaper.applyCommands(commands, input);
}

async function readShapes(file, fields) {
  const output = await run(`-i ${JSON.stringify(file)} encoding=utf8 -filter-fields ${fields.join(",")} -o format=geojson precision=0.0001 out.json`);
  return JSON.parse(output["out.json"]);
}

// ─── Region names ────────────────────────────────────────────────────────────

// Regions that Natural Earth does not hold as features but as groups of them, with their ISO 3166-2 codes and their names
// in English and German. France, Italy and Spain group departments and provinces into regions and autonomous
// communities, the United Kingdom its counties into its four countries.
const GROUPS = {
  FRA: {
    field: "region",
    regions: {
      "Auvergne-Rhône-Alpes": ["FR-ARA", "Auvergne-Rhône-Alpes", "Auvergne-Rhône-Alpes"],
      "Bourgogne-Franche-Comté": ["FR-BFC", "Bourgogne-Franche-Comté", "Bourgogne-Franche-Comté"],
      Bretagne: ["FR-BRE", "Brittany", "Bretagne"],
      "Centre-Val de Loire": ["FR-CVL", "Centre-Val de Loire", "Centre-Val de Loire"],
      Corse: ["FR-COR", "Corsica", "Korsika"],
      "Grand Est": ["FR-GES", "Grand Est", "Grand Est"],
      "Hauts-de-France": ["FR-HDF", "Hauts-de-France", "Hauts-de-France"],
      "Île-de-France": ["FR-IDF", "Île-de-France", "Île-de-France"],
      Normandie: ["FR-NOR", "Normandy", "Normandie"],
      "Nouvelle-Aquitaine": ["FR-NAQ", "Nouvelle-Aquitaine", "Nouvelle-Aquitaine"],
      Occitanie: ["FR-OCC", "Occitania", "Okzitanien"],
      "Pays de la Loire": ["FR-PDL", "Pays de la Loire", "Pays de la Loire"],
      "Provence-Alpes-Côte-d'Azur": ["FR-PAC", "Provence-Alpes-Côte d'Azur", "Provence-Alpes-Côte d’Azur"],
      Guadeloupe: ["FR-971", "Guadeloupe", "Guadeloupe", ["GP", "FR-GP"]],
      Martinique: ["FR-972", "Martinique", "Martinique", ["MQ", "FR-MQ"]],
      "Guyane française": ["FR-973", "French Guiana", "Französisch-Guayana", ["GF", "FR-GF", "Guyane"]],
      Réunion: ["FR-974", "Réunion", "Réunion", ["RE", "FR-RE", "La Réunion"]],
      Mayotte: ["FR-976", "Mayotte", "Mayotte", ["YT", "FR-YT"]],
    },
  },
  ITA: {
    field: "region",
    regions: {
      Piemonte: ["IT-21", "Piedmont", "Piemont"],
      "Valle d'Aosta": ["IT-23", "Aosta Valley", "Aostatal", ["Vallée d'Aoste"]],
      Lombardia: ["IT-25", "Lombardy", "Lombardei"],
      "Trentino-Alto Adige": ["IT-32", "Trentino-South Tyrol", "Trentino-Südtirol", ["Trentino-Alto Adige/Südtirol"]],
      Veneto: ["IT-34", "Veneto", "Venetien"],
      "Friuli-Venezia Giulia": ["IT-36", "Friuli-Venezia Giulia", "Friaul-Julisch Venetien"],
      Liguria: ["IT-42", "Liguria", "Ligurien"],
      "Emilia-Romagna": ["IT-45", "Emilia-Romagna", "Emilia-Romagna"],
      Toscana: ["IT-52", "Tuscany", "Toskana"],
      Umbria: ["IT-55", "Umbria", "Umbrien"],
      Marche: ["IT-57", "Marche", "Marken"],
      Lazio: ["IT-62", "Lazio", "Latium"],
      Abruzzo: ["IT-65", "Abruzzo", "Abruzzen"],
      Molise: ["IT-67", "Molise", "Molise"],
      Campania: ["IT-72", "Campania", "Kampanien"],
      Apulia: ["IT-75", "Apulia", "Apulien", ["Puglia"]],
      Basilicata: ["IT-77", "Basilicata", "Basilikata"],
      Calabria: ["IT-78", "Calabria", "Kalabrien"],
      Sicily: ["IT-82", "Sicily", "Sizilien", ["Sicilia"]],
      Sardegna: ["IT-88", "Sardinia", "Sardinien"],
    },
  },
  ESP: {
    field: "region",
    regions: {
      Andalucía: ["ES-AN", "Andalusia", "Andalusien"],
      Aragón: ["ES-AR", "Aragon", "Aragonien"],
      Asturias: ["ES-AS", "Asturias", "Asturien", ["Principado de Asturias"]],
      "Canary Is.": ["ES-CN", "Canary Islands", "Kanarische Inseln", ["Canarias", "Islas Canarias", "Kanaren"]],
      Cantabria: ["ES-CB", "Cantabria", "Kantabrien"],
      "Castilla y León": ["ES-CL", "Castile and León", "Kastilien und León"],
      "Castilla-La Mancha": ["ES-CM", "Castilla–La Mancha", "Kastilien-La Mancha"],
      Cataluña: ["ES-CT", "Catalonia", "Katalonien", ["Catalunya"]],
      Extremadura: ["ES-EX", "Extremadura", "Extremadura"],
      Galicia: ["ES-GA", "Galicia", "Galicien"],
      "Islas Baleares": ["ES-IB", "Balearic Islands", "Balearen", ["Illes Balears"]],
      "La Rioja": ["ES-RI", "La Rioja", "La Rioja"],
      Madrid: ["ES-MD", "Community of Madrid", "Madrid", ["Comunidad de Madrid"]],
      Murcia: ["ES-MC", "Region of Murcia", "Murcia", ["Región de Murcia"]],
      "Foral de Navarra": ["ES-NC", "Navarre", "Navarra", ["Navarra", "Comunidad Foral de Navarra"]],
      "País Vasco": ["ES-PV", "Basque Country", "Baskenland", ["Euskadi"]],
      Valenciana: ["ES-VC", "Valencian Community", "Valencia", ["Comunitat Valenciana", "Comunidad Valenciana"]],
      Ceuta: ["ES-CE", "Ceuta", "Ceuta"],
      Melilla: ["ES-ML", "Melilla", "Melilla"],
    },
  },
  GBR: {
    field: "geonunit",
    regions: {
      England: ["GB-ENG", "England", "England"],
      Scotland: ["GB-SCT", "Scotland", "Schottland"],
      Wales: ["GB-WLS", "Wales", "Wales", ["Cymru"]],
      "Northern Ireland": ["GB-NIR", "Northern Ireland", "Nordirland"],
    },
  },
};

// Names of countries that Natural Earth does not spell out, by ISO 3166-1 alpha-3 code.
const COUNTRY_NAMES = {
  USA: ["USA", "U.S.", "U.S.A.", "United States", "Vereinigte Staaten", "Vereinigte Staaten von Amerika"],
  GBR: ["UK", "U.K.", "Great Britain", "Britain", "Großbritannien", "Vereinigtes Königreich"],
  RUS: ["Russia", "Russland", "Russian Federation", "Russische Föderation"],
  KOR: ["South Korea", "Korea, South", "Republic of Korea", "Korea, Republic of", "Südkorea"],
  PRK: ["North Korea", "Korea, North", "Nordkorea"],
  CZE: ["Czechia", "Czech Republic", "Tschechien", "Tschechische Republik"],
  CIV: ["Ivory Coast", "Côte d'Ivoire", "Elfenbeinküste"],
  NLD: ["Holland", "Niederlande"],
  MMR: ["Burma", "Myanmar"],
  SWZ: ["Swaziland", "Eswatini", "Swasiland"],
  MKD: ["Macedonia", "North Macedonia", "Nordmazedonien", "Mazedonien"],
  TUR: ["Turkey", "Türkiye", "Türkei"],
  VAT: ["Vatican", "Vatican City", "Holy See", "Vatikanstadt", "Vatikan"],
  COD: ["DR Congo", "DRC", "Congo-Kinshasa", "Democratic Republic of the Congo", "Demokratische Republik Kongo", "Kongo-Kinshasa"],
  COG: ["Congo-Brazzaville", "Republic of the Congo", "Republik Kongo", "Kongo-Brazzaville"],
  TLS: ["East Timor", "Timor-Leste", "Osttimor"],
  CPV: ["Cape Verde", "Cabo Verde", "Kap Verde"],
  PSE: ["Palestine", "Palästina", "State of Palestine"],
  VNM: ["Vietnam", "Viet Nam"],
  LAO: ["Laos", "Lao PDR"],
  IRN: ["Iran", "Islamic Republic of Iran"],
  SYR: ["Syria", "Syrien"],
  BOL: ["Bolivia", "Bolivien"],
  VEN: ["Venezuela"],
  TZA: ["Tanzania", "Tansania"],
  MDA: ["Moldova", "Moldau", "Moldawien", "Republic of Moldova"],
  BRN: ["Brunei", "Brunei Darussalam"],
  FSM: ["Micronesia", "Mikronesien"],
  TWN: ["Taiwan"],
  BIH: ["Bosnia", "Bosnia-Herzegovina", "Bosnien", "Bosnien-Herzegowina"],
  ARE: ["UAE", "VAE", "Emirates"],
  CAF: ["CAR", "ZAR"],
  DOM: ["Dominican Rep."],
  GNQ: ["Equatorial Guinea", "Äquatorialguinea"],
  KOS: ["Kosovo", "XK", "XKX"],
};

// ─── Shapes ──────────────────────────────────────────────────────────────────

/** The bounding box [west, south, east, north] of polygon rings in degrees. */
function bbox(rings) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const ring of rings) for (const [x, y] of ring) {
    west = Math.min(west, x); east = Math.max(east, x); south = Math.min(south, y); north = Math.max(north, y);
  }
  return [west, south, east, north];
}
const polygonsOf = (geometry) => (!geometry ? [] : geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : []);
const area = (box) => Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1]);
const distance = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * Leaves out polygons far from a country's mainland, such as overseas departments and remote islands, so that the map
 * shows the mainland at a readable size: starting from the largest polygon, polygons within five degrees or half the
 * diagonal of what is kept so far join it. Returns the extent kept.
 */
function keepMainland(features) {
  const parts = features.flatMap((feature) => polygonsOf(feature.geometry).map((polygon) => ({ feature, polygon, box: bbox(polygon) })));
  if (parts.length === 0) return null;
  parts.sort((a, b) => area(b.box) - area(a.box));
  let extent = parts[0].box;
  const kept = new Set([parts[0]]);
  for (let changed = true; changed; ) {
    changed = false;
    const reach = Math.max(5, Math.hypot(extent[2] - extent[0], extent[3] - extent[1]) / 2);
    for (const part of parts) {
      if (kept.has(part) || distance(part.box, extent) > reach) continue;
      kept.add(part);
      extent = union(extent, part.box);
      changed = true;
    }
  }
  for (const feature of features) {
    const polygons = parts.filter((part) => part.feature === feature && kept.has(part)).map((part) => part.polygon);
    feature.geometry = polygons.length === 0 ? null : polygons.length === 1 ? { type: "Polygon", coordinates: polygons[0] } : { type: "MultiPolygon", coordinates: polygons };
  }
  return extent;
}

/** The size of an extent in meters, for the simplification interval. */
function extentMeters([west, south, east, north]) {
  const latitude = ((south + north) / 2) * (Math.PI / 180);
  return Math.max((east - west) * Math.cos(latitude), north - south) * 111320;
}

/** Dissolves features by their `key`, simplifies them to about 1/900 of the extent and writes them as TopoJSON. */
async function topology(features, interval, mainland) {
  const collection = { type: "FeatureCollection", features: features.map((feature) => ({ type: "Feature", properties: { key: feature.properties.key }, geometry: feature.geometry })) };
  const simplified = await run(`-i in.json -dissolve key -simplify interval=${Math.round(interval)} keep-shapes -o format=geojson precision=0.0001 out.json`, { "in.json": collection });
  const dissolved = JSON.parse(simplified["out.json"]);
  const extent = mainland ? keepMainland(dissolved.features) : bbox(dissolved.features.flatMap((feature) => polygonsOf(feature.geometry).flat()));
  dissolved.features = dissolved.features.filter((feature) => feature.geometry);
  const output = await run(`-i in.json -o format=topojson quantization=10000 id-field=key out.json`, { "in.json": dissolved });
  const topo = JSON.parse(output["out.json"]);
  const objects = Object.values(topo.objects);
  const geometries = objects.flatMap((object) => object.geometries ?? []);
  for (const geometry of geometries) delete geometry.properties;
  topo.objects = { regions: { type: "GeometryCollection", geometries } };
  delete topo.bbox;
  return { topo, extent };
}

/** The height of a set's map as a share of its width, roughly: the countries on Equal Earth without Antarctica, the US states on Albers USA, else from the extent. */
function aspectOf(id, extent) {
  if (id === "world") return 0.45;
  if (id === "US") return 0.62;
  const [west, south, east, north] = extent;
  const width = (east - west) * Math.cos(((south + north) / 2) * (Math.PI / 180));
  return Math.round(Math.min(2.5, Math.max(0.3, (north - south) / Math.max(width, 0.01))) * 100) / 100;
}

/** The projection of a set: the countries on Equal Earth, the US states on Albers USA, other subdivisions on an equal-area conic around them. */
function projectionOf(id, extent) {
  if (id === "world") return { type: "equalEarth" };
  if (id === "US") return { type: "albersUsa" };
  const [west, south, east, north] = extent;
  const round = (value) => Math.round(value * 10) / 10;
  const span = north - south;
  return { type: "conicEqualArea", rotate: [round(-(west + east) / 2), 0], parallels: [round(south + span / 6), round(north - span / 6)] };
}

/**
 * The aliases of the regions of a set, each kept for one region only: codes and the region's own names first, the other
 * names after them where no region took them yet; a name two regions share at the same rank matches neither.
 */
function resolveAliases(regions) {
  const owner = new Map();
  for (const rank of ["primary", "secondary"]) {
    const claims = new Map();
    for (const region of regions) for (const key of region[rank]) {
      if (owner.has(key)) continue;
      const claimants = claims.get(key) ?? new Set();
      claimants.add(region.id);
      claims.set(key, claimants);
    }
    for (const [key, claimants] of claims) if (claimants.size === 1) owner.set(key, [...claimants][0]);
  }
  return regions.map((region) => [region.id, region.en, region.de, [...owner].filter(([, id]) => id === region.id).map(([key]) => key)]);
}

// ─── Sets ────────────────────────────────────────────────────────────────────

const COUNTRY_FIELDS = ["ADM0_A3", "ISO_A2", "ISO_A2_EH", "ISO_A3", "ISO_A3_EH", "WB_A2", "WB_A3", "NAME", "NAME_LONG", "ADMIN", "GEOUNIT", "SUBUNIT", "BRK_NAME", "FORMAL_EN", "NAME_SORT", "NAME_ALT", "NAME_CIAWF",
  "NAME_EN", "NAME_DE", "NAME_FR", "NAME_ES", "NAME_IT", "NAME_NL", "NAME_PT"];

async function world() {
  const shapes = await readShapes(admin0, COUNTRY_FIELDS);
  const regions = new Map();
  const features = [];
  for (const feature of shapes.features) {
    const p = feature.properties;
    if (p.ADM0_A3 === "ATA") continue;
    const id = valid(p.ISO_A3_EH, 3) ? p.ISO_A3_EH : p.ADM0_A3;
    const codes = [id, p.ADM0_A3, p.ISO_A3, p.ISO_A3_EH, p.ISO_A2, p.ISO_A2_EH].filter((code) => valid(code, 2) || valid(code, 3));
    const en = p.NAME_EN || p.NAME;
    const de = p.NAME_DE || en;
    const primary = keysOf([...codes, en, p.NAME], [de]);
    const secondary = keysOf([p.WB_A2, p.WB_A3, p.NAME_LONG, p.ADMIN, p.GEOUNIT, p.SUBUNIT, p.BRK_NAME, p.FORMAL_EN, p.NAME_SORT, p.NAME_CIAWF, ...split(p.NAME_ALT),
      p.NAME_FR, p.NAME_ES, p.NAME_IT, p.NAME_NL, p.NAME_PT], COUNTRY_NAMES[id] ?? COUNTRY_NAMES[p.ADM0_A3] ?? []);
    // Territories that count as part of a country (Australia's islands in the Indian Ocean) are one region with it,
    // named as the country itself.
    const known = regions.get(id);
    if (!known) regions.set(id, { id, en, de, primary, secondary });
    else {
      if (p.ADM0_A3 === id) Object.assign(known, { en, de });
      for (const key of primary) known.primary.add(key);
      for (const key of secondary) known.secondary.add(key);
    }
    features.push({ properties: { key: id }, geometry: feature.geometry });
  }
  const { topo } = await topology(features, 25000, false);
  return { id: "world", projection: projectionOf("world"), aspect: aspectOf("world"), regions: resolveAliases([...regions.values()]), topology: topo };
}

/** Short names in common use that Natural Earth lacks. */
const SUBDIVISION_NAMES = { "DE-NW": ["NRW"], "DE-MV": ["Meck-Pomm", "Mecklenburg-Western Pomerania"], "US-DC": ["Washington, D.C.", "Washington DC"] };

const SUBDIVISION_FIELDS = ["adm0_a3", "iso_a2", "iso_3166_2", "adm1_code", "name", "name_alt", "name_local", "name_en", "name_de", "name_fr", "name_es", "name_it", "name_nl", "name_pt",
  "gn_name", "woe_name", "postal", "region", "region_cod", "geonunit"];

async function subdivisions() {
  const shapes = await readShapes(admin1, SUBDIVISION_FIELDS);
  const byCountry = new Map();
  for (const feature of shapes.features) {
    const p = feature.properties;
    // Units without any name are placeholders of Natural Earth (adm1_code "RUS+99?").
    if (!valid(p.iso_a2, 2) || !(p.name_en || p.name || p.gn_name || p.woe_name)) continue;
    const list = byCountry.get(p.iso_a2) ?? [];
    list.push(feature);
    byCountry.set(p.iso_a2, list);
  }
  const sets = [];
  for (const [code, features] of [...byCountry].sort(([a], [b]) => a.localeCompare(b))) {
    const country = features[0].properties.adm0_a3;
    const group = GROUPS[country];
    const regions = new Map();
    for (const feature of features) {
      const p = feature.properties;
      let region;
      if (group) {
        const [id, en, de, more = []] = group.regions[p[group.field]] ?? [];
        if (!id) throw new Error(`no region for ${country} ${p[group.field]}`);
        region = regions.get(id) ?? { id, en, de, primary: keysOf([id, id.slice(3), en, p[group.field], ...more], [de]), secondary: keysOf([p.region_cod]) };
      } else {
        const id = /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(p.iso_3166_2) ? p.iso_3166_2 : p.adm1_code;
        const en = p.name_en || p.name || p.gn_name || p.woe_name;
        const de = p.name_de || p.name || en;
        region = regions.get(id) ?? { id, en, de, primary: new Set(), secondary: new Set() };
        // Local names are German in Germany, Austria and Switzerland, so they are written with umlauts both ways.
        for (const key of keysOf([id, id.includes("-") ? id.slice(id.indexOf("-") + 1) : "", p.name_en, ...(SUBDIVISION_NAMES[id] ?? [])], [p.name, p.name_de])) region.primary.add(key);
        for (const key of keysOf([p.postal, p.gn_name, p.woe_name, p.name_fr, p.name_es, p.name_it, p.name_nl, p.name_pt], [...split(p.name_alt), ...split(p.name_local)])) region.secondary.add(key);
      }
      regions.set(region.id, region);
      p.key = region.id;
    }
    if (regions.size < 2) continue;
    const box = bbox(features.flatMap((feature) => polygonsOf(feature.geometry).flat()));
    const { topo, extent } = await topology(features, extentMeters(box) / 900, code !== "US");
    if (!extent) continue;
    sets.push({ id: code, projection: projectionOf(code, extent), aspect: aspectOf(code, extent), regions: resolveAliases([...regions.values()]), topology: topo });
    process.stdout.write(code + " ");
  }
  return sets;
}

// ─── Output ──────────────────────────────────────────────────────────────────

const written = [];
function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = JSON.stringify(value);
  fs.writeFileSync(file, text);
  written.push([path.relative(out, file), text.length]);
}

const countries = await world();
write(path.join(out, "world.json"), countries);
const states = await subdivisions();
fs.rmSync(path.join(out, "subdivisions"), { recursive: true, force: true });
for (const set of states) write(path.join(out, "subdivisions", `${set.id}.json`), set);
write(path.join(out, "sets.json"), states.map((set) => set.id));
if (aliasesFile) {
  const index = Object.fromEntries([countries, ...states].map((set) => [set.id, set.regions.map(([id, , , aliases]) => [id, ...aliases])]));
  fs.writeFileSync(aliasesFile, JSON.stringify(index));
}
const total = written.reduce((sum, [, size]) => sum + size, 0);
console.log(`\n${written.length} files, ${(total / 1024).toFixed(0)} KiB; world ${(written[0][1] / 1024).toFixed(0)} KiB; largest:`,
  written.slice(1).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([file, size]) => `${file} ${(size / 1024).toFixed(0)} KiB`).join(", "));
