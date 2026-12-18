type Zip = {
  file(path: string, content: string | Uint8Array): Zip;
  generateAsync(options: { type: 'blob'; mimeType: string }): Promise<Blob>;
};
type ZipConstructor = new () => Zip;

// Both exports use the copy bundled with the site, including when offline.
export async function loadZip(): Promise<ZipConstructor> {
  const win = window as Window & { JSZip?: ZipConstructor };
  if (!win.JSZip) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/jszip.min.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load the ZIP library.'));
      document.head.appendChild(script);
    });
  }
  if (!win.JSZip) throw new Error('Could not load the ZIP library.');
  return win.JSZip;
}
