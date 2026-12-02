export const MYUMI_QR_SCHEME = 'myumi';
export const MYUMI_QR_HOST = 'login';
export const MYUMI_QR_VERSION = '1';

export function buildQrPayload(token: string): string {
  const encoded = encodeURIComponent(token);
  return `${MYUMI_QR_SCHEME}://${MYUMI_QR_HOST}?v=${MYUMI_QR_VERSION}&token=${encoded}`;
}

export function parseQrPayload(payload: unknown): string | null {
  if (typeof payload !== 'string') return null;
  try {
    const url = new URL(payload);
    if (url.protocol !== `${MYUMI_QR_SCHEME}:`) return null;
    if (url.hostname !== MYUMI_QR_HOST) return null;
    if (url.searchParams.get('v') !== MYUMI_QR_VERSION) return null;
    const token = url.searchParams.get('token');
    return token && token.length >= 16 ? token : null;
  } catch {
    return null;
  }
}
