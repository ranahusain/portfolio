import { createHmac } from 'node:crypto';
import type { Request } from 'express';

/** The same home or phone, without keeping its address. An IPv6 home has many addresses. */
export function placeOf(req: Request, secret: string) {
  const ip = req.get('cf-connecting-ip') ?? req.ip ?? '';
  const home = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip;
  return createHmac('sha256', secret).update(home).digest('hex');
}
