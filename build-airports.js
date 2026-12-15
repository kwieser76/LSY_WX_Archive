#!/usr/bin/env node
// ---------------------------------------------------------------------------
// build-airports.js
// Writes tools/wx-archive/airports.json, the airport list of the public METAR/TAF archive: every airport
// that OurAirports (public domain) types as "large_airport" with scheduled service and a 4-letter ICAO
// code, in Europe, North America and the Middle East (the regions of the briefing's weather maps).
// A neutral rule on purpose: the list must not show which airports the briefing itself looks at.
// Since 14 Dec 2026 the public archive captures the same kind of airport worldwide (see "public" below).
//
//   curl -sO https://davidmegginson.github.io/ourairports-data/airports.csv
//   node tools/wx-archive/build-airports.js airports.csv                  → tools/wx-archive/airports.json (three regions)
//   node tools/wx-archive/build-airports.js airports.csv world            → tools/wx-archive/airports-world.json (the rest of the world)
//   node tools/wx-archive/build-airports.js airports.csv public <file>    → both lists in one file: the list of the public archive
//   node tools/wx-archive/build-airports.js airports.csv positions        → code and position of both lists, for the briefing's page
// Re-run about once a year, or when the briefing adds an airport outside the list (the reader warns).
// ---------------------------------------------------------------------------
'use strict';
const fs = require('fs');
const path = require('path');

const ME = new Set(['AE', 'SA', 'QA', 'BH', 'KW', 'OM', 'IR', 'IQ', 'IL', 'JO', 'LB', 'SY', 'YE', 'EG', 'TR', 'CY']);
// RFC 4180 CSV: quoted fields may hold commas and doubled quotes.
function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function select(rows) {
  const h = rows[0], ix = n => h.indexOf(n);
  const [iT, iS, iI, iC, iK] = ['type', 'scheduled_service', 'icao_code', 'continent', 'iso_country'].map(ix);
  return [...new Set(rows.slice(1).filter(r => r[iT] === 'large_airport' && r[iS] === 'yes' && /^[A-Z]{4}$/.test(r[iI] || '') &&
    (r[iC] === 'EU' || r[iC] === 'NA' || ME.has(r[iK]))).map(r => r[iI]))].sort();
}
// The second neutral list (14 Dec 2026): every large airport with scheduled service and a 4-letter ICAO code outside the
// list above. The briefing reads the airports of its world overview from the IEM archive with this list, in two halves
// (one request with all of it is too long: HTTP 414).
function selectWorld(rows) {
  const h = rows[0], ix = n => h.indexOf(n), [iT, iS, iI] = ['type', 'scheduled_service', 'icao_code'].map(ix), reg = new Set(select(rows));
  return [...new Set(rows.slice(1).filter(r => r[iT] === 'large_airport' && r[iS] === 'yes' && /^[A-Z]{4}$/.test(r[iI] || '') && !reg.has(r[iI])).map(r => r[iI]))].sort();
}
module.exports = { parseCsv, select, selectWorld };
if (require.main === module) {
  const rows = parseCsv(fs.readFileSync(process.argv[2], 'utf8'));
  if (process.argv[3] === 'public') {   // the list for the public archive once it captures the world: both lists in one, to a path of your choice
    const all = [...new Set(select(rows).concat(selectWorld(rows)))].sort();
    fs.writeFileSync(process.argv[4], JSON.stringify(all) + '\n');
    console.log(process.argv[4] + ': ' + all.length + ' airports');
  } else if (process.argv[3] === 'positions') {   // the page's table of positions for the layer "Other airports": both lists, code and position only
    const h = rows[0], iI = h.indexOf('icao_code'), iLa = h.indexOf('latitude_deg'), iLo = h.indexOf('longitude_deg'), want = new Set(select(rows).concat(selectWorld(rows))), seen = new Set(), out = [];
    rows.slice(1).forEach(r => { const c = r[iI], la = +r[iLa], lo = +r[iLo]; if (!want.has(c) || seen.has(c) || !isFinite(la) || !isFinite(lo)) return; seen.add(c); out.push(c + Math.round(la * 100) + ',' + Math.round(lo * 100)); });
    out.sort();
    const file = path.join(__dirname, '..', '..', 'dashboard', 'src', 'shared', 'archive-airports.js');
    fs.writeFileSync(file, '// Positions of the airports of the METAR archive lists (tools/wx-archive/build-airports.js positions): code, lat*100, lon*100.\n// Source: OurAirports (public domain). A neutral list: every large airport with scheduled service and a 4-letter ICAO code.\nvar LSY_ARC_APT="' + out.join(';') + '";\n');
    console.log('archive-airports.js: ' + out.length + ' airports');
  } else if (process.argv[3] === 'world') {   // only the world list; airports.json (the public archive's list) is left as it is
    const w = selectWorld(rows);
    fs.writeFileSync(path.join(__dirname, 'airports-world.json'), JSON.stringify(w) + '\n');
    console.log('airports-world.json: ' + w.length + ' airports');
  } else {
    const list = select(rows);
    fs.writeFileSync(path.join(__dirname, 'airports.json'), JSON.stringify(list) + '\n');
    console.log('airports.json: ' + list.length + ' airports');
  }
}
