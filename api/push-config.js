export default function handler(_req, res) {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const hasPrivate = Boolean((process.env.VAPID_PRIVATE_KEY || '').trim());
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    configured: Boolean(publicKey && hasPrivate),
    publicKey: publicKey || null
  });
}
