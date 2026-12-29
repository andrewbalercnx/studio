import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

// Re-encode just the selected picture, without its URL or image metadata.
async function coverImage(url: string) {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Cover unavailable');
  const image = new Image();
  image.src = URL.createObjectURL(await response.blob());
  try {
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = 512 / Math.max(image.naturalWidth, image.naturalHeight);
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

export async function reviewPdf(name: string, reading: string, checkout: string, cover?: string | null) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const response = await fetch('/fonts/Nunito-Regular.ttf', {signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error('Font unavailable');
  const font = await doc.embedFont(await response.arrayBuffer(), { subset: true });
  const ink = rgb(.07, .14, .24);
  const teal = rgb(.04, .34, .31);
  let page = doc.addPage([595, 842]);
  let y = 790;
  const reserve = (height: number) => {
    if (y - height < 40) {
      page = doc.addPage([595, 842]);
      y = 790;
    }
  };
  function write(text: string, size: number, accent = false) {
    for (const paragraph of text.split(/\n+/)) {
      let line = '';
      const flush = () => {
        reserve(size + 6);
        page.drawText(line, { x: 46, y, font, size, color: accent ? teal : ink });
        y -= size + 6;
        line = '';
      };
      for (const word of paragraph.trim().split(/\s+/)) {
        if (line && font.widthOfTextAtSize(line + ' ' + word, size) > 503) flush();
        if (line) line += ' ';
        for (const char of word) {
          if (font.widthOfTextAtSize(line + char, size) > 503) flush();
          line += char;
        }
      }
      if (line) flush();
    }
  }
  write('StoryPic   /   Family review', 14, true);
  write(name, 24);
  y -= 14;
  write('Reading level & voice', 17, true);
  write(reading, 12);
  let missing = false;
  if (checkout) {
    y -= 14;
    reserve(260);
    write('Checkout preview · one copy', 17, true);
    if (cover) {
      try {
        const image = await doc.embedPng(await coverImage(cover));
        const {width, height} = image.scaleToFit(135, 135);
        page.drawImage(image, {x: 46, y: y - height + 6, width, height});
        y -= height + 10;
      } catch {
        missing = true;
        write('Cover image unavailable', 12);
      }
    }
    write(checkout, 12);
  }
  const bytes = await doc.save();
  return { blob: new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), missing };
}
