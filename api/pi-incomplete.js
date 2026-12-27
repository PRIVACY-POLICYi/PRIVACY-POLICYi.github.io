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
    const payment = body?.payment || body;
    const paymentId = payment?.identifier || body?.paymentId;

    if (!paymentId) {
      return res.status(400).json({ error: 'paymentId au payment.identifier haijatumwa.' });
    }

    const encodedId = encodeURIComponent(paymentId);

    // 1. Pata taarifa za sasa za malipo kutoka kwenye seva ya Pi Network
    const getResponse = await fetch(
      `https://api.minepi.com/v2/payments/${encodedId}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Key ${piApiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const getText = await getResponse.text();
    let paymentData;
    try {
      paymentData = JSON.parse(getText);
    } catch {
      paymentData = { raw: getText };
    }

    if (!getResponse.ok) {
      return res.status(getResponse.status).json({
        error: 'Imeshindikana kupata taarifa za malipo yasiyokamilika.',
        details: paymentData,
      });
    }

    // 2. Ikiwa muamala una txid na bado haujakamilishwa kwenye seva ya Pi, jaribu kuukamilisha
    const txid = paymentData?.transaction?.txid || body?.txid;
    const developerCompleted = Boolean(paymentData?.status?.developer_completed);

    if (txid && !developerCompleted) {
      const completeResponse = await fetch(
        `https://api.minepi.com/v2/payments/${encodedId}/complete`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${piApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ txid }),
        }
      );

      const completeText = await completeResponse.text();
      let completedData;
      try {
        completedData = JSON.parse(completeText);
      } catch {
        completedData = { raw: completeText };
      }

      if (!completeResponse.ok) {
        return res.status(completeResponse.status).json({
          error: 'Malipo yalipatikana lakini kukamilisha (complete) kumeshindikana.',
          payment: paymentData,
          details: completedData,
        });
      }

      return res.status(200).json({
        success: true,
        action: 'completed',
        payment: completedData,
      });
    }

    // 3. Kama haina txid (mfano ilikatizwa kabla ya blockchain), rudisha hali ili app iishughulikie
    return res.status(200).json({
      success: true,
      action: 'pending_or_cancelled',
      payment: paymentData,
    });
  } catch (error) {
    return res.status(500).json({
      error: 'Hitilafu ya seva imetokea.',
      details: error.message,
    });
  }
}
