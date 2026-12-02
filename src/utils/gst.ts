import { addMoney, roundMoney } from "./money";

type GSTInput = {
  amount: number;
  rate: number; // 0 | 5 | 12 | 18 | 28
  companyState?: string;
  companyGSTIN?: string;
  partyState?: string;
  partyGSTIN?: string;
};

export function computeGST({
  amount,
  rate,
  companyState,
  partyState,
}: GSTInput) {
  const safeAmount = roundMoney(amount);

  // If rate is 0, then no tax.
  if (rate === 0) {
    return {
      type: "NONE",
      tax: 0,
      total: safeAmount,
      breakup: null,
    };
  }

  const taxAmount = roundMoney((safeAmount * rate) / 100);

  // If states are present and same, Intra-state (CGST + SGST)
  const isIntraState =
    companyState &&
    partyState &&
    companyState.trim().toLowerCase() === partyState.trim().toLowerCase();

  if (isIntraState) {
    const cgstAmount = roundMoney(taxAmount / 2);
    // Ensure cgst + sgst === taxAmount without 1-paise rounding loss
    const sgstAmount = roundMoney(taxAmount - cgstAmount);

    return {
      type: "CGST_SGST",
      tax: taxAmount,
      total: addMoney(safeAmount, taxAmount),
      breakup: {
        cgst: { rate: rate / 2, amount: cgstAmount },
        sgst: { rate: rate / 2, amount: sgstAmount },
      },
    };
  }

  // Default to IGST (Inter-state)
  return {
    type: "IGST",
    tax: taxAmount,
    total: addMoney(safeAmount, taxAmount),
    breakup: {
      igst: { rate, amount: taxAmount },
    },
  };
}
