export default async function handler(req, res) {
  // Ruhusu CORS ili Pi Browser na tovuti yako ziweze kuwasiliana na API hii
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization'
  );

  // Jibu haraka maombi ya awali ya kivinjari (preflight)
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Hakikisha ombi ni la POST pekee
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Tumia POST.' });
  }

  try {
    // Chukua accessToken iliyotumwa kutoka script.js
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { accessToken } = body || {};

    if (!accessToken) {
      return res.status(400).json({ error: 'accessToken haijatumwa.' });
    }

    // Wasiliana na seva ya Pi Network kuthibitisha token ya mtumiaji
    const piResponse = await fetch('https://api.minepi.com/v2/me', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!piResponse.ok) {
      const errorText = await piResponse.text();
      return res.status(piResponse.status).json({
        error: 'Uthibitisho wa Pi umeshindikana.',
        details: errorText,
      });
    }

    // Data ya mtumiaji aliyethibitishwa (mfano: uid, username)
    const userData = await piResponse.json();

    return res.status(200).json({
      success: true,
      user: userData,
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Hitilafu ya seva imetokea.',
      details: error.message,
    });
  }
}
