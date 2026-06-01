// PDF Generator utility - generates printable HTML documents
// Supports: A4 PDF (approvisionnement, sorties) and thermal receipt (58mm/80mm)

interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  currency: string;
  tvaRate: string;
}

// ============================================
// THERMAL RECEIPT (58mm/80mm) - Kitchen Order (No Prices)
// ============================================
export function generateKitchenReceipt(data: {
  orderNumber: string;
  date: string;
  items: { name: string; qty: number }[];
  waiterName?: string;
  tableName?: string;
  notes?: string;
  companyName: string;
}): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Cuisine ${data.orderNumber}</title>
<style>
  @page { margin: 0; size: 80mm auto; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; font-size: 14px; width: 80mm; padding: 4mm; color: #000; background: #fff; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .line { border-top: 2px solid #000; margin: 6px 0; }
  .header-box { border: 3px solid #000; padding: 8px; margin-bottom: 10px; text-align: center; }
  .kitchen-title { font-size: 22px; font-weight: bold; }
  .item-row { display: flex; align-items: flex-start; padding: 6px 0; border-bottom: 1px dashed #ccc; }
  .item-qty { font-size: 24px; font-weight: bold; width: 45px; border-right: 2px solid #000; margin-right: 10px; }
  .item-name { flex: 1; font-size: 18px; font-weight: bold; padding-top: 2px; }
  .notes-box { margin-top: 15px; padding: 8px; border: 1px solid #000; background: #eee; font-size: 14px; }
  @media print { body { width: 80mm; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="header-box">
    <div class="kitchen-title">BON CUISINE</div>
    <div class="bold">COMMANDE: ${data.orderNumber}</div>
  </div>
  
  <div class="center" style="margin-bottom:10px">
    <div>Date: ${data.date}</div>
    ${data.tableName ? `<div class="bold" style="font-size:20px">TABLE: ${data.tableName}</div>` : ""}
    ${data.waiterName ? `<div>Serveur: ${data.waiterName}</div>` : ""}
  </div>

  <div class="line"></div>
  <div class="bold" style="margin-bottom:5px">ARTICLES A PREPARER:</div>
  
  ${data.items
    .map(
      (item) => `
  <div class="item-row">
    <div class="item-qty">${item.qty}</div>
    <div class="item-name">${item.name}</div>
  </div>`,
    )
    .join("")}

  ${data.notes ? `
  <div class="notes-box">
    <div class="bold">INSTRUCTIONS / NOTES:</div>
    <div>${data.notes}</div>
  </div>` : ""}

  <div class="line"></div>
  <div class="center" style="margin-top:10px; font-size:10px">
    ${data.companyName}
  </div>

  <div class="no-print center" style="margin-top:20px">
    <button onclick="window.print()" style="padding:10px 30px; font-size:16px; font-weight:bold; cursor:pointer;">IMPRIMER CUISINE</button>
  </div>
</body>
</html>`;
}

// ============================================
// THERMAL RECEIPT (58mm/80mm) - Order Pro-forma (Before Payment)
// ============================================
export function generateOrderReceipt(data: {
  orderNumber: string;
  date: string;
  items: { name: string; qty: number; unitPrice: number; total: number }[];
  subtotal: number;
  taxAmount: number;
  total: number;
  waiterName?: string;
  tableName?: string;
  clientName?: string;
  company: CompanyInfo;
}): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Commande ${data.orderNumber}</title>
<style>
  @page { margin: 0; size: 80mm auto; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; font-size: 14px; width: 80mm; padding: 4mm; color: #000; background: #fff; font-weight: 500; }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: bold; }
  .line { border-top: 2px dashed #000; margin: 6px 0; }
  .double-line { border-top: 3px solid #000; margin: 6px 0; }
  .logo-name { font-size: 22px; font-weight: bold; letter-spacing: 1px; }
  .sub { font-size: 12px; color: #000; font-weight: bold; }
  .item-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 15px; }
  .item-name { flex: 1; font-weight: bold; }
  .item-qty { width: 35px; text-align: center; font-weight: bold; }
  .item-price { width: 80px; text-align: right; font-weight: bold; }
  .total-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 16px; }
  .grand-total { font-size: 22px; font-weight: bold; border: 2px solid #000; padding: 4px; margin-top: 5px; }
  .footer { font-size: 11px; color: #000; margin-top: 10px; font-weight: bold; }
  .pro-forma-badge { background: #000; color: #fff; padding: 4px 12px; font-size: 14px; margin: 6px 0; display: inline-block; font-weight: bold; }
  @media print {
    body { width: 80mm; }
    .no-print { display: none; }
  }
</style>
</head>
<body>
  <div class="center">
    <div class="logo-name">${data.company.name}</div>
    <div class="pro-forma-badge">BON DE COMMANDE (NON PAYÉ)</div>
    <div class="sub">${data.date}</div>
  </div>
  <div class="line"></div>
  <div class="center sub">
    <div style="font-size:16px">Commande: <span class="bold">${data.orderNumber}</span></div>
  </div>
  <div class="line"></div>
  ${data.tableName ? `<div class="sub" style="font-size:18px">TABLE: ${data.tableName}</div>` : ""}
  ${data.clientName ? `<div class="sub">Client: ${data.clientName}</div>` : ""}
  ${data.waiterName ? `<div class="sub">Serveur(se): ${data.waiterName}</div>` : ""}
  <div class="line"></div>
  <div class="item-row bold sub" style="border-bottom: 1px solid #000; margin-bottom: 4px">
    <span class="item-name">Article</span>
    <span class="item-qty">Qte</span>
    <span class="item-price">Total</span>
  </div>
  ${data.items
    .map(
      (item) => `
  <div class="item-row">
    <span class="item-name">${item.name}</span>
    <span class="item-qty">${item.qty}</span>
    <span class="item-price">${item.total.toLocaleString("fr-FR")}</span>
  </div>`,
    )
    .join("")}
  <div class="double-line"></div>
  <div class="total-row grand-total">
    <span>TOTAL À PAYER</span>
    <span>${data.total.toLocaleString("fr-FR")} ${data.company.currency}</span>
  </div>
  <div class="line"></div>
  <div class="footer center">
    <div>Ceci n'est pas une facture fiscale</div>
    <div>Veuillez passer à la caisse pour le règlement</div>
  </div>
  <div class="no-print center" style="margin-top:12px">
    <button onclick="window.print()" style="padding:8px 24px;font-size:14px;cursor:pointer;background:#000;color:#fff;border:none;border-radius:4px;">Imprimer</button>
  </div>
</body>
</html>`;
}

// ============================================
// THERMAL RECEIPT (58mm/80mm) - Sales Invoice
// ============================================
export function generateThermalReceipt(data: {
  invoiceNumber: string;
  orderNumber: string;
  date: string;
  items: { name: string; qty: number; unitPrice: number; total: number }[];
  subtotal: number;
  taxAmount: number;
  total: number;
  totalPaid: number;
  change: number;
  paymentMethod: string;
  waiterName?: string;
  cashierName?: string;
  tableName?: string;
  clientName?: string;
  company: CompanyInfo;
}): string {
  const paymentLabels: Record<string, string> = {
    cash: "Especes",
    mobile_money: "Mobile Money",
    card: "Carte",
    mixed: "Mixte",
  };

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Ticket ${data.invoiceNumber}</title>
<style>
  @page { margin: 0; size: 80mm auto; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; font-size: 14px; width: 80mm; padding: 4mm; color: #000; background: #fff; font-weight: 500; }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: bold; }
  .line { border-top: 2px dashed #000; margin: 6px 0; }
  .double-line { border-top: 3px solid #000; margin: 6px 0; }
  .logo-name { font-size: 22px; font-weight: bold; letter-spacing: 1px; }
  .sub { font-size: 12px; color: #000; font-weight: bold; }
  .item-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 15px; }
  .item-name { flex: 1; font-weight: bold; }
  .item-qty { width: 35px; text-align: center; font-weight: bold; }
  .item-price { width: 80px; text-align: right; font-weight: bold; }
  .total-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 16px; font-weight: bold; }
  .grand-total { font-size: 24px; font-weight: bold; border: 2px solid #000; padding: 6px; margin-top: 8px; }
  .footer { font-size: 11px; color: #000; margin-top: 10px; font-weight: bold; }
  @media print {
    body { width: 80mm; }
    .no-print { display: none; }
  }
</style>
</head>
<body>
  <div class="center">
    <img
      src="/images/eclipse-logo-dark.png"
      alt="Eclipse Lunch Bar"
      style="width:80px;height:auto;"
    />
    <div class="logo-name">${data.company.name}</div>
    <div class="sub">${data.company.address || ""}</div>
    <div class="sub">${data.company.phone ? "Tel: " + data.company.phone : ""}</div>
  </div>
  <div class="line"></div>
  <div class="center sub">
    <div style="font-size:16px">FACTURE: <span class="bold">${data.invoiceNumber}</span></div>
    <div>Commande: ${data.orderNumber}</div>
    <div>${data.date}</div>
  </div>
  <div class="line"></div>
  ${data.tableName ? `<div class="sub" style="font-size:18px">TABLE: ${data.tableName}</div>` : ""}
  ${data.clientName ? `<div class="sub">Client: ${data.clientName}</div>` : ""}
  ${data.waiterName ? `<div class="sub">Serveur(se): ${data.waiterName}</div>` : ""}
  <div class="line"></div>
  <div class="item-row bold sub" style="border-bottom: 1px solid #000; margin-bottom: 4px">
    <span class="item-name">Article</span>
    <span class="item-qty">Qte</span>
    <span class="item-price">Total</span>
  </div>
  ${data.items
    .map(
      (item) => `
  <div class="item-row">
    <span class="item-name">${item.name}</span>
    <span class="item-qty">${item.qty}</span>
    <span class="item-price">${item.total.toLocaleString("fr-FR")}</span>
  </div>
  <div class="sub" style="padding-left:4px; font-size:11px">${item.qty} x ${item.unitPrice.toLocaleString("fr-FR")} ${data.company.currency}</div>`,
    )
    .join("")}
  <div class="double-line"></div>
  <div class="total-row">
    <span>Sous-total</span>
    <span>${data.subtotal.toLocaleString("fr-FR")} ${data.company.currency}</span>
  </div>
  <div class="total-row">
    <span>TVA (${data.company.tvaRate}%)</span>
    <span>${data.taxAmount.toLocaleString("fr-FR")} ${data.company.currency}</span>
  </div>
  <div class="double-line"></div>
  <div class="total-row grand-total">
    <span>TOTAL</span>
    <span>${data.total.toLocaleString("fr-FR")} ${data.company.currency}</span>
  </div>
  <div class="line"></div>
  <div class="total-row">
    <span>Paye (${paymentLabels[data.paymentMethod] || data.paymentMethod})</span>
    <span>${data.totalPaid.toLocaleString("fr-FR")} ${data.company.currency}</span>
  </div>
  ${data.change > 0 ? `<div class="total-row"><span>Monnaie</span><span>${data.change.toLocaleString("fr-FR")} ${data.company.currency}</span></div>` : ""}
  <div class="line"></div>
  ${data.cashierName ? `<div class="sub">Caissier(e): ${data.cashierName}</div>` : ""}
  <div class="footer center">
    <div>Merci de votre visite!</div>
    <div>${data.company.name}</div>
  </div>
  <div class="no-print center" style="margin-top:12px">
    <button onclick="window.print()" style="padding:10px 30px;font-size:16px;cursor:pointer;background:#d4920a;color:#000;border:none;border-radius:4px;font-weight:bold;">Imprimer</button>
  </div>
</body>
</html>`;
}

// ============================================
// A4 PDF - Approvisionnement (Supply Entry)
// ============================================
export function generateEntryPDF(data: {
  reference: string;
  date: string;
  productName: string;
  supplierName: string;
  quantityCartons: number;
  unitCost: number;
  totalCost: number;
  notes?: string;
  createdBy: string;
  company: CompanyInfo;
}): string {
  return generateA4Document({
    title: "BON D'APPROVISIONNEMENT",
    reference: data.reference,
    date: data.date,
    company: data.company,
    createdBy: data.createdBy,
    details: [
      { label: "Produit", value: data.productName },
      { label: "Fournisseur", value: data.supplierName || "-" },
      { label: "Quantite", value: `${data.quantityCartons} ` },
      {
        label: "Cout unitaire",
        value: `${data.unitCost.toLocaleString("fr-FR")} ${data.company.currency}`,
      },
    ],
    totalLabel: "COUT TOTAL",
    totalValue: `${data.totalCost.toLocaleString("fr-FR")} ${data.company.currency}`,
    notes: data.notes,
  });
}

// ============================================
// A4 PDF - Sortie vers POS (Stock Exit)
// ============================================
export function generateExitPDF(data: {
  reference: string;
  date: string;
  productName: string;
  posName: string;
  quantityCartons: number;
  quantityUnits: number;
  notes?: string;
  createdBy: string;
  company: CompanyInfo;
}): string {
  return generateA4Document({
    title: "BON DE SORTIE DE STOCK",
    reference: data.reference,
    date: data.date,
    company: data.company,
    createdBy: data.createdBy,
    details: [
      { label: "Produit", value: data.productName },
      { label: "Destination (POS)", value: data.posName },
      { label: "Quantite Unité(s)", value: `${data.quantityCartons}` },
      { label: "Quantite unites", value: `${data.quantityUnits}` },
    ],
    notes: data.notes,
  });
}

// ============================================
// A4 PDF - Cash Withdrawal
// ============================================
export function generateWithdrawalPDF(data: {
  reference: string;
  date: string;
  amount: number;
  reason: string;
  posName: string;
  createdBy: string;
  company: CompanyInfo;
}): string {
  return generateA4Document({
    title: "BON DE RETRAIT DE CAISSE",
    reference: data.reference,
    date: data.date,
    company: data.company,
    createdBy: data.createdBy,
    details: [
      { label: "Point de vente", value: data.posName },
      { label: "Motif", value: data.reason },
    ],
    totalLabel: "MONTANT RETIRE",
    totalValue: `${data.amount.toLocaleString("fr-FR")} ${data.company.currency}`,
  });
}

// ============================================
// A4 PDF - Cash Session Closing Report
// ============================================
export function generateCashClosingPDF(data: {
  sessionId: string;
  date: string;
  posName: string;
  openedBy: string;
  closedBy: string;
  openedAt: string;
  closedAt: string;
  openingAmount: number;
  totalSales: number;
  totalCash: number;
  totalMobile: number;
  totalCard: number;
  totalWithdrawals: number;
  closingAmount: number;
  expectedAmount: number;
  difference: number;
  items?: { item_name: string; total_qty: number; total_revenue: number }[];
  exchangeRate?: number;
  company: CompanyInfo;
}): string {
  const usdTotal = data.exchangeRate ? Math.round(data.totalSales / data.exchangeRate * 100) / 100 : null;
  const usdClosing = data.exchangeRate ? Math.round(data.closingAmount / data.exchangeRate * 100) / 100 : null;
  
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>BON DE CLOTURE - ${data.date}</title>
<style>
  @page { margin: 15mm; size: A4; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 11px; color: #222; background: #fff; padding: 10mm; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px; padding-bottom: 8px; border-bottom: 3px solid #d4920a; }
  .company-name { font-size: 18px; font-weight: 700; color: #1a1a2e; }
  .company-sub { font-size: 9px; color: #666; margin-top: 2px; }
  .doc-title { font-size: 14px; font-weight: 700; color: #d4920a; text-align: right; }
  .doc-ref { font-size: 10px; color: #666; text-align: right; margin-top: 2px; }
  .section { margin: 10px 0; padding: 10px; background: #f8f8f8; border-radius: 6px; border-left: 3px solid #d4920a; }
  .section-title { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 6px; }
  .row { display: flex; justify-content: space-between; padding: 3px 0; border-bottom: 1px dotted #ddd; }
  .row:last-child { border-bottom: none; }
  .row-label { color: #666; }
  .row-value { font-weight: 500; color: #222; }
  .total-box { margin: 10px 0; padding: 10px 14px; background: #1a1a2e; color: #fff; border-radius: 6px; }
  .total-row { display: flex; justify-content: space-between; padding: 2px 0; }
  .total-label { font-size: 11px; }
  .total-value { font-size: 13px; font-weight: 600; }
  .grand-total { font-size: 16px; font-weight: 700; color: #d4920a; }
  .difference { padding: 8px; border-radius: 6px; text-align: center; margin: 8px 0; }
  .difference.positive { background: #d4edda; color: #155724; }
  .difference.negative { background: #f8d7da; color: #721c24; }
  .difference.zero { background: #e2e3e5; color: #383d41; }
  
  /* Items table style */
  .items-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
  .items-table th { background: #f0f0f0; padding: 6px; text-align: left; border-bottom: 2px solid #ddd; color: #666; text-transform: uppercase; font-size: 9px; }
  .items-table td { padding: 5px 6px; border-bottom: 1px solid #eee; }
  .items-table .text-right { text-align: right; }
  .items-table .font-bold { font-weight: bold; }

  .signatures { display: flex; justify-content: space-between; margin-top: 30px; }
  .sig-box { text-align: center; width: 170px; }
  .sig-line { border-top: 1px solid #ccc; padding-top: 5px; font-size: 9px; color: #666; }
  .footer { margin-top: 25px; text-align: center; font-size: 8px; color: #999; border-top: 1px solid #eee; padding-top: 8px; }
  .usd-note { font-size: 9px; color: #999; font-style: italic; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="company-name">${data.company.name}</div>
      <div class="company-sub">${data.company.address || ""}</div>
      <div class="company-sub">${data.company.phone ? "Tel: " + data.company.phone : ""}</div>
    </div>
    <div>
      <div class="doc-title">BON DE CLOTURE DE CAISSE</div>
      <div class="doc-ref">${data.posName}</div>
      <div class="doc-ref">${data.date}</div>
    </div>
  </div>

  <div style="display: flex; gap: 10px;">
    <div style="flex: 1;">
      <div class="section">
        <div class="section-title">Informations de la session</div>
        <div class="row"><span class="row-label">Point de vente</span><span class="row-value">${data.posName}</span></div>
        <div class="row"><span class="row-label">Ouverture</span><span class="row-value">${data.openedAt} par ${data.openedBy}</span></div>
        <div class="row"><span class="row-label">Fermeture</span><span class="row-value">${data.closedAt} par ${data.closedBy}</span></div>
      </div>

      <div class="section">
        <div class="section-title">Detail des encaissements</div>
        <div class="row"><span class="row-label">Fond de caisse</span><span class="row-value">${data.openingAmount.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="row"><span class="row-label">Ventes en especes</span><span class="row-value">${data.totalCash.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="row"><span class="row-label">Ventes Mobile Money</span><span class="row-value">${data.totalMobile.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="row"><span class="row-label">Ventes par Carte</span><span class="row-value">${data.totalCard.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="row"><span class="row-label">Retraits de caisse</span><span class="row-value">-${data.totalWithdrawals.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
      </div>

      <div class="total-box">
        <div class="total-row"><span class="total-label">Total des ventes</span><span class="total-value">${data.totalSales.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="total-row"><span class="total-label">Attendu en caisse</span><span class="total-value">${data.expectedAmount.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
        <div class="total-row"><span class="total-label">Montant cloture</span><span class="total-value grand-total">${data.closingAmount.toLocaleString("fr-FR")} ${data.company.currency}</span></div>
      </div>

      <div class="difference ${data.difference > 0 ? 'positive' : data.difference < 0 ? 'negative' : 'zero'}">
        <strong>Ecart: ${data.difference > 0 ? '+' : ''}${data.difference.toLocaleString("fr-FR")} ${data.company.currency}</strong>
      </div>
    </div>

    ${data.items && data.items.length > 0 ? `
    <div style="flex: 1.2;">
      <div class="section">
        <div class="section-title">Ventes par article</div>
        <table class="items-table">
          <thead>
            <tr>
              <th>Article</th>
              <th class="text-right">Qte</th>
              <th class="text-right">Total (${data.company.currency})</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.map(item => `
              <tr>
                <td>${item.item_name}</td>
                <td class="text-right">${item.total_qty}</td>
                <td class="text-right font-bold">${Number(item.total_revenue).toLocaleString("fr-FR")}</td>
              </tr>
            `).join('')}
          </tbody>
          <tfoot>
            <tr style="background: #f9f9f9; font-weight: bold;">
              <td style="padding: 6px;">TOTAL</td>
              <td class="text-right" style="padding: 6px;">${data.items.reduce((acc, curr) => acc + Number(curr.total_qty), 0)}</td>
              <td class="text-right" style="padding: 6px;">${data.items.reduce((acc, curr) => acc + Number(curr.total_revenue), 0).toLocaleString("fr-FR")}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
    ` : ''}
  </div>

  <div class="signatures">
    <div class="sig-box"><div class="sig-line">Caissier(e)</div></div>
    <div class="sig-box"><div class="sig-line">Superviseur</div></div>
    <div class="sig-box"><div class="sig-line">Directeur</div></div>
  </div>

  <div class="footer">${data.company.name} - Bon de cloture genere le ${data.date}</div>

  <div class="no-print" style="text-align:center;margin-top:20px">
    <button onclick="window.print()" style="padding:10px 30px;font-size:14px;cursor:pointer;background:#d4920a;color:#000;border:none;border-radius:6px;font-weight:600;">Imprimer / Telecharger PDF</button>
  </div>
</body>
</html>`;
}

// ============================================
// Generic A4 Document
// ============================================
function generateA4Document(data: {
  title: string;
  reference: string;
  date: string;
  company: CompanyInfo;
  createdBy: string;
  details: { label: string; value: string }[];
  totalLabel?: string;
  totalValue?: string;
  notes?: string;
}): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${data.title} - ${data.reference}</title>
<style>
  @page { margin: 20mm; size: A4; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 13px; color: #222; background: #fff; padding: 20mm; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; padding-bottom: 15px; border-bottom: 3px solid #d4920a; }
  .company-name { font-size: 22px; font-weight: 700; color: #1a1a2e; letter-spacing: 0.5px; }
  .company-sub { font-size: 11px; color: #666; margin-top: 4px; }
  .doc-title { font-size: 18px; font-weight: 700; color: #d4920a; text-align: right; }
  .doc-ref { font-size: 12px; color: #666; text-align: right; margin-top: 4px; }
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 24px 0; }
  .info-item { padding: 12px 16px; background: #f8f8f8; border-radius: 6px; border-left: 3px solid #d4920a; }
  .info-label { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 4px; }
  .info-value { font-size: 14px; font-weight: 500; color: #222; }
  .total-box { margin: 24px 0; padding: 16px 20px; background: #1a1a2e; color: #fff; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
  .total-label { font-size: 14px; font-weight: 600; letter-spacing: 1px; }
  .total-value { font-size: 22px; font-weight: 700; color: #d4920a; }
  .notes { margin: 20px 0; padding: 12px 16px; background: #fffbe6; border-radius: 6px; border-left: 3px solid #d4920a; }
  .notes-title { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 4px; }
  .signatures { display: flex; justify-content: space-between; margin-top: 60px; padding-top: 20px; }
  .sig-box { text-align: center; width: 200px; }
  .sig-line { border-top: 1px solid #ccc; padding-top: 8px; font-size: 11px; color: #666; }
  .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #999; border-top: 1px solid #eee; padding-top: 12px; }
  .meta { font-size: 11px; color: #666; margin-top: 8px; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="company-name">${data.company.name}</div>
      <div class="company-sub">${data.company.address || ""}</div>
      <div class="company-sub">${data.company.phone ? "Tel: " + data.company.phone : ""}</div>
    </div>
    <div>
      <div class="doc-title">${data.title}</div>
      <div class="doc-ref">${data.reference}</div>
      <div class="doc-ref">${data.date}</div>
    </div>
  </div>

  <div class="info-grid">
    ${data.details
      .map(
        (d) => `
    <div class="info-item">
      <div class="info-label">${d.label}</div>
      <div class="info-value">${d.value}</div>
    </div>`,
      )
      .join("")}
  </div>

  ${
    data.totalLabel && data.totalValue
      ? `<div class="total-box">
    <span class="total-label">${data.totalLabel}</span>
    <span class="total-value">${data.totalValue}</span>
  </div>`
      : ""
  }

  ${
    data.notes
      ? `<div class="notes">
    <div class="notes-title">Notes</div>
    <div>${data.notes}</div>
  </div>`
      : ""
  }

  <div class="meta">Etabli par: ${data.createdBy}</div>

  <div class="signatures">
    <div class="sig-box"><div class="sig-line">Etabli par</div></div>
    <div class="sig-box"><div class="sig-line">Approuve par</div></div>
    <div class="sig-box"><div class="sig-line">Recu par</div></div>
  </div>

  <div class="footer">${data.company.name} - Document genere le ${data.date}</div>

  <div class="no-print" style="text-align:center;margin-top:20px">
    <button onclick="window.print()" style="padding:10px 30px;font-size:14px;cursor:pointer;background:#d4920a;color:#000;border:none;border-radius:6px;font-weight:600;">Imprimer / Telecharger PDF</button>
  </div>
</body>
</html>`;
}

// ============================================
// Utility: open print window
// ============================================
export function openPrintWindow(html: string) {
  const printWindow = window.open("", "_blank", "width=800,height=600");
  if (printWindow) {
    printWindow.document.write(html);
    
    // Auto-trigger print
    const script = printWindow.document.createElement("script");
    script.innerHTML = "window.onload = function() { window.print(); window.onafterprint = function() { window.close(); }; }";
    printWindow.document.body.appendChild(script);
    
    printWindow.document.close();
  }
}
