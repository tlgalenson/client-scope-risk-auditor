import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

// Dynamically load firebase-applet-config.json if present (gitignored in public clones)
const configModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: FirebaseOptions } | FirebaseOptions>;

const rawConfigEntry = Object.values(configModules)[0];
const resolvedConfig: FirebaseOptions | null = (() => {
  if (!rawConfigEntry) return null;
  const candidate =
    'default' in rawConfigEntry && rawConfigEntry.default
      ? rawConfigEntry.default
      : (rawConfigEntry as FirebaseOptions);
  if (
    !candidate ||
    !candidate.apiKey ||
    !candidate.projectId ||
    candidate.apiKey.startsWith('YOUR_') ||
    candidate.projectId.startsWith('YOUR_')
  ) {
    return null;
  }
  return candidate;
})();

let authInstance: Auth | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (resolvedConfig) {
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedConfig);
  authInstance = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    googleProvider.addScope(scope);
  }
}

let isSigningIn = false;
// Strictly in-memory token cache (never written to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export function isGoogleDriveConfigured(): boolean {
  return authInstance !== null && googleProvider !== null;
}

export function initGoogleDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthSignedOut?: () => void,
) {
  if (!authInstance) {
    onAuthSignedOut?.();
    return () => {};
  }
  return onAuthStateChanged(authInstance, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthSignedOut?.();
    }
  });
}

export async function signInWithGoogleForDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  if (!authInstance || !googleProvider) {
    throw new Error(
      'Google Drive export is not configured in this copy. Copy firebase-applet-config.example.json to firebase-applet-config.json to enable it.',
    );
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(authInstance, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but no Drive access token was returned.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutFromGoogle(): Promise<void> {
  if (authInstance) {
    await authInstance.signOut();
  }
  cachedAccessToken = null;
}

export type DriveSaveFormat = 'google-doc' | 'markdown';

export interface SavedDriveFile {
  id: string;
  name: string;
  webViewLink: string | null;
}

export async function saveRulesToGoogleDrive(params: {
  title: string;
  format: DriveSaveFormat;
  markdownContent: string;
  htmlContent: string;
}): Promise<SavedDriveFile> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('Please sign in with Google before saving to Google Drive.');
  }

  const trimmedTitle = params.title.trim() || 'Galenson Consulting — CSV Analysis & Cleaning Rules';
  const isGoogleDoc = params.format === 'google-doc';
  const finalName = isGoogleDoc
    ? trimmedTitle.replace(/\.md$/i, '')
    : trimmedTitle.endsWith('.md')
      ? trimmedTitle
      : `${trimmedTitle}.md`;

  const metadata = isGoogleDoc
    ? {
        name: finalName,
        mimeType: 'application/vnd.google-apps.document',
      }
    : {
        name: finalName,
        mimeType: 'text/markdown',
      };

  const uploadContentType = isGoogleDoc ? 'text/html; charset=UTF-8' : 'text/markdown; charset=UTF-8';
  const uploadBody = isGoogleDoc ? params.htmlContent : params.markdownContent;

  const boundary = `galenson_rules_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${uploadContentType}`,
    '',
    uploadBody,
    `--${boundary}--`,
  ].join('\r\n');

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new Error('Your Google Drive session expired. Please sign in again and retry.');
  }

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      errPayload?.error?.message ?? `Google Drive upload failed (HTTP ${response.status}).`,
    );
  }

  const created = (await response.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  const safeLink =
    typeof created.webViewLink === 'string' && created.webViewLink.startsWith('https://')
      ? created.webViewLink
      : null;

  return {
    id: created.id,
    name: created.name,
    webViewLink: safeLink,
  };
}
