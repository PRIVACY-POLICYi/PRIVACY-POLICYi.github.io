export default async function handler(req, res) {
  // Ruhusu CORS ili Pi Browser na tovuti yako ziweze kuwasiliana na API hii
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Tumia POST.' });
  }

  const piApiKey = process.env.PI_API_KEY;
  if (!piApiKey) {
    return res.status(500).json({
      error: 'PI_API_KEY haijawekwa kwenye Environment Variables za Vercel.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { paymentId, txid } = body || {};

    if (!paymentId) {
      return res.status(400).json({ error: 'paymentId haijatumwa.' });
    }

    if (!txid) {
      return res.status(400).json({ error: 'txid haijatumwa.' });
    }

    // Kamilisha muamala (complete) kwenye seva ya Pi Network
    const piResponse = await fetch(
      `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/complete`,
      {
        method: 'POST',
        headers: {
          Authorization: `Key ${piApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ txid }),
      }
    );

    const responseText = await piResponse.text();
    let paymentData;
    try {
      paymentData = JSON.parse(responseText);
    } catch {
      paymentData = { raw: responseText };
    }

    if (!piResponse.ok) {
      return res.status(piResponse.status).json({
        error: 'Kukamilisha malipo (complete) kwenye Pi kumeshindikana.',
        details: paymentData,
      });
    }

    return res.status(200).json({
      success: true,
      payment: paymentData,
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Hitilafu ya seva imetokea.',
      details: error.message,
    });
  }
}
