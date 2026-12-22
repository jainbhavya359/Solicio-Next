export type PaperSize = "A4" | "A5" | "THERMAL_80";
export type PrintTemplate = "CLASSIC" | "MODERN" | "SIMPLE";

export interface PrintSettings {
  paperSize: PaperSize;
  template: PrintTemplate;
  copyLabel: string;
  copies: 1 | 2 | 3;
  showLogo: boolean;
  showSellerGstin: boolean;
  showBuyerGstin: boolean;
  showHsnSummary: boolean;
  showTaxColumns: boolean;
  showBankDetails: boolean;
  showAmountInWords: boolean;
  showDeclaration: boolean;
  showSignatory: boolean;
  showQrCode: boolean;
  showRemarks: boolean;
  declarationText: string;
  footerNote: string;
}

export const DEFAULT_DECLARATION =
  "We declare that this document shows the actual price of the goods/services described and that all particulars are true and correct.";

export const DEFAULT_FOOTER_NOTE =
  "This is a computer-generated document issued via Solicio.";

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  paperSize: "A4",
  template: "CLASSIC",
  copyLabel: "Original for Recipient",
  copies: 1,
  showLogo: true,
  showSellerGstin: true,
  showBuyerGstin: true,
  showHsnSummary: true,
  showTaxColumns: true,
  showBankDetails: true,
  showAmountInWords: true,
  showDeclaration: true,
  showSignatory: true,
  showQrCode: true,
  showRemarks: true,
  declarationText: DEFAULT_DECLARATION,
  footerNote: DEFAULT_FOOTER_NOTE,
};

export const PAPER_SIZE_OPTIONS: readonly { value: PaperSize; label: string; description: string }[] = [
  { value: "A4", label: "A4 Standard (210 × 297 mm)", description: "Full-page GST tax invoice" },
  { value: "A5", label: "A5 Half-page (148 × 210 mm)", description: "Compact retail / wholesale bill" },
  { value: "THERMAL_80", label: "80mm Thermal Receipt", description: "POS counter slip" },
];

export const TEMPLATE_OPTIONS: readonly { value: PrintTemplate; label: string; description: string }[] = [
  { value: "CLASSIC", label: "Classic (Tally Box)", description: "Crisp bordered GST format" },
  { value: "MODERN", label: "Modern Clean", description: "Open layout with accent rules" },
  { value: "SIMPLE", label: "Simple (Ink Saver)", description: "Minimal grayscale layout" },
];

export const MULTI_COPY_LABELS = [
  "Original for Recipient",
  "Duplicate for Transporter",
  "Triplicate for Supplier",
] as const;

export function normalizePrintSettings(raw?: Partial<PrintSettings> | null): PrintSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PRINT_SETTINGS };

  const paperSize: PaperSize =
    raw.paperSize === "A5" || raw.paperSize === "THERMAL_80" ? raw.paperSize : "A4";
  const template: PrintTemplate =
    raw.template === "MODERN" || raw.template === "SIMPLE" ? raw.template : "CLASSIC";
  const copies: 1 | 2 | 3 = raw.copies === 2 ? 2 : raw.copies === 3 ? 3 : 1;

  return {
    paperSize,
    template,
    copyLabel: typeof raw.copyLabel === "string" && raw.copyLabel.trim()
      ? raw.copyLabel.trim()
      : DEFAULT_PRINT_SETTINGS.copyLabel,
    copies,
    showLogo: raw.showLogo ?? DEFAULT_PRINT_SETTINGS.showLogo,
    showSellerGstin: raw.showSellerGstin ?? DEFAULT_PRINT_SETTINGS.showSellerGstin,
    showBuyerGstin: raw.showBuyerGstin ?? DEFAULT_PRINT_SETTINGS.showBuyerGstin,
    showHsnSummary: raw.showHsnSummary ?? DEFAULT_PRINT_SETTINGS.showHsnSummary,
    showTaxColumns: raw.showTaxColumns ?? DEFAULT_PRINT_SETTINGS.showTaxColumns,
    showBankDetails: raw.showBankDetails ?? DEFAULT_PRINT_SETTINGS.showBankDetails,
    showAmountInWords: raw.showAmountInWords ?? DEFAULT_PRINT_SETTINGS.showAmountInWords,
    showDeclaration: raw.showDeclaration ?? DEFAULT_PRINT_SETTINGS.showDeclaration,
    showSignatory: raw.showSignatory ?? DEFAULT_PRINT_SETTINGS.showSignatory,
    showQrCode: raw.showQrCode ?? DEFAULT_PRINT_SETTINGS.showQrCode,
    showRemarks: raw.showRemarks ?? DEFAULT_PRINT_SETTINGS.showRemarks,
    declarationText:
      typeof raw.declarationText === "string" ? raw.declarationText : DEFAULT_DECLARATION,
    footerNote: typeof raw.footerNote === "string" ? raw.footerNote : DEFAULT_FOOTER_NOTE,
  };
}

export function getPageCssForPaperSize(paperSize: PaperSize): string {
  if (paperSize === "A5") return "@page { size: A5 portrait; margin: 7mm; }";
  if (paperSize === "THERMAL_80") return "@page { size: 80mm auto; margin: 3mm; }";
  return "@page { size: A4 portrait; margin: 10mm; }";
}
