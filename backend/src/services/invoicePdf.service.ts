import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import fs from 'fs';

export interface InvoiceItem {
  sku?: string;
  description: string;
  quantity: number;
  unit?: string;
  basePrice?: number;
  adjustmentType?: 'PERCENT' | 'AMOUNT';
  adjustmentValue?: number;
  unitPrice: number;
  total: number;
  notes?: string;
}

export interface InvoicePDFOptions {
  invoiceNumber: string;
  clientName: string;
  clientTaxId?: string;
  clientPhone?: string;
  clientEmail?: string;
  clientAddress?: string;
  companyName?: string;
  companyTaxId?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  logoPath?: string;
  issueDate?: string | Date;
  dueDate?: string | Date;
  tasaBCV?: number;
  items: InvoiceItem[];
  subtotal?: number;
  taxAmount?: number;
  totalAmount: number;
  currency?: string;
  notes?: string;
  isPaid?: boolean;
  paymentMethod?: string;
  paymentReference?: string;
  verificationUrl?: string;
}

export async function generateInvoicePDFBuffer(options: InvoicePDFOptions): Promise<{ buffer: Buffer; invoiceNumber: string }> {
  const {
    invoiceNumber,
    clientName,
    clientTaxId,
    clientPhone,
    clientEmail,
    clientAddress,
    companyName = 'Inversiones Lucem C.A.',
    companyTaxId = 'J-40500250-6',
    companyAddress = 'Ciudad de La Victoria, Estado Aragua, Venezuela',
    companyPhone = '+58 412-271-1859',
    companyEmail = 'admin@grupoaludra.com',
    logoPath,
    issueDate,
    dueDate,
    tasaBCV = 1,
    items = [],
    subtotal,
    taxAmount = 0,
    totalAmount,
    currency = 'USD',
    notes,
    isPaid = false,
    paymentMethod,
    paymentReference,
    verificationUrl
  } = options;

  const qrTarget = verificationUrl || `https://wa.me/584122711859?text=${encodeURIComponent(`Consulta Factura ${invoiceNumber} - ${clientName}`)}`;
  const qrBuffer = await QRCode.toBuffer(qrTarget, {
    margin: 1,
    width: 140,
    color: { dark: '#0f172a', light: '#ffffff' }
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      bufferPages: true,
      info: { Title: `Factura ${invoiceNumber}`, Author: companyName }
    });

    const buffers: Buffer[] = [];
    doc.on('data', (chunk: any) => buffers.push(chunk));
    doc.on('end', () => resolve({ buffer: Buffer.concat(buffers), invoiceNumber }));
    doc.on('error', (err: any) => reject(err));

    const PRIMARY = '#0284c7'; // Azul corporativo
    const DARK    = '#0f172a'; // Slate 900
    const GRAY    = '#64748b'; // Slate 500
    const LGRAY   = '#f8fafc'; // Slate 50
    const BORDER  = '#e2e8f0'; // Slate 200
    const GREEN   = '#10b981'; // Emerald 500
    const AMBER   = '#f59e0b'; // Amber 500
    const W       = doc.page.width - 90; // 505.28 pt
    const LEFT    = 45;

    const fmtDate = (d?: string | Date) => {
      if (!d) return new Date().toLocaleDateString('es-VE');
      try {
        const dateObj = typeof d === 'string' ? new Date(d) : d;
        return dateObj.toLocaleDateString('es-VE');
      } catch (_) {
        return String(d);
      }
    };

    const isBs = (currency || '').toUpperCase() === 'BS' || (currency || '').toUpperCase() === 'VES';
    const currSym = isBs ? 'Bs.' : '$';
    const fmtMoney = (val: number) => `${currSym} ${val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtUSD = (val: number) => `$ ${val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtBs = (val: number) => `Bs. ${val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // ── 1. ENCABEZADO CORPORATIVO OSCURO ──────────────────────
    doc.rect(LEFT, 40, W, 85).fill(DARK);

    const hasLogo = !!(logoPath && fs.existsSync(logoPath));
    if (hasLogo) {
      try {
        doc.image(logoPath, LEFT + 12, 47, { fit: [55, 55], align: 'center', valign: 'center' });
      } catch (e) {
        console.error('Error insertando logo en Factura PDF:', e);
      }
    }

    const textX = hasLogo ? LEFT + 75 : LEFT + 20;
    const textW = hasLogo ? 245 : 290;

    doc.fontSize(18).fillColor('#38bdf8').font('Helvetica-Bold')
       .text('FACTURA DIGITAL', textX, 48, { lineBreak: false });

    doc.fontSize(8.5).fillColor('white').font('Helvetica-Bold')
       .text(companyName.toUpperCase(), textX, 70, { width: textW, lineBreak: false, ellipsis: true });

    const compDetails1 = [companyTaxId ? `RIF: ${companyTaxId}` : '', companyAddress].filter(Boolean).join('  |  ');
    const compDetails2 = [companyPhone ? `Tel: ${companyPhone}` : '', companyEmail].filter(Boolean).join('  |  ');

    doc.fontSize(6.5).fillColor('#94a3b8').font('Helvetica')
       .text(compDetails1, textX, 83, { width: textW, height: 9, lineBreak: false, ellipsis: true })
       .text(compDetails2, textX, 94, { width: textW, height: 9, lineBreak: false, ellipsis: true });

    // Bloque derecho: Número y fechas
    doc.fontSize(15).fillColor('#38bdf8').font('Helvetica-Bold')
       .text(`N° ${invoiceNumber}`, 330, 50, { width: 200, align: 'right', lineBreak: false });
    doc.fontSize(7.5).fillColor('#94a3b8').font('Helvetica')
       .text(`Fecha de Emisión: ${fmtDate(issueDate)}`, 330, 70, { width: 200, align: 'right', lineBreak: false })
       .text(dueDate ? `Vencimiento: ${fmtDate(dueDate)}` : 'Condición: Contado Inmediato', 330, 82, { width: 200, align: 'right', lineBreak: false });

    if (tasaBCV && tasaBCV > 1) {
      doc.fontSize(7.5).fillColor('#38bdf8').font('Helvetica-Bold')
         .text(`Tasa Ref. BCV: Bs. ${Number(tasaBCV).toFixed(2)}/USD`, 330, 94, { width: 200, align: 'right', lineBreak: false });
    } else {
      doc.fontSize(7.5).fillColor('#94a3b8').font('Helvetica')
         .text('Validez Comercial y Fiscal', 330, 94, { width: 200, align: 'right', lineBreak: false });
    }

    // ── 2. DESTINATARIO Y CONDICIONES COMERCIALES (2 COLUMNAS) ──────
    let y = 135;
    const boxW = (W - 10) / 2;
    const boxH = 68;

    // Caja Cliente / Receptor
    doc.rect(LEFT, y, boxW, boxH).fill(LGRAY);
    doc.rect(LEFT, y, 4, boxH).fill(PRIMARY);
    doc.fontSize(6.5).fillColor(PRIMARY).font('Helvetica-Bold')
       .text('FACTURADO A (CLIENTE / RECEPTOR):', LEFT + 10, y + 6, { lineBreak: false });
    doc.fontSize(8.5).fillColor(DARK).font('Helvetica-Bold')
       .text(clientName.toUpperCase(), LEFT + 10, y + 16, { width: boxW - 16, height: 11, ellipsis: true });

    const clientDocPhone = [
      clientTaxId ? `RIF/Cédula: ${clientTaxId}` : '',
      clientPhone ? `Tel: ${clientPhone}` : ''
    ].filter(Boolean).join('   |   ');

    doc.fontSize(6.5).fillColor(GRAY).font('Helvetica')
       .text(clientDocPhone || 'Cliente Registrado', LEFT + 10, y + 29, { width: boxW - 16, lineBreak: false });

    if (clientEmail) {
      doc.text(`Email: ${clientEmail}`, LEFT + 10, y + 39, { width: boxW - 16, height: 9, ellipsis: true });
    }
    if (clientAddress) {
      const cleanClientAddress = clientAddress.replace(/[\r\n]+/g, ', ').replace(/\s+/g, ' ').trim();
      doc.fontSize(6).fillColor('#4b5563')
         .text(`Dirección: ${cleanClientAddress}`, LEFT + 10, clientEmail ? y + 49 : y + 40, { width: boxW - 16, height: 18, ellipsis: true });
    }

    // Caja Condiciones Comerciales y Pago
    const col2X = LEFT + boxW + 10;
    doc.rect(col2X, y, boxW, boxH).fill(LGRAY);
    doc.rect(col2X, y, 4, boxH).fill(isPaid ? GREEN : AMBER);
    doc.fontSize(6.5).fillColor(isPaid ? '#059669' : '#d97706').font('Helvetica-Bold')
       .text('CONDICIONES DE PAGO Y FACTURACIÓN:', col2X + 10, y + 6, { lineBreak: false });

    doc.fontSize(7.5).fillColor(DARK).font('Helvetica-Bold')
       .text(`ESTADO: ${isPaid ? 'PAGADA / CONCILIADA' : 'PENDIENTE POR COBRAR'}`, col2X + 10, y + 16, { width: boxW - 16, height: 11, ellipsis: true });

    doc.fontSize(6.5).fillColor(GRAY).font('Helvetica')
       .text(`Moneda Principal: ${isBs ? 'Bolívares (VES)' : 'USD (Dólares Americanos)'}`, col2X + 10, y + 29, { width: boxW - 16, lineBreak: false });

    const payDetails = [
      paymentMethod ? `Método: ${paymentMethod}` : '',
      paymentReference ? `Ref: ${paymentReference}` : ''
    ].filter(Boolean).join('   |   ');

    if (payDetails) {
      doc.fontSize(6.5).fillColor('#1e293b').font('Helvetica')
         .text(payDetails, col2X + 10, y + 40, { width: boxW - 16, lineBreak: false });
    } else {
      doc.fontSize(6).fillColor(GRAY).font('Helvetica')
         .text('Pago pagadero en divisas o bolívares a tasa oficial BCV del día.', col2X + 10, y + 40, { width: boxW - 16, lineBreak: false });
    }

    doc.fontSize(6).fillColor('#475569').font('Helvetica-Oblique')
       .text('Documento oficial emitido bajo plataforma digital FINK.', col2X + 10, y + 52, { width: boxW - 16, lineBreak: false });

    y += boxH + 10;

    // ── 3. TABLA DE PRODUCTOS / SERVICIOS ─────────────────────────
    const cols = {
      sku: LEFT,
      desc: LEFT + 75,
      cant: LEFT + 265,
      unit: LEFT + 310,
      pu: LEFT + 355,
      total: LEFT + 425
    };

    const colWidths = {
      sku: 72,
      desc: 185,
      cant: 42,
      unit: 42,
      pu: 65,
      total: 80
    };

    function drawTableHeader(currentY: number) {
      doc.rect(LEFT, currentY, W, 16).fill(DARK);
      doc.fontSize(6.5).fillColor('white').font('Helvetica-Bold');
      doc.text('SKU / CÓDIGO', cols.sku + 3, currentY + 5, { width: colWidths.sku, lineBreak: false });
      doc.text('DESCRIPCIÓN DEL ÍTEM / SERVICIO', cols.desc + 3, currentY + 5, { width: colWidths.desc, lineBreak: false });
      doc.text('CANTIDAD', cols.cant, currentY + 5, { width: colWidths.cant, align: 'center', lineBreak: false });
      doc.text('UNIDAD', cols.unit, currentY + 5, { width: colWidths.unit, align: 'center', lineBreak: false });
      doc.text(isBs ? 'P.U. (Bs.)' : 'P.U. ($)', cols.pu, currentY + 5, { width: colWidths.pu - 4, align: 'right', lineBreak: false });
      doc.text(isBs ? 'TOTAL (Bs.)' : 'TOTAL ($)', cols.total, currentY + 5, { width: colWidths.total - 4, align: 'right', lineBreak: false });
      return currentY + 16;
    }

    y = drawTableHeader(y);

    let calculatedSubtotal = 0;
    let totalItemsQuantity = 0;

    items.forEach((item, idx) => {
      const qty = Number(item.quantity || 1);
      const unitPrice = Number(item.unitPrice || 0);
      const lineTotal = item.total !== undefined ? Number(item.total) : (unitPrice * qty);

      totalItemsQuantity += qty;
      calculatedSubtotal += lineTotal;

      let extraParts: string[] = [];
      const adjVal = Number(item.adjustmentValue || 0);
      if (adjVal !== 0) {
        const isPercent = item.adjustmentType !== 'AMOUNT';
        const sign = adjVal > 0 ? '+' : '';
        const sym = isPercent ? '%' : '$';
        const label = adjVal < 0 ? 'Descuento' : 'Incremento';
        const baseP = item.basePrice !== undefined ? Number(item.basePrice) : unitPrice;
        extraParts.push(`${label}: ${sign}${adjVal}${sym} (Base: $${baseP.toFixed(2)})`);
      }
      if (item.notes) {
        extraParts.push(item.notes);
      }

      const hasExtra = extraParts.length > 0;
      const extraText = extraParts.join('  •  ');

      doc.fontSize(7).font('Helvetica');
      const descHeight = doc.heightOfString(item.description, { width: colWidths.desc - 5 });
      doc.fontSize(6).font('Helvetica-Oblique');
      const extraHeight = hasExtra ? doc.heightOfString(extraText, { width: colWidths.desc - 5 }) + 2 : 0;
      doc.fontSize(6.5).font('Helvetica-Bold');
      const skuHeight = doc.heightOfString(item.sku || 'N/A', { width: colWidths.sku - 4 });
      const rowHeight = Math.max(18, Math.max(descHeight + extraHeight, skuHeight) + 6);

      // Verificar salto de página
      if (y + rowHeight > doc.page.height - 140) {
        doc.addPage();
        y = 40;
        y = drawTableHeader(y);
      }

      // Fila con fondo alternado
      if (idx % 2 === 1) {
        doc.rect(LEFT, y, W, rowHeight).fill('#f8fafc');
      }
      doc.rect(LEFT, y, W, rowHeight).stroke(BORDER);

      doc.fontSize(6.5).fillColor(DARK).font('Helvetica-Bold')
         .text(item.sku || 'N/A', cols.sku + 3, y + 4, { width: colWidths.sku - 4 });

      doc.fontSize(7).fillColor(DARK).font('Helvetica')
         .text(item.description, cols.desc + 3, y + 4, { width: colWidths.desc - 5 });

      if (hasExtra) {
        doc.fontSize(6).fillColor(GRAY).font('Helvetica-Oblique')
           .text(extraText, cols.desc + 3, y + 4 + descHeight + 1, { width: colWidths.desc - 5 });
      }

      doc.fontSize(7.5).fillColor(DARK).font('Helvetica-Bold')
         .text(qty.toLocaleString('es-VE'), cols.cant, y + 4, { width: colWidths.cant, align: 'center', lineBreak: false });

      doc.fontSize(6.5).fillColor(GRAY).font('Helvetica')
         .text(item.unit || 'UNIDAD', cols.unit, y + 4, { width: colWidths.unit, align: 'center', lineBreak: false });

      doc.fontSize(6.5).fillColor(DARK).font('Helvetica')
         .text(fmtMoney(unitPrice), cols.pu, y + 4, { width: colWidths.pu - 4, align: 'right', lineBreak: false });

      doc.fontSize(7).fillColor(DARK).font('Helvetica-Bold')
         .text(fmtMoney(lineTotal), cols.total, y + 4, { width: colWidths.total - 4, align: 'right', lineBreak: false });

      y += rowHeight;
    });

    const finalSubtotal = subtotal !== undefined ? Number(subtotal) : calculatedSubtotal;
    const finalTax = Number(taxAmount || 0);
    const finalTotal = totalAmount !== undefined ? Number(totalAmount) : (finalSubtotal + finalTax);
    const finalTotalBs = isBs ? finalTotal : finalTotal * (tasaBCV && tasaBCV > 0 ? tasaBCV : 1);
    const finalTotalUSD = isBs ? (tasaBCV && tasaBCV > 0 ? finalTotal / tasaBCV : 0) : finalTotal;

    // ── 4. CUADRO DE RESUMEN Y TOTALES ─────────────────────────
    const totalsBoxW = 230;
    const totalsBoxX = LEFT + W - totalsBoxW;
    const totalsBoxH = 75;

    // Verificar si cabe en la página
    if (y + totalsBoxH + 90 > doc.page.height) {
      doc.addPage();
      y = 40;
    }

    // Bloque de notas / observaciones (Izquierda)
    const notesBoxW = W - totalsBoxW - 15;
    if (notes) {
      doc.rect(LEFT, y + 5, notesBoxW, totalsBoxH - 5).fill(LGRAY);
      doc.rect(LEFT, y + 5, 3, totalsBoxH - 5).fill(PRIMARY);
      doc.fontSize(6.5).fillColor(PRIMARY).font('Helvetica-Bold')
         .text('NOTAS Y OBSERVACIONES:', LEFT + 8, y + 10, { lineBreak: false });
      doc.fontSize(6.5).fillColor(DARK).font('Helvetica')
         .text(notes, LEFT + 8, y + 20, { width: notesBoxW - 16, height: totalsBoxH - 25, ellipsis: true });
    }

    // Cuadro de Totales (Derecha)
    doc.rect(totalsBoxX, y + 5, totalsBoxW, totalsBoxH - 5).fill('#f1f5f9');
    doc.rect(totalsBoxX, y + 5, totalsBoxW, totalsBoxH - 5).stroke(BORDER);

    let ty = y + 10;
    doc.fontSize(7).fillColor(GRAY).font('Helvetica')
       .text('Subtotal:', totalsBoxX + 10, ty, { width: 90, lineBreak: false });
    doc.fontSize(7).fillColor(DARK).font('Helvetica-Bold')
       .text(fmtMoney(finalSubtotal), totalsBoxX + 105, ty, { width: totalsBoxW - 115, align: 'right', lineBreak: false });

    ty += 12;
    doc.fontSize(7).fillColor(GRAY).font('Helvetica')
       .text('IVA / Impuestos:', totalsBoxX + 10, ty, { width: 90, lineBreak: false });
    doc.fontSize(7).fillColor(DARK).font('Helvetica-Bold')
       .text(finalTax > 0 ? fmtMoney(finalTax) : `${currSym} 0,00 (Exento)`, totalsBoxX + 105, ty, { width: totalsBoxW - 115, align: 'right', lineBreak: false });

    ty += 14;
    doc.rect(totalsBoxX + 6, ty - 2, totalsBoxW - 12, 1).fill(BORDER);

    ty += 4;
    doc.fontSize(8.5).fillColor('#0f172a').font('Helvetica-Bold')
       .text('TOTAL A PAGAR:', totalsBoxX + 10, ty, { width: 95, lineBreak: false });
    doc.fontSize(10).fillColor('#059669').font('Helvetica-Bold')
       .text(fmtMoney(finalTotal), totalsBoxX + 105, ty - 1, { width: totalsBoxW - 115, align: 'right', lineBreak: false });

    if (tasaBCV && tasaBCV > 1) {
      ty += 14;
      if (isBs) {
        doc.fontSize(6).fillColor(GRAY).font('Helvetica')
           .text(`Equiv. Ref. USD (${tasaBCV.toFixed(2)}):`, totalsBoxX + 10, ty, { width: 105, lineBreak: false });
        doc.fontSize(7.5).fillColor('#0284c7').font('Helvetica-Bold')
           .text(fmtUSD(finalTotalUSD), totalsBoxX + 115, ty - 1, { width: totalsBoxW - 125, align: 'right', lineBreak: false });
      } else {
        doc.fontSize(6).fillColor(GRAY).font('Helvetica')
           .text(`Equiv. BCV (${tasaBCV.toFixed(2)}):`, totalsBoxX + 10, ty, { width: 105, lineBreak: false });
        doc.fontSize(7.5).fillColor('#0284c7').font('Helvetica-Bold')
           .text(fmtBs(finalTotalBs), totalsBoxX + 115, ty - 1, { width: totalsBoxW - 125, align: 'right', lineBreak: false });
      }
    }

    y += totalsBoxH + 15;

    // ── 5. PIE DE PÁGINA, SEGURIDAD Y FIRMAS DE CONFORMIDAD ───────
    const footerY = Math.max(y, doc.page.height - 110);

    // QR de Verificación
    doc.image(qrBuffer, LEFT + W - 65, footerY, { width: 65, height: 65 });
    doc.fontSize(5.5).fillColor(GRAY).font('Helvetica')
       .text('Escanear para validar factura', LEFT + W - 75, footerY + 68, { width: 85, align: 'center', lineBreak: false });

    // Bloques de firmas institucionales
    const signW = (W - 85) / 2;

    // Emisor
    doc.rect(LEFT, footerY, signW, 55).stroke(BORDER);
    doc.fontSize(6).fillColor(GRAY).font('Helvetica-Bold')
       .text('POR LA EMPRESA EMISORA:', LEFT + 6, footerY + 5, { lineBreak: false });
    doc.text('Autorizado por:  _________________________________', LEFT + 6, footerY + 22, { lineBreak: false });
    doc.text('C.I. / Firma:    _________________________________', LEFT + 6, footerY + 34, { lineBreak: false });
    doc.text('Sello Oficial:   _________________________________', LEFT + 6, footerY + 45, { lineBreak: false });

    // Receptor
    const sign2X = LEFT + signW + 10;
    doc.rect(sign2X, footerY, signW, 55).stroke(BORDER);
    doc.fontSize(6).fillColor(GRAY).font('Helvetica-Bold')
       .text('CONFORMIDAD DE RECEPCIÓN (CLIENTE):', sign2X + 6, footerY + 5, { lineBreak: false });
    doc.text('Nombre y Apellido: _______________________________', sign2X + 6, footerY + 22, { lineBreak: false });
    doc.text('C.I. / RIF:        _______________________________', sign2X + 6, footerY + 34, { lineBreak: false });
    doc.text('Firma y Fecha:     _______________________________', sign2X + 6, footerY + 45, { lineBreak: false });

    // Numeración de páginas
    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(6).fillColor(GRAY).font('Helvetica')
         .text(`Factura Oficial ${invoiceNumber}  •  Página ${i + 1} de ${pages.count}  •  Emitido por Grupo Aludra FINK`, LEFT, doc.page.height - 20, { align: 'center', width: W, lineBreak: false });
    }

    doc.end();
  });
}
