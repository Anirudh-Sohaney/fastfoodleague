import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';

export type PhotoSource = 'library' | 'camera';
export type Picked = { uri: string; width: number; height: number };
type Result = { ok: true } | { ok: false; message: string };

const SIZE = 512;
const NETWORK = 'Couldn’t upload your photo. Check your connection and try again.';

/** Let the user pick or take a square photo. null when they cancel; 'denied' without camera access. */
export async function pickPhoto(source: PhotoSource): Promise<Picked | 'denied' | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 1 };
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'denied';
  }
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}

/** Center square, 512 px JPEG. Re-encoding drops EXIF, including location. */
async function prepare(photo: Picked) {
  const side = Math.min(photo.width, photo.height);
  const context = ImageManipulator.manipulate(photo.uri);
  if (photo.width !== photo.height) {
    context.crop({ originX: (photo.width - side) / 2, originY: (photo.height - side) / 2, width: side, height: side });
  }
  context.resize({ width: SIZE, height: SIZE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  return Uint8Array.from(atob(saved.base64!), (c) => c.charCodeAt(0));
}

// Hermes has no crypto.randomUUID; the name only has to be unique within the user's folder.
const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

async function messageFor(error: unknown): Promise<string> {
  if (!(error instanceof FunctionsHttpError)) return NETWORK;
  const body = await error.context.json().catch(() => ({}));
  switch (body.error) {
    case 'too_many':
      return 'Too many photo tries today. Try again tomorrow.';
    case 'not_configured':
      return 'Profile photos aren’t available yet.';
    default:
      return NETWORK;
  }
}

/**
 * Upload to the private drop folder, then ask set-avatar to check it. The photo only becomes
 * visible (to you and your friends) if the server's content check passes.
 */
export async function uploadPhoto(userId: string, photo: Picked): Promise<Result> {
  let bytes: Uint8Array;
  try {
    bytes = await prepare(photo);
  } catch {
    return { ok: false, message: 'Couldn’t read that photo. Try another one.' };
  }
  const path = `${userId}/${uuid()}.jpg`;
  const upload = await supabase.storage.from('avatar-uploads').upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) return { ok: false, message: NETWORK };
  const { data, error } = await supabase.functions.invoke('set-avatar', { body: { path } });
  if (error) return { ok: false, message: await messageFor(error) };
  if (!data?.ok) return { ok: false, message: 'That photo can’t be used. Pick a different one.' };
  return { ok: true };
}

export async function removePhoto(): Promise<Result> {
  const { error } = await supabase.functions.invoke('set-avatar', { body: { remove: true } });
  return error ? { ok: false, message: await messageFor(error) } : { ok: true };
}
