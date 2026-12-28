import * as webpushModule from 'web-push';

const webpush = webpushModule.default || webpushModule;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:civilpass@example.com').trim();

  if (!publicKey || !privateKey) {
    return res.status(503).json({
      error: '尚未在 Vercel 設定 VAPID_PUBLIC_KEY 與 VAPID_PRIVATE_KEY 環境變數'
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const subscription = body.subscription;
  if (!subscription || !subscription.endpoint || !subscription.keys) {
    return res.status(400).json({ error: '無效的推播訂閱資料' });
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify({
        title: body.title || '🎉 技師破關・手機推播啟用成功！',
        body:
          body.message ||
          '之後不用塞爆行事曆囉！每天到點若你還沒打卡，小夥伴才會輕輕提醒你刷 1 題！',
        url: '/',
        tag: 'civilpass-test-push'
      })
    );
    return res.status(200).json({ ok: true });
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    return res.status(statusCode).json({
      error: err?.body || err?.message || '推播發送失敗'
    });
  }
}
