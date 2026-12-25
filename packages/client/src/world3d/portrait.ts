/** Where the front view of each pal is in its picture (assets/pals, made by `npm run sprite`), until its model is photographed (D5). */
interface Sheet { file: string; views: string[] }

const SIZE = 96;
const pictures = new Map<string, string>();

/** Cuts the front views out of the pictures; one that cannot be loaded leaves an empty portrait. Never rejects. */
export async function loadPortraits(base = `${import.meta.env.BASE_URL}assets/pals/`): Promise<void> {
  try {
    const sheets = (await (await fetch(`${base}index.json`)).json()) as Record<string, Sheet>;
    await Promise.all(Object.entries(sheets).map(async ([id, sheet]) => {
      const image = new Image();
      image.src = base + sheet.file;
      await image.decode();
      pictures.set(id, front(image, sheet.views));
    }));
  } catch (err) {
    console.warn("Some pal portraits are missing", err);
  }
}

export const portrait = (speciesId: string): string => pictures.get(speciesId) ?? "";

function front(image: HTMLImageElement, views: string[]): string {
  const width = Math.floor(image.width / views.length), height = image.height;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d")!, k = (SIZE * 0.92) / Math.max(width, height);
  c.imageSmoothingQuality = "high";
  c.drawImage(image, Math.max(0, views.indexOf("front")) * width, 0, width, height, (SIZE - width * k) / 2, SIZE - height * k - SIZE * 0.04, width * k, height * k);
  return canvas.toDataURL("image/png");
}
