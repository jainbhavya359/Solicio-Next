import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import Loan from "@/src/models/LoanModel";
import { calculateEMI } from "@/src/utils/emiCal";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const loans = await Loan.find({ email }).lean();
    const today = new Date();

    const enriched = loans.map((loan) => {
      const nextDueDate = loan.nextDueDate || new Date(loan.firstEmIDate);
      const diffDays = Math.ceil(
        (new Date(nextDueDate).getTime() - today.getTime()) / 86400000
      );

      let status = loan.status;
      if (loan.status === "active" && diffDays < 0) {
        status = "overdue";
      }

      return {
        ...loan,
        nextDueDate,
        daysLeft: diffDays,
        emiPreview: loan.emiAmount,
        status,
      };
    });

    return NextResponse.json(enriched);
  } catch (err) {
    console.error("Loans GET error:", err);
    return NextResponse.json({ error: "Failed to load loans" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const principalAmount = Number(body.principalAmount);
    const interestRate = Number(body.interestRate);
    const tenure = Number(body.tenure);

    if (!Number.isFinite(principalAmount) || principalAmount <= 0 || !Number.isFinite(tenure) || tenure <= 0) {
      return NextResponse.json({ error: "Invalid principal or tenure" }, { status: 400 });
    }

    const tenureMonths = body.tenureUnit === "years" ? tenure * 12 : tenure;

    const { emi, totalPayable, totalInterest } = calculateEMI({
      principal: principalAmount,
      annualRate: interestRate,
      tenureMonths,
    });

    const loan = await Loan.create({
      ...body,
      email,
      principalAmount,
      interestRate,
      tenure,
      emiAmount: emi,
      totalPayable,
      totalInterest,
      nextDueDate: body.firstEmIDate,
    });

    return NextResponse.json({ success: true, loan });
  } catch (err) {
    console.error("Loans POST error:", err);
    return NextResponse.json({ error: "Failed to create loan" }, { status: 500 });
  }
}
