import { describe, expect, it } from "vitest";
import { explainApiError, explainNicIssue } from "@/src/utils/errorExplainer";

describe("Error explainer & suggested fixes", () => {
  it("explains buyer and seller NIC 2172 fields with specific navigation steps", () => {
    const buyerPin = explainNicIssue({ code: "2172", field: "BuyerDtls.Pin" });
    expect(buyerPin.title).toContain("pincode");
    expect(buyerPin.suggestedFix).toContain("Parties");

    const sellerAddr = explainNicIssue({ code: "2172", field: "SellerDtls.Addr1" });
    expect(sellerAddr.suggestedFix).toContain("Settings");
  });

  it("explains HSN (2148), GSTIN (3028/3030), DocNo (3029), and 24h cancel (2270)", () => {
    expect(explainNicIssue({ code: "2148", field: "ItemList[0].HsnCd" }).suggestedFix).toContain("Inventory");
    expect(explainNicIssue({ code: "3028", field: "SellerDtls.Gstin" }).suggestedFix).toContain("Settings");
    expect(explainNicIssue({ code: "3030", field: "BuyerDtls.Gstin" }).suggestedFix).toContain("B2C");
    expect(explainNicIssue({ code: "3029", field: "DocDtls.No" }).explanation).toContain("16 characters");
    expect(explainNicIssue({ code: "2270" }).suggestedFix).toContain("Credit Note");
  });

  it("maps HTTP and domain errors into plain-English fixes", () => {
    expect(explainApiError({ status: 401 }).title).toContain("Session expired");
    expect(explainApiError({ message: "Insufficient ingredient stock for bundle" }).suggestedFix).toContain("Purchase");
    expect(explainApiError({ message: "Unit locked. Product already exists" }).title).toContain("unit");
    expect(explainApiError({ message: "Only products with zero quantity can be removed" }).suggestedFix).toContain("0");
    expect(explainApiError({ status: 500, context: "saving invoice" }).explanation).toContain("unexpected");
  });
});
