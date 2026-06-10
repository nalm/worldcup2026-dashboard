const ENDPOINTS = [
  'https://site.api.espn.com/apis/v2/sports/soccer/fifa.world/leaders',
  'https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/leaders',
];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');

  for (const url of ENDPOINTS) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const data = await r.json();
      res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=60');
      return res.json(data);
    } catch (_) {
      continue;
    }
  }

  // All endpoints failed or empty — return graceful empty response
  res.setHeader('Cache-Control', 's-maxage=60');
  res.json({ leaders: [] });
}
