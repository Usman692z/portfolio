// Rebuilds the GitHub contribution graph in index.html from the public calendar.
// Run by .github/workflows/contributions.yml; also works locally: node scripts/update-heatmap.js
const fs = require('fs');
const path = require('path');
const USER = 'Usman692z';
const file = path.join(__dirname, '..', 'index.html');

async function main() {
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const html = await res.text();

  const counts = {};
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*\sfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    counts[id] = parseInt(text.replace(/,/g, ''), 10) || 0;
  }
  const days = [...html.matchAll(/<td[^>]*\sdata-date="[^"]+"[^>]*>/g)].map(([td]) => {
    const get = (name) => (td.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
    return { date: get('data-date'), level: Number(get('data-level')), count: counts[get('id')] };
  }).sort((a, b) => a.date.localeCompare(b.date));

  // Fail loudly rather than publish a broken graph if GitHub changes its markup
  const total = days.reduce((sum, d) => sum + (d.count || 0), 0);
  const headline = Number((html.match(/([\d,]+)\s+contributions?\s+in/) || [])[1]?.replace(/,/g, ''));
  if (days.length < 360 || days.some((d) => d.count === undefined) || total !== headline) {
    throw new Error(`Unexpected calendar: ${days.length} days, sum ${total}, headline ${headline}`);
  }

  const start = new Date(`${days[0].date}T00:00:00Z`);
  const offset = start.getUTCDay();
  let width = 0;
  const rects = days.map((d) => {
    const pos = Math.round((new Date(`${d.date}T00:00:00Z`) - start) / 864e5) + offset;
    const x = Math.floor(pos / 7) * 13;
    width = Math.max(width, x + 10);
    return `<rect class="l${d.level}" x="${x}" y="${(pos % 7) * 13}" width="10" height="10" rx="2"><title>${d.date}: ${d.count}</title></rect>`;
  }).join('');

  const shown = total.toLocaleString('en-US');
  const asOf = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' });
  let page = fs.readFileSync(file, 'utf8');
  const swap = (pattern, value) => {
    if (!pattern.test(page)) throw new Error(`Not found in index.html: ${pattern}`);
    page = page.replace(pattern, () => value);
  };
  swap(/<svg viewBox="0 0 \d+ 91" role="img" aria-label="GitHub contribution calendar[\s\S]*?<\/svg>/,
    `<svg viewBox="0 0 ${width} 91" role="img" aria-label="GitHub contribution calendar: ${shown} contributions in the last year">${rects}</svg>`);
  swap(/<h3>[\d,]+ contributions in [^<]*<\/h3>/, `<h3>${shown} contributions in the last year</h3>`);
  swap(/as of \d{1,2} \w+ \d{4}/, `as of ${asOf}`);
  fs.writeFileSync(file, page);
  console.log(`${shown} contributions, ${days.length} days`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
