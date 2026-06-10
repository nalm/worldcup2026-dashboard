export default async function handler(req, res) {
  const { date } = req.query;
  const today = new Date().toLocaleDateString('sv-SE').replace(/-/g, '');
  const d = date || today;

  try {
    const r = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/scoreboard?dates=${d}&limit=50`
    );
    const data = await r.json();
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=30');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
