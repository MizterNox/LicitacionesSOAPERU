export const LIMITS = Object.freeze({ records:20, bytes:2*1024*1024, timeout:12000, cooldown:60000 });
export class ImportError extends Error {
  constructor(message,status=502){super(message);this.status=status;}
}
