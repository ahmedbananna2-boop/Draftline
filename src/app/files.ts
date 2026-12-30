import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { serializeProjectBackup } from '../core/backup.ts';
import { exportFileName } from '../core/export.ts';
import type { Project } from '../core/types.ts';
import { appStore } from './appStore.ts';

declare global {
  interface Window {
    draftlineDesktop?: {
      platform: string;
      saveFile: (
        filename: string,
        data: Uint8Array,
        mime: string,
      ) => Promise<{ saved: boolean; canceled?: boolean; path?: string }>;
    };
  }
}

export type DeliveryResult = 'saved' | 'downloaded' | 'canceled';

function bytesToBase64(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let binary = '';
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function isCancel(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel|dismiss|abort/i.test(message);
}

/** Hand a generated file to the platform's own save/share surface. */
export async function deliverFile(
  blob: Blob,
  filename: string,
  mime: string,
): Promise<DeliveryResult> {
  const desktop = window.draftlineDesktop;
  if (desktop) {
    const data = new Uint8Array(await blob.arrayBuffer());
    const result = await desktop.saveFile(filename, data, mime);
    return result.canceled ? 'canceled' : result.saved ? 'saved' : 'canceled';
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const data = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      const saved = await Filesystem.writeFile({
        path: filename,
        data,
        directory: Directory.Cache,
      });
      await Share.share({
        title: filename,
        dialogTitle: 'Save or share your file',
        files: [saved.uri],
      });
      return 'saved';
    } catch (error) {
      if (isCancel(error)) return 'canceled';
      throw error;
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3_000);
  return 'downloaded';
}

export async function deliverProjectBackup(project: Project): Promise<DeliveryResult> {
  const blob = new Blob([serializeProjectBackup(project)], { type: 'application/json' });
  return deliverFile(blob, exportFileName(project, 'draftline'), 'application/json');
}

export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    let settled = false;
    const finish = (value: { name: string; text: string } | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish(null);
        return;
      }
      file
        .text()
        .then((text) => finish({ name: file.name, text }))
        .catch(() => finish(null));
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

export async function importBackupWithPicker(): Promise<void> {
  const file = await pickTextFile('.draftline,.json,application/json');
  if (!file) return;
  try {
    const project = await appStore.getState().importProjectFromText(file.text);
    appStore.getState().pushToast(`Imported “${project.title}”.`, 'success');
  } catch (error) {
    appStore
      .getState()
      .pushToast(error instanceof Error ? error.message : 'That backup could not be imported.', 'error');
  }
}
