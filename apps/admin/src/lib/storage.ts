import crypto from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Adaptador unificado de almacenamiento privado para datos sanitarios ISP:
 * - Usa Cloudflare R2 (S3 compatible, AWS SigV4 nativo con node:crypto, $0 egress)
 *   cuando están definidas R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y R2_BUCKET_NAME.
 * - Mantiene retrocompatibilidad automática con Supabase Storage para archivos
 *   previos (sin prefijo `r2://`) o mientras R2 no esté configurado.
 */

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  host: string;
}

function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    host: `${accountId}.r2.cloudflarestorage.com`,
  };
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  );
}

function encodePath(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeRfc3986(seg))
    .join('/');
}

function getAmzDates(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

function getSigningKey(secretAccessKey: string, dateStamp: string): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

async function r2PutObject(
  cfg: R2Config,
  objectKey: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  const { amzDate, dateStamp } = getAmzDates();
  const payloadHash = sha256Hex(body);
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodePath(objectKey)}`;
  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${cfg.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${cfg.host}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Cloudflare R2 PUT error (${res.status}): ${text}`);
  }
}

async function r2DeleteObject(cfg: R2Config, objectKey: string): Promise<void> {
  const { amzDate, dateStamp } = getAmzDates();
  const payloadHash = sha256Hex('');
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodePath(objectKey)}`;
  const canonicalHeaders =
    `host:${cfg.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'DELETE',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${cfg.host}${canonicalUri}`, {
    method: 'DELETE',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });

  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`Cloudflare R2 DELETE error (${res.status}): ${text}`);
  }
}

function r2PresignGetUrl(
  cfg: R2Config,
  objectKey: string,
  expiresInSeconds = 300
): string {
  const { amzDate, dateStamp } = getAmzDates();
  const canonicalUri = `/${encodeRfc3986(cfg.bucket)}/${encodePath(objectKey)}`;
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const credential = `${cfg.accessKeyId}/${credentialScope}`;

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', credential],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresInSeconds)],
    ['X-Amz-SignedHeaders', 'host'],
  ];

  const canonicalQueryString = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .sort()
    .join('&');

  const canonicalHeaders = `host:${cfg.host}\n`;
  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(cfg.secretAccessKey, dateStamp);
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');

  return `https://${cfg.host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

/**
 * Sube un archivo privado a Cloudflare R2 (si está configurado) o a Supabase Storage.
 * Devuelve el `storedPath` para persistir en PostgreSQL (`r2://...` o ruta Supabase).
 */
export async function uploadPrivateFile(params: {
  folder: 'prescriptions' | 'isp-documents';
  relativePath: string;
  data: ArrayBuffer;
  contentType: string;
}): Promise<{ storedPath: string; provider: 'cloudflare_r2' | 'supabase_storage' }> {
  const r2 = getR2Config();
  if (r2) {
    const objectKey = `${params.folder}/${params.relativePath}`;
    await r2PutObject(r2, objectKey, Buffer.from(params.data), params.contentType);
    return {
      storedPath: `r2://${objectKey}`,
      provider: 'cloudflare_r2',
    };
  }

  const supabase = createAdminClient();
  const { error } = await supabase.storage
    .from(params.folder)
    .upload(params.relativePath, params.data, {
      contentType: params.contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Supabase Storage error: ${error.message}`);
  }

  return {
    storedPath: params.relativePath,
    provider: 'supabase_storage',
  };
}

/**
 * Genera una URL firmada temporal (por defecto 5 min) para abrir un archivo privado.
 */
export async function getSignedPrivateUrl(
  folder: 'prescriptions' | 'isp-documents',
  storedPath: string,
  expiresInSeconds = 300
): Promise<string> {
  if (storedPath.startsWith('http://') || storedPath.startsWith('https://')) {
    return storedPath;
  }

  if (storedPath.startsWith('r2://')) {
    const r2 = getR2Config();
    if (!r2) {
      throw new Error('Faltan variables de Cloudflare R2 para firmar el enlace del archivo.');
    }
    const objectKey = storedPath.slice('r2://'.length);
    return r2PresignGetUrl(r2, objectKey, expiresInSeconds);
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase.storage
    .from(folder)
    .createSignedUrl(storedPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'No fue posible generar URL segura en Supabase Storage.');
  }

  return data.signedUrl;
}

/**
 * Interpreta `encrypted_file_path` soportando tanto una ruta única (string)
 * como múltiples rutas serializadas en JSON array (ej. 2 recetas adjuntas).
 */
export function parseStoredPaths(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((p): p is string => typeof p === 'string' && p.length > 0);
      }
    } catch {
      // Fallback a ruta única si no es JSON válido
    }
  }
  return [trimmed];
}

/**
 * Elimina un archivo privado de Cloudflare R2 o de Supabase Storage según su prefijo.
 */
export async function deletePrivateFile(
  folder: 'prescriptions' | 'isp-documents',
  storedPath: string
): Promise<void> {
  if (!storedPath || storedPath.startsWith('http://') || storedPath.startsWith('https://')) {
    return;
  }

  if (storedPath.startsWith('r2://')) {
    const r2 = getR2Config();
    if (!r2) return;
    await r2DeleteObject(r2, storedPath.slice('r2://'.length));
    return;
  }

  const supabase = createAdminClient();
  await supabase.storage.from(folder).remove([storedPath]);
}
