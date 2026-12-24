import { Router } from 'express';

export function adminEmailsRouter({ notifier, log }) {
  const router = Router();

  // Sends the owner a test email and says plainly why if it can't.
  router.post('/test', async (req, res) => {
    try {
      const { to } = await notifier.sendTest();
      log.info(`[${req.id}] Sent a test email`);
      res.json({ to });
    } catch (err) {
      log.error(`[${req.id}] Test email failed:`, err.message);
      res.status(502).json({
        error: err.help ?? 'The email could not be sent. Try again in a minute.',
        requestId: req.id,
      });
    }
  });

  return router;
}
