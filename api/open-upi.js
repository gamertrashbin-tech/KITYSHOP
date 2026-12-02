import { dbGet } from '../server/commerce.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtml(title, bodyHtml, headHtml = '') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #020617;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .card {
      width: 100%;
      max-width: 400px;
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 24px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.45);
    }
    .badge {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.28);
      color: #34d399;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
    }
    .sub {
      margin: 8px 0 0;
      font-size: 13px;
      color: #94a3b8;
    }
    .btn {
      display: block;
      width: 100%;
      margin-top: 22px;
      padding: 14px 16px;
      border-radius: 14px;
      background: #10b981;
      color: #020617;
      font-size: 14px;
      font-weight: 800;
      text-decoration: none;
      border: 0;
      cursor: pointer;
    }
    .btn:active { opacity: 0.9; }
    .upi-box {
      margin-top: 16px;
      padding: 12px;
      border-radius: 12px;
      background: #020617;
      border: 1px solid #1e293b;
      font-size: 12px;
      color: #cbd5e1;
      word-break: break-all;
    }
    .hint {
      margin: 18px 0 0;
      font-size: 12px;
      line-height: 1.5;
      color: #64748b;
    }
  </style>
  ${headHtml}
</head>
<body>
  <div id="upi-card" class="card">
    ${bodyHtml}
  </div>
</body>
</html>`;
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (request.method !== 'GET') {
    return response.status(405).send(renderHtml('Method Not Allowed', '<h1>Method Not Allowed</h1><p class="sub">Please return to the store and try again.</p>'));
  }

  try {
    const rawOrderId = String(request.query?.orderId || '').trim();
    if (!rawOrderId) {
      return response.status(400).send(renderHtml('Invalid Order', '<h1>Invalid Payment Link</h1><p class="sub">Please return to Telegram and start your payment again.</p>'));
    }

    const sessionKey = rawOrderId.replace(/[.$#[\]/]/g, '_');
    const session = await dbGet(`apiCheckoutSessions/${sessionKey}`);
    if (!session) {
      return response.status(404).send(renderHtml('Session Expired', '<h1>Payment Session Not Found</h1><p class="sub">This payment link may have expired. Please return to Telegram and start a new order.</p>'));
    }

    if (session.status === 'fulfilled') {
      return response.status(200).send(
        renderHtml(
          'Payment Completed',
          '<div class="badge">Payment Verified</div><h1>Already Paid</h1><p class="sub">Your order is complete. Switch back to Telegram to view your license key.</p>'
        )
      );
    }

    const upiIntent = String(session.upiIntent || '').trim();
    if (!upiIntent.toLowerCase().startsWith('upi://')) {
      return response.status(400).send(renderHtml('Unavailable', '<h1>UPI App Link Unavailable</h1><p class="sub">Please return to Telegram and scan the UPI QR code to pay.</p>'));
    }

    const amount = Number(session.finalAmount || 0);
    const productLabel = [session.productName, session.durationName].filter(Boolean).join(' · ');
    const safeUpiAttr = escapeHtml(upiIntent);
    const safeUpiJson = JSON.stringify(upiIntent).replace(/</g, '\\u003c');
    const upiIdHtml = session.upiId
      ? `<div class="upi-box">UPI ID: <strong>${escapeHtml(session.upiId)}</strong></div>`
      : '';

    const headScript = `<style>#upi-card{display:none;}</style>
      <script>
        (function () {
          var upiUrl = ${safeUpiJson};
          try { window.location.replace(upiUrl); } catch (e) {
            try { window.location.href = upiUrl; } catch (e2) {}
          }
        })();
      </script>`;

    const html = renderHtml(
      `Pay ₹${amount} via UPI`,
      `<div class="badge">Secure UPI Payment</div>
       <h1>Pay ₹${escapeHtml(amount)}</h1>
       <p class="sub">${escapeHtml(productLabel || 'Digital Order')}</p>
       <a id="open-upi" class="btn" href="${safeUpiAttr}">Open UPI App (GPay / PhonePe / Paytm)</a>
       ${upiIdHtml}
       <p class="hint">After completing payment, return to Telegram — your key will be delivered automatically.</p>
       <script>
         setTimeout(function () {
           if (!document.hidden) {
             var card = document.getElementById('upi-card');
             if (card) card.style.display = 'block';
           }
         }, 1200);
       </script>`,
      headScript
    );
    return response.status(200).send(html);
  } catch (error) {
    console.error('Open UPI launcher failed:', error?.message);
    return response.status(500).send(renderHtml('Error', '<h1>Unable to Open UPI</h1><p class="sub">Please return to Telegram and scan the QR code instead.</p>'));
  }
}
