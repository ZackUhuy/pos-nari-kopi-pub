export default async function handler(req, res) {
  // Set CORS headers for same-origin and proxy safety
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { query, method, body } = req;
    const action = query.action;

    if (!action) {
      return res.status(400).json({ status: 'error', message: 'Action parameter is required' });
    }

    const apiUrl = process.env.VITE_API_URL;
    const apiSecret = process.env.VITE_API_SECRET;

    if (!apiUrl || !apiSecret) {
      return res.status(500).json({
        status: 'error',
        message: 'Server environment variables VITE_API_URL or VITE_API_SECRET are not configured on Vercel.'
      });
    }

    // Construct target Apps Script URL
    const targetUrl = new URL(apiUrl);

    // Copy all query parameters from original client request
    for (const key of Object.keys(query)) {
      targetUrl.searchParams.set(key, query[key]);
    }

    // Enforce the correct API secret from the server side
    targetUrl.searchParams.set('secret', apiSecret);

    // Forward the request to Google Apps Script
    let response;
    if (method === 'POST') {
      response = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: typeof body === 'object' ? JSON.stringify(body) : body,
        redirect: 'follow',
      });
    } else {
      response = await fetch(targetUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
      });
    }

    if (!response.ok) {
      return res.status(response.status).json({
        status: 'error',
        message: `Google Apps Script returned status ${response.status}`
      });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    console.error('[Proxy Error]:', error);
    return res.status(500).json({
      status: 'error',
      message: error.message || 'Internal Server Error'
    });
  }
}
