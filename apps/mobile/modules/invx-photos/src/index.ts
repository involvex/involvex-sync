import { PermissionsAndroid, Platform, type Permission } from "react-native";
import { requireNativeModule } from "expo";

export type PhotoPermissionState = {
  granted: boolean;
  partial: boolean;
  denied: boolean;
};

export type PhotoAlbum = {
  id: string;
  name: string;
  count: number;
};

export type PhotoItem = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  takenAt: number;
  albumId: string;
  width?: number;
  height?: number;
};

export type PhotoListResult = {
  albums: PhotoAlbum[];
  photos: PhotoItem[];
  total: number;
  denied: boolean;
  partial: boolean;
};

export type PhotoExportResult = {
  ok: boolean;
  error?: string;
  path?: string;
  name?: string;
  mimeType?: string;
  size?: number;
  takenAt?: number;
};

type InvxPhotosNative = {
  permissionState(): Promise<PhotoPermissionState>;
  listPhotos(
    albumId: string | null,
    offset: number,
    limit: number,
    sinceMs: number,
  ): Promise<PhotoListResult>;
  exportPhoto(photoId: string, thumb: boolean): Promise<PhotoExportResult>;
};

let native: InvxPhotosNative | null = null;

try {
  native = requireNativeModule<InvxPhotosNative>("InvxPhotos");
} catch {
  native = null;
}

export async function getPhotoPermissionState(): Promise<PhotoPermissionState> {
  if (Platform.OS !== "android" || !native) {
    return { granted: false, partial: false, denied: true };
  }
  return native.permissionState();
}

export async function requestPhotoPermission(): Promise<PhotoPermissionState> {
  if (Platform.OS !== "android") {
    return { granted: false, partial: false, denied: true };
  }
  const perms: Permission[] =
    Platform.Version >= 33
      ? [
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
          ...(Platform.Version >= 34
            ? ([
                "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
              ] as Permission[])
            : []),
        ]
      : [PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE];
  await PermissionsAndroid.requestMultiple(perms);
  return getPhotoPermissionState();
}

export async function listPhonePhotos(opts?: {
  albumId?: string;
  offset?: number;
  limit?: number;
  sinceMs?: number;
}): Promise<PhotoListResult> {
  if (Platform.OS !== "android" || !native) {
    return { albums: [], photos: [], total: 0, denied: true, partial: false };
  }
  return native.listPhotos(
    opts?.albumId?.trim() || null,
    opts?.offset ?? 0,
    opts?.limit ?? 20,
    opts?.sinceMs ?? 0,
  );
}

export async function exportPhonePhoto(
  photoId: string,
  thumb: boolean,
): Promise<PhotoExportResult> {
  if (Platform.OS !== "android" || !native?.exportPhoto) {
    return { ok: false, error: "photos module unavailable" };
  }
  return native.exportPhoto(photoId, thumb);
}
