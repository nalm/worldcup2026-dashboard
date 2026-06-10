export default async function handler(req, res) {
  try {
    const r = await fetch(
      'https://site.api.espn.com/apis/v2/sports/soccer/fifa.world/standings'
    );
    const data = await r.json();
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=60');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
