export interface VerifiedReaderAccess {
  userId: string;
  name: string | null;
  ownerId: string | null;
  allowed: boolean;
}

export function allowReaderOperation(access: VerifiedReaderAccess | null, userId: string): boolean {
  return access !== null && access.allowed === true && access.userId === userId;
}

export function readerPathAllowed(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\%?#]/.test(path)) return false;
  return path === '/' || path === '/biblioteca' || /^\/livro\/[a-f0-9-]{36}$/.test(path);
}