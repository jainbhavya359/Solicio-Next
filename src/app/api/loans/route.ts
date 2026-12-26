import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import Loan from "@/src/models/LoanModel";
import { calculateEMI } from "@/src/utils/emiCal";
import { NextRequest, NextResponse } from "next/server";

async function _GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { data: loans, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.loans(email),
      CACHE_TTL.loans,
      async () => {
        await connect();
        return Loan.find({ email }).lean();
      }
    );

    // Recompute time-sensitive fields on every request so overdue status never goes stale across midnight.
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

    return NextResponse.json(enriched, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err) {
    console.error("Loans GET error:", err);
    return NextResponse.json({ error: "Failed to load loans" }, { status: 500 });
  }
}

async function _POST(req: NextRequest) {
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

    await invalidateCache(CACHE_KEYS.loans(email));

    return NextResponse.json({ success: true, loan });
  } catch (err) {
    console.error("Loans POST error:", err);
    return NextResponse.json({ error: "Failed to create loan" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/loans" });
export const POST = withTraceDock(_POST, { route: "/api/loans" });
