import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import AuditPackBinder from "@/src/features/books/AuditPackBinder";
import { loadAuditPackData, validateAuditDateRange } from "@/src/lib/services/auditPack";
import { buildAuditPackArtifacts, getDefaultIndianFyRange } from "@/src/utils/auditPack";

export const dynamic = "force-dynamic";

export default async function AuditPackPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress?.toLowerCase().trim();
  if (!email) {
    redirect("/");
  }

  const params = await searchParams;
  const defaults = getDefaultIndianFyRange();
  const rawFrom = (params.from || defaults.from).trim();
  const rawTo = (params.to || defaults.to).trim();
  const valid = validateAuditDateRange(rawFrom, rawTo) === null;
  const from = valid ? rawFrom : defaults.from;
  const to = valid ? rawTo : defaults.to;

  const input = await loadAuditPackData(email, from, to);
  const { summary } = buildAuditPackArtifacts(input);

  return <AuditPackBinder summary={summary} email={email} />;
}
