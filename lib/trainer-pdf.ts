import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

type TrainerCertificateData = { firstName: string; lastName: string; email: string; phone: string | null; country: string | null; specialties: string[]; createdAt: Date; active: boolean };

export async function buildTrainerWorkCertificate(trainer: TrainerCertificateData) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.19, .18, .16);
  const muted = rgb(.48, .46, .42);
  const gold = rgb(.61, .48, .28);
  const line = rgb(.88, .85, .79);
  const paper = rgb(.98, .97, .95);
  const logo = await pdf.embedPng(await readFile(join(process.cwd(), 'app', 'logo.png')));
  page.drawRectangle({ x: 0, y: 750, width: 595.28, height: 91.89, color: paper });
  page.drawImage(logo, { x: 43, y: 760, width: 71, height: 71 });
  page.drawText('L\u0027ACADÉMIE INTERNATIONALE DE BEAUTÉ', { x: 130, y: 808, size: 13, font: bold, color: ink });
  page.drawText('FORMATION PROFESSIONNELLE · TUNISIE', { x: 130, y: 789, size: 8.5, font: regular, color: gold });
  page.drawText('+216 95 466 836   ·   contact@lacademie-internationale.com', { x: 130, y: 772, size: 8, font: regular, color: muted });
  page.drawLine({ start: { x: 43, y: 750 }, end: { x: 552, y: 750 }, thickness: 1.2, color: gold });
  page.drawText('ATTESTATION DE TRAVAIL', { x: 43, y: 688, size: 21, font: bold, color: ink });
  page.drawText('Document officiel · AIB', { x: 43, y: 663, size: 10, font: regular, color: gold });

  page.drawRectangle({ x: 43, y: 530, width: 509, height: 94, color: paper, borderColor: line, borderWidth: .7 });
  page.drawText('FORMATRICE', { x: 59, y: 597, size: 8, font: bold, color: gold });
  page.drawText(`${trainer.firstName} ${trainer.lastName}`, { x: 59, y: 568, size: 18, font: bold, color: ink });
  page.drawText(trainer.email, { x: 59, y: 545, size: 10, font: regular, color: muted });

  const started = new Intl.DateTimeFormat('fr-TN', { dateStyle: 'long', timeZone: 'Africa/Tunis' }).format(trainer.createdAt);
  const specialties = trainer.specialties.length ? trainer.specialties.join(', ') : 'formation en esthétique et beauté';
  const paragraphs = [
    `Nous, soussignés, représentants de l\u0027Académie Internationale de Beauté, attestons que Madame/Monsieur ${trainer.firstName} ${trainer.lastName} exerce au sein de notre académie en qualité de formatrice depuis le ${started}.`,
    `Son domaine d\u0027intervention porte notamment sur : ${specialties}.`,
    trainer.active ? 'La présente attestation est délivrée à sa demande pour servir et valoir ce que de droit.' : 'La collaboration avec l\u0027académie est terminée à la date de délivrance de la présente attestation.',
  ];
  let y = 475;
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (regular.widthOfTextAtSize(candidate, 11) > 490 && current) { lines.push(current); current = word; }
      else current = candidate;
    }
    if (current) lines.push(current);
    for (const text of lines) { page.drawText(text, { x: 52, y, size: 11, font: regular, color: ink }); y -= 19; }
    y -= 18;
  }
  page.drawText(`Fait à Tunis, le ${new Intl.DateTimeFormat('fr-TN', { dateStyle: 'long', timeZone: 'Africa/Tunis' }).format(new Date())}.`, { x: 43, y: 194, size: 10, font: regular, color: muted });
  page.drawText('La Direction', { x: 410, y: 140, size: 10, font: bold, color: gold });
  page.drawLine({ start: { x: 405, y: 117 }, end: { x: 552, y: 117 }, thickness: .8, color: line });
  page.drawText('Signature et cachet de l\u0027académie', { x: 362, y: 99, size: 8, font: regular, color: muted });
  page.drawLine({ start: { x: 43, y: 76 }, end: { x: 552, y: 76 }, thickness: .8, color: line });
  page.drawText('Tunis Belvédère, Tunisie · +216 95 466 836 · contact@lacademie-internationale.com', { x: 43, y: 57, size: 8, font: regular, color: muted });
  return pdf.save();
}
