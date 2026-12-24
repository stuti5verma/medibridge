import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdmin: SupabaseClient | null = null;
let cachedKeySignature = '';

function getEnvConfig() {
  const url =
    process.env['SUPABASE_URL']?.trim() ||
    process.env['VITE_SUPABASE_URL']?.trim() ||
    '';
  const serviceRoleKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim() || '';
  const anonKey =
    process.env['SUPABASE_ANON_KEY']?.trim() ||
    process.env['VITE_SUPABASE_ANON_KEY']?.trim() ||
    '';
  const bucket = process.env['SUPABASE_STORAGE_BUCKET']?.trim() || 'prescriptions';
  return { url, serviceRoleKey, anonKey, bucket };
}

export function getPrescriptionBucket(): string {
  return getEnvConfig().bucket;
}

export function isSupabaseAuthServerConfigured(): boolean {
  const { url, serviceRoleKey, anonKey } = getEnvConfig();
  return Boolean(url && (serviceRoleKey || anonKey));
}

export function isSupabaseStorageConfigured(): boolean {
  const { url, serviceRoleKey } = getEnvConfig();
  return Boolean(url && serviceRoleKey);
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const { url, serviceRoleKey, anonKey } = getEnvConfig();
  const key = serviceRoleKey || anonKey;
  if (!url || !key) return null;
  const sig = `${url}|${key.slice(0, 8)}`;
  if (!cachedAdmin || cachedKeySignature !== sig) {
    cachedAdmin = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedKeySignature = sig;
  }
  return cachedAdmin;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const STORAGE_URI_PREFIX = 'supabase://';

export function isSupabaseStorageUri(fileUrl: string | null | undefined): boolean {
  return Boolean(fileUrl && fileUrl.startsWith(STORAGE_URI_PREFIX));
}

function parseStorageUri(uri: string): { bucket: string; objectPath: string } | null {
  if (!uri.startsWith(STORAGE_URI_PREFIX)) return null;
  const remainder = uri.slice(STORAGE_URI_PREFIX.length);
  const slashIdx = remainder.indexOf('/');
  if (slashIdx <= 0 || slashIdx === remainder.length - 1) return null;
  const bucket = remainder.slice(0, slashIdx);
  const objectPath = remainder.slice(slashIdx + 1);
  if (objectPath.includes('..') || objectPath.startsWith('/')) return null;
  return { bucket, objectPath };
}

export async function uploadPrescriptionToStorage(params: {
  patientId: number;
  buffer: Buffer;
  mimeType: string;
}): Promise<string> {
  const client = getSupabaseAdmin();
  if (!client || !isSupabaseStorageConfigured()) {
    throw new Error('Supabase Storage is not configured.');
  }
  const bucket = getPrescriptionBucket();
  const safeExt = MIME_TO_EXT[params.mimeType] || 'bin';
  const objectPath = `patient-${params.patientId}/${crypto.randomUUID()}.${safeExt}`;

  const { error } = await client.storage
    .from(bucket)
    .upload(objectPath, params.buffer, {
      contentType: params.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }
  return `${STORAGE_URI_PREFIX}${bucket}/${objectPath}`;
}

export async function createSignedPrescriptionUrl(
  storageUri: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const client = getSupabaseAdmin();
  if (!client || !isSupabaseStorageConfigured()) return '';
  const parsed = parseStorageUri(storageUri);
  if (!parsed) return '';
  const { data, error } = await client.storage
    .from(parsed.bucket)
    .createSignedUrl(parsed.objectPath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    console.error('Supabase signed URL error:', error?.message);
    return '';
  }
  return data.signedUrl;
}

export async function downloadPrescriptionFromStorage(
  storageUri: string,
): Promise<Buffer> {
  const client = getSupabaseAdmin();
  if (!client || !isSupabaseStorageConfigured()) {
    throw new Error('Supabase Storage is not configured.');
  }
  const parsed = parseStorageUri(storageUri);
  if (!parsed) {
    throw new Error('Invalid prescription storage path.');
  }
  const { data, error } = await client.storage
    .from(parsed.bucket)
    .download(parsed.objectPath);
  if (error || !data) {
    throw new Error(`Failed to download prescription from storage: ${error?.message || 'empty response'}`);
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
