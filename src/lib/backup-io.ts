import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type ExportResult = 'shared' | 'downloaded' | 'unavailable';

/** Saves the backup: a download on web, the share sheet (Save to Files, Drive, email…) on phones. */
export async function exportBackupFile(json: string, fileName: string): Promise<ExportResult> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return 'downloaded';
  }

  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);

  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save Repwise backup',
  });
  return 'shared';
}

/** Lets the user pick a backup file and returns its text, or null if they cancelled. */
export async function pickBackupText(): Promise<string | null> {
  // Some file providers label .json files with a generic type, so accept any file and validate the contents.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];

  if (Platform.OS === 'web') {
    if (!asset.file) throw new Error("Couldn't read that file.");
    return asset.file.text();
  }
  return new File(asset.uri).text();
}
