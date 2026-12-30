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
