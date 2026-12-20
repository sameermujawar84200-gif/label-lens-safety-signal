// Hands label photos picked on another screen (the home scanner card) to the scan page.
export interface PendingScanFile {
  dataUrl: string;
  fileName: string;
}

let pending: PendingScanFile[] = [];

export function setPendingScanUpload(files: PendingScanFile[]): void {
  pending = files;
}

export function takePendingScanUpload(): PendingScanFile[] {
  const files = pending;
  pending = [];
  return files;
}

export function readImageFiles(fileList: FileList | File[]): Promise<PendingScanFile[]> {
  const images = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
  const readOne = (file: File) =>
    new Promise<PendingScanFile | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(
          typeof reader.result === 'string' ? { dataUrl: reader.result, fileName: file.name } : null
        );
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  return Promise.all(images.map(readOne)).then((items) =>
    items.filter((item): item is PendingScanFile => Boolean(item))
  );
}
