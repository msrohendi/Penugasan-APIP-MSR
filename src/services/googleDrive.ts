export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

function authHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
  };
}

async function handleDriveResponse(res: Response) {
  if (res.status === 401) {
    const err = new Error('Sesi Google Drive telah berakhir. Silakan hubungkan kembali.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  if (!res.ok) {
    let message = `Gagal mengakses Google Drive (${res.status})`;
    try {
      const json = await res.json();
      if (json?.error?.message) {
        message = json.error.message;
      }
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res;
}

export async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<DriveFileItem> {
  const escapedName = folderName.replace(/'/g, "\\'");
  const queryParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${escapedName}'`,
    `trashed = false`,
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  }
  const q = encodeURIComponent(queryParts.join(' and '));
  const searchRes = await handleDriveResponse(
    await fetch(
      `${DRIVE_FILES_ENDPOINT}?q=${q}&fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=10`,
      { headers: authHeaders(accessToken) }
    )
  );
  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0) {
    return searchData.files[0] as DriveFileItem;
  }

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await handleDriveResponse(
    await fetch(
      `${DRIVE_FILES_ENDPOINT}?fields=id,name,mimeType,modifiedTime,webViewLink`,
      {
        method: 'POST',
        headers: {
          ...authHeaders(accessToken),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(metadata),
      }
    )
  );
  return (await createRes.json()) as DriveFileItem;
}

export async function listFolderFiles(
  accessToken: string,
  folderId?: string
): Promise<DriveFileItem[]> {
  const queryParts = ['trashed = false'];
  if (folderId) {
    queryParts.push(`'${folderId}' in parents`);
  }
  const q = encodeURIComponent(queryParts.join(' and '));
  const res = await handleDriveResponse(
    await fetch(
      `${DRIVE_FILES_ENDPOINT}?q=${q}&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&orderBy=modifiedTime desc&pageSize=25`,
      { headers: authHeaders(accessToken) }
    )
  );
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileItem[]) : [];
}

export async function uploadBlobToDrive(
  accessToken: string,
  blob: Blob,
  fileName: string,
  mimeType: string,
  folderId?: string
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType,
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob, fileName);

  const res = await handleDriveResponse(
    await fetch(`${DRIVE_UPLOAD_ENDPOINT}&fields=id,name,mimeType,modifiedTime,size,webViewLink`, {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: form,
    })
  );
  return (await res.json()) as DriveFileItem;
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await handleDriveResponse(
    await fetch(`${DRIVE_FILES_ENDPOINT}/${fileId}`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    })
  );
}

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:(.*?);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([array], { type: mimeType }), mimeType };
}
