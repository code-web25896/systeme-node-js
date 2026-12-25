import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type EnrollmentDocumentType = 'attestation' | 'receipt' | 'invoice';
type PaymentData = { id: string; amount: { toString(): string } | string | number; currency: string; method: string; reference: string | null; paidAt: Date | null };
type EnrollmentPdfData = { id: string; enrolledAt: Date; priceAtEnrollment: { toString(): string } | string | number; currency: string; candidate: { firstName: string; lastName: string; phone: string | null; address: string | null; email: string | null }; course: { title: string }; payments: PaymentData[]; invoices: { number: string; issuedAt: Date }[] };

const academyName = 'L\u0027ACADÉMIE INTERNATIONALE DE BEAUTÉ';
const academyEmail = 'contact@lacademie-internationale.com';
const academyPhone = '+216 95 466 836';

function formattedDate(value: Date) {
  return new Intl.DateTimeFormat('fr-TN', { dateStyle: 'long', timeZone: 'Africa/Tunis' }).format(value);
}

export async function buildEnrollmentPdf(enrollment: EnrollmentPdfData, type: EnrollmentDocumentType, requestedPaymentId?: string | null) {
  const payment = requestedPaymentId ? enrollment.payments.find(item => item.id === requestedPaymentId) : enrollment.payments[0];
  if (type === 'receipt' && !payment) throw new Error('Aucun paiement enregistré pour cette inscription.');
  const total = Number(enrollment.priceAtEnrollment.toString());
  const paid = enrollment.payments.reduce((sum, item) => sum + Number(item.amount.toString()), 0);
  const remaining = Math.max(total - paid, 0);
  const invoice = enrollment.invoices[0];
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const palette = { ink: rgb(.19, .18, .16), muted: rgb(.48, .46, .42), gold: rgb(.61, .48, .28), line: rgb(.88, .85, .79), paper: rgb(.98, .97, .95), green: rgb(.29, .42, .32) };
  const logoBytes = await readFile(join(process.cwd(), 'app', 'logo.png'));
  const logo = await pdf.embedPng(logoBytes);
  page.drawRectangle({ x: 0, y: 750, width: 595.28, height: 91.89, color: palette.paper });
  page.drawImage(logo, { x: 43, y: 760, width: 71, height: 71 });
  page.drawText(academyName, { x: 130, y: 808, size: 13, font: bold, color: palette.ink });
  page.drawText('FORMATION PROFESSIONNELLE · TUNISIE', { x: 130, y: 789, size: 8.5, font: regular, color: palette.gold });
  page.drawText(`${academyPhone}   ·   ${academyEmail}`, { x: 130, y: 772, size: 8, font: regular, color: palette.muted });
  page.drawLine({ start: { x: 43, y: 750 }, end: { x: 552, y: 750 }, thickness: 1.2, color: palette.gold });

  const draw = (text: string, x: number, y: number, size = 11, strong = false, color = palette.ink, maxWidth = 500) => page.drawText(text, { x, y, size, font: strong ? bold : regular, color, maxWidth });
  const drawParagraph = (text: string, x: number, y: number, width: number, size: number, leading: number) => {
    const lines: string[] = [];
    let current = '';
    for (const word of text.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (regular.widthOfTextAtSize(candidate, size) > width && current) { lines.push(current); current = word; }
      else current = candidate;
    }
    if (current) lines.push(current);
    lines.forEach((textLine, index) => draw(textLine, x, y - index * leading, size));
    return y - lines.length * leading;
  };
  const heading = type === 'invoice' ? 'FACTURE' : type === 'receipt' ? 'REÇU DE PAIEMENT' : 'ATTESTATION D\u0027INSCRIPTION';
  draw(heading, 43, 704, 20, true, palette.ink);
  const docNo = type === 'invoice' ? (invoice?.number || `AIB-${new Date().getFullYear()}-${enrollment.id.slice(-8).toUpperCase()}`) : type === 'receipt' ? (payment!.reference || `PAY-${payment!.id.slice(-8).toUpperCase()}`) : `INS-${enrollment.id.slice(-8).toUpperCase()}`;
  draw(`Référence  ${docNo}`, 43, 678, 10, true, palette.gold);
  const documentDate = type === 'receipt' && payment?.paidAt ? payment.paidAt : type === 'invoice' && invoice ? invoice.issuedAt : enrollment.enrolledAt;
  draw(`Émis le ${formattedDate(documentDate)}`, 43, 659, 10, false, palette.muted);

  page.drawRectangle({ x: 43, y: 525, width: 509, height: 106, color: palette.paper, borderColor: palette.line, borderWidth: .7 });
  draw('DOSSIER DE L\u0027APPRENANTE', 59, 608, 8, true, palette.gold);
  draw(`${enrollment.candidate.firstName} ${enrollment.candidate.lastName}`, 59, 581, 17, true);
  draw([enrollment.candidate.phone, enrollment.candidate.email].filter(Boolean).join('   ·   ') || 'Coordonnées disponibles auprès de l\u0027académie', 59, 557, 9.5, false, palette.muted);
  draw(enrollment.candidate.address || 'Adresse non renseignée', 59, 539, 9.5, false, palette.muted);

  draw('FORMATION', 43, 485, 8, true, palette.gold);
  draw(enrollment.course.title, 43, 461, 14, true, palette.ink, 505);
  draw(`Inscription enregistrée le ${formattedDate(enrollment.enrolledAt)}`, 43, 440, 10, false, palette.muted);

  if (type === 'attestation') {
    page.drawRectangle({ x: 43, y: 244, width: 509, height: 168, color: palette.paper, borderColor: palette.line, borderWidth: .7 });
    draw('ATTESTATION', 59, 388, 8, true, palette.gold);
    const nextLine = drawParagraph(`Nous attestons que ${enrollment.candidate.firstName} ${enrollment.candidate.lastName} est régulièrement inscrit(e) à la formation « ${enrollment.course.title} » auprès de ${academyName}, depuis le ${formattedDate(enrollment.enrolledAt)}.`, 59, 361, 475, 11, 17);
    drawParagraph('La présente attestation est délivrée à l\u0027intéressé(e) pour servir et valoir ce que de droit.', 59, nextLine - 8, 475, 9.5, 14);
  } else {
    page.drawRectangle({ x: 43, y: 290, width: 509, height: 128, color: palette.paper, borderColor: palette.line, borderWidth: .7 });
    const label = type === 'receipt' ? 'PAIEMENT REÇU' : 'RÉCAPITULATIF DE FACTURATION';
    draw(label, 59, 392, 8, true, palette.gold);
    if (type === 'receipt') {
      draw(`Montant reçu  ${Number(payment!.amount.toString()).toFixed(3)} ${payment!.currency}`, 59, 362, 14, true, palette.ink);
      const methods: Record<string, string> = { CASH: 'Espèces', BANK_TRANSFER: 'Virement bancaire', CARD: 'Carte bancaire', OTHER: 'Autre' };
      draw(`Mode de paiement  ${methods[payment!.method] || payment!.method}`, 59, 337, 10, false, palette.muted);
      draw(`Référence de transaction  ${payment!.reference || payment!.id}`, 59, 317, 10, false, palette.muted);
      draw(`Cumul versé  ${paid.toFixed(3)} ${enrollment.currency}     ·     Solde  ${remaining.toFixed(3)} ${enrollment.currency}`, 59, 298, 9.5, true, palette.green);
    } else {
      draw(`Prix de la formation  ${total.toFixed(3)} ${enrollment.currency}`, 59, 362, 12, true);
      draw(`Montant payé  ${paid.toFixed(3)} ${enrollment.currency}`, 59, 337, 10, false, palette.muted);
      draw(`Montant restant  ${remaining.toFixed(3)} ${enrollment.currency}`, 59, 312, 11, true, palette.green);
    }
  }

  page.drawLine({ start: { x: 43, y: 152 }, end: { x: 552, y: 152 }, thickness: .8, color: palette.line });
  draw('Tunis · ' + formattedDate(new Date()), 43, 128, 9, false, palette.muted);
  draw('La Direction', 408, 121, 10, true, palette.gold);
  page.drawLine({ start: { x: 405, y: 101 }, end: { x: 552, y: 101 }, thickness: .8, color: palette.line });
  draw('Document généré par l\u0027Académie Internationale de Beauté.', 43, 75, 8, false, palette.muted);
  draw(`${academyPhone}   ·   ${academyEmail}`, 43, 59, 8, false, palette.muted);
  return pdf.save();
}
