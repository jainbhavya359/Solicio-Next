import { roundMoney, subMoney } from "./money";

export function calculateEMI({
  principal,
  annualRate,
  tenureMonths,
}: {
  principal: number;
  annualRate: number;
  tenureMonths: number;
}) {
  if (!principal || principal <= 0 || !tenureMonths || tenureMonths <= 0) {
    return { emi: 0, totalPayable: 0, totalInterest: 0 };
  }

  const monthlyRate = annualRate / 12 / 100;

  let rawEmi = 0;
  if (monthlyRate === 0) {
    rawEmi = principal / tenureMonths;
  } else {
    rawEmi =
      (principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
      (Math.pow(1 + monthlyRate, tenureMonths) - 1);
  }

  const emi = roundMoney(rawEmi);
  const totalPayable = roundMoney(emi * tenureMonths);
  const totalInterest = Math.max(0, subMoney(totalPayable, roundMoney(principal)));

  return {
    emi,
    totalPayable,
    totalInterest,
  };
}
