function createRateLimiter({ windowMs = 10 * 60 * 1000, max = 30, message = 'Too many requests. Please wait and try again.' } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const key = `${ip}:${req.baseUrl || ''}:${req.path || ''}`;

    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: message });
    }

    // Periodic cleanup to avoid unbounded memory growth
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }
    return next();
  };
}

module.exports = { createRateLimiter };
