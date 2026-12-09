import { Capacitor, registerPlugin } from '@capacitor/core';
import { readerCloud } from './cloud';

interface NativePushPlugin {
  requestPermission(): Promise<{ granted: boolean }>;
  getToken(): Promise<{ token: string }>;
}
const NativePush = registerPlugin<NativePushPlugin>('NativePush');

export async function registerPushToken() {
  if (Capacitor.getPlatform() !== 'android') return;
  const permission = await NativePush.requestPermission();
  if (!permission.granted) return;
  const { token } = await NativePush.getToken();
  const { data } = await readerCloud().auth.getUser();
  if (!data.user || !token) return;
  const result = await (readerCloud() as any).from('device_push_tokens').upsert(
    { user_id: data.user.id, token, platform: 'android', updated_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
  if (result.error) throw result.error;
}

export async function unregisterPushToken() {
  if (Capacitor.getPlatform() !== 'android') return;
  const { data } = await readerCloud().auth.getUser();
  if (!data.user) return;
  try {
    const { token } = await NativePush.getToken();
    if (token) await (readerCloud() as any).from('device_push_tokens').delete().eq('user_id', data.user.id).eq('token', token);
  } catch {
    // Logout must remain available even when Firebase is temporarily offline.
  }
}
