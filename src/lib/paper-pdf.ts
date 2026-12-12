/**
 * Saves the prescription paper as an A4 PDF in the browser. The paper is
 * copied off-screen at full size so the preview's zoom, highlights and rows
 * still being typed never reach the file.
 */
export async function downloadPaperPdf(paper: HTMLElement, filename: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);

  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;background:#fff;";
  const copy = paper.cloneNode(true) as HTMLElement;
  Object.assign(copy.style, { zoom: "1", width: "794px", margin: "0", boxShadow: "none", border: "none", borderRadius: "0" });
  copy.querySelectorAll(".no-print, .rx-draft").forEach((n) => n.remove());
  copy.querySelectorAll(".rx-section-active").forEach((n) => n.classList.remove("rx-section-active"));
  holder.appendChild(copy);
  document.body.appendChild(holder);

  try {
    const canvas = await html2canvas(copy, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const pageW = 210;
    const pagePx = Math.floor((canvas.width * 297) / pageW);
    for (let top = 0, page = 0; top < canvas.height; top += pagePx, page++) {
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = Math.min(pagePx, canvas.height - top);
      slice.getContext("2d")!.drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      if (page > 0) pdf.addPage();
      pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pageW, (slice.height * pageW) / canvas.width);
    }
    pdf.save(filename);
  } finally {
    holder.remove();
  }
}

/** File name like Prescription-PIDN-12-2026-12-02.pdf */
export const pdfName = (patientNo: number, datetime: string) =>
  `Prescription-PIDN-${patientNo}-${new Date(datetime).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" })}.pdf`;

/** A Bangladeshi mobile number as WhatsApp wants it: 01711000000 -> 8801711000000. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (/^01\d{9}$/.test(digits)) return `88${digits}`;
  if (/^8801\d{9}$/.test(digits)) return digits;
  if (/^1\d{9}$/.test(digits)) return `880${digits}`;
  return digits.length >= 8 ? digits : "";
}
