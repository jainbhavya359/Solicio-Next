import PrintableDocument, { type PrintableDocData } from "@/src/features/documents/PrintableDocument";
import connect from "@/src/dbConfig/dbConnection";
import { resolveAuthenticatedEmail } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { normalizePrintSettings } from "@/src/utils/printSettings";
import DocumentHeader from "@/src/components/ui/DocumentHeader";

export const dynamic = "force-dynamic";

export default async function BillPage(props: {
  params: Promise<{ voucherNo: string }>;
}) {
  const { voucherNo } = await props.params;
  const auth = await resolveAuthenticatedEmail();

  if (!auth?.email) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6 text-sm text-slate-600">
        Please sign in to view this purchase bill.
      </div>
    );
  }

  await connect();
  const [doc, profile] = await Promise.all([
    Document.findOne({
      email: auth.email,
      voucherNo,
      type: "Bill",
    }).lean(),
    CompanyProfile.findOne(
      { email: auth.email },
      { printSettings: 1 }
    ).lean(),
  ]);

  if (!doc) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6 text-sm text-slate-600">
        Purchase bill not found.
      </div>
    );
  }

  const serializedDoc = JSON.parse(JSON.stringify(doc)) as PrintableDocData;
  const printSettings = normalizePrintSettings(
    (profile as { printSettings?: Record<string, unknown> } | null)?.printSettings
  );

  return (
    <>
      <DocumentHeader />
      <div className="max-w-4xl mx-auto p-4 sm:p-8">
        <PrintableDocument type="Bill" doc={serializedDoc} printSettings={printSettings} />
      </div>
    </>
  );
}
