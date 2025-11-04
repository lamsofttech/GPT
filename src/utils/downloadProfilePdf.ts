// src/utils/downloadProfilePdf.ts
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

/**
 * Captures a DOM node to PDF and downloads it.
 * It auto-fits the content to A4 and adds pages if needed.
 */
export async function downloadElementAsPdf(opts: {
    element: HTMLElement;
    filename?: string;
    margin?: number; // mm
}) {
    const { element, filename = "student-profile.pdf", margin = 8 } = opts;

    // Render to canvas at high scale for crisp text
    const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
    });

    const imgData = canvas.toDataURL("image/jpeg", 0.98);
    const pdf = new jsPDF({ unit: "mm", format: "a4" });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const usableWidth = pageWidth - margin * 2;
    const imgWidth = usableWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // If taller than a page, slice into page-height chunks
    let remainingHeight = imgHeight;
    let positionY = margin;

    // Add first page
    pdf.addImage(imgData, "JPEG", margin, positionY, imgWidth, imgHeight, undefined, "FAST");
    remainingHeight -= pageHeight - margin * 2;

    // Add more pages if needed by moving the virtual cursor up
    while (remainingHeight > 0) {
        pdf.addPage();
        positionY = margin - (imgHeight - remainingHeight);
        pdf.addImage(imgData, "JPEG", margin, positionY, imgWidth, imgHeight, undefined, "FAST");
        remainingHeight -= pageHeight - margin * 2;
    }

    pdf.save(filename);
}
