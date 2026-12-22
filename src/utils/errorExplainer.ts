export interface RawValidationIssue {
  code?: string;
  field?: string;
  message?: string;
}

export interface ExplainedIssue {
  code?: string;
  field?: string;
  title: string;
  explanation: string;
  suggestedFix: string;
  severity: "error" | "warning";
}

/**
 * Translates NIC e-Invoice validation codes into plain-English explanations
 * and step-by-step fixes pointing to the exact Solicio screen.
 */
export function explainNicIssue(issue: RawValidationIssue): ExplainedIssue {
  const code = (issue.code || "").trim();
  const field = (issue.field || "").trim();

  if (code === "2172") {
    if (field === "BuyerDtls.Pin") {
      return {
        code,
        field,
        title: "Buyer pincode is missing or invalid",
        explanation:
          "The GST e-Invoice portal requires a valid 6-digit Indian pincode for every domestic B2B buyer.",
        suggestedFix:
          "Go to Parties → Edit this customer and enter a valid 6-digit Pincode. For future invoices, expand 'More details' in the Sale form before saving.",
        severity: "error",
      };
    }
    if (field === "BuyerDtls.Addr1") {
      return {
        code,
        field,
        title: "Buyer street address is missing",
        explanation:
          "The government portal requires the buyer's billing address line 1 (at least 3 characters) on every e-Invoice.",
        suggestedFix:
          "Go to Parties → Edit this customer and add Address line 1, then create a new B2B sale invoice.",
        severity: "error",
      };
    }
    if (field === "BuyerDtls.Loc") {
      return {
        code,
        field,
        title: "Buyer city / location is missing",
        explanation:
          "The buyer's city or location name (at least 3 characters) is mandatory under NIC Schema v1.1.",
        suggestedFix:
          "Go to Parties → Edit this customer and enter the City name before creating the next B2B invoice.",
        severity: "error",
      };
    }
    if (field === "BuyerDtls.Pos") {
      return {
        code,
        field,
        title: "Place of supply / buyer state is missing",
        explanation:
          "Place of supply determines whether CGST+SGST or IGST applies and must be a valid 2-digit GST state code.",
        suggestedFix:
          "Select the buyer's State / Place of Supply in Parties or in the Invoice details strip of the Sale form.",
        severity: "error",
      };
    }
    if (field.startsWith("SellerDtls.")) {
      return {
        code,
        field,
        title: `Seller profile field incomplete (${field.replace("SellerDtls.", "")})`,
        explanation: issue.message || "Your business profile is missing a field required on official GST e-Invoices.",
        suggestedFix:
          "Go to Settings → Company & GST profile, fill in Legal Name, Address line 1, City, 6-digit Pincode, and State, then save.",
        severity: "error",
      };
    }
  }

  if (code === "2148") {
    return {
      code,
      field,
      title: "Missing or invalid HSN / SAC code",
      explanation:
        issue.message ||
        "Every line item on a GST e-Invoice must carry a valid 4, 6, or 8-digit HSN (goods) or SAC (services) code.",
      suggestedFix:
        "Go to Inventory → Edit this product and enter its HSN/SAC code (e.g., 851713 for smartphones, 998314 for IT services). You can also type it per line inside the Sale form.",
      severity: "error",
    };
  }

  if (code === "3028") {
    return {
      code,
      field,
      title: "Invalid Seller GSTIN",
      explanation:
        "Your business GSTIN is missing or failed the official 15-character checksum verification.",
      suggestedFix:
        "Go to Settings → Company & GST profile and double-check all 15 characters of your GSTIN from your GST certificate.",
      severity: "error",
    };
  }

  if (code === "3030") {
    return {
      code,
      field,
      title: "Invalid or missing Buyer GSTIN",
      explanation:
        "Domestic B2B and SEZ e-Invoices require the buyer's valid 15-character GSTIN (with passing checksum).",
      suggestedFix:
        "Update the buyer's GSTIN in Parties → Edit, or switch Supply Type to B2C if selling to an unregistered consumer.",
      severity: "error",
    };
  }

  if (code === "3029") {
    return {
      code,
      field,
      title: "Invoice number violates GST portal format",
      explanation:
        "GST e-Invoice document numbers must be 1–16 characters using only A–Z, 0–9, '/', or '-' and cannot start with a symbol.",
      suggestedFix:
        "Shorten the invoice number format to 16 characters or fewer (for example, SL/26-27/0001) before generating the IRN.",
      severity: "error",
    };
  }

  if (code === "2150") {
    return {
      code,
      field,
      title: "Duplicate IRN",
      explanation: "An IRN already exists (or was previously cancelled) for this invoice number.",
      suggestedFix:
        "If already generated, use the existing IRN. If previously cancelled, issue a new invoice with a new document number.",
      severity: "warning",
    };
  }

  if (code === "2176") {
    return {
      code,
      field,
      title: "Invoice total reconciliation mismatch",
      explanation:
        issue.message || "The grand total does not equal the sum of taxable amounts, taxes, other charges, and round-off.",
      suggestedFix:
        "Verify line discounts, GST rates, and round-off. Re-create the invoice using Solicio's multi-item Sale builder so totals reconcile to the paisa.",
      severity: "error",
    };
  }

  if (code === "2270") {
    return {
      code,
      field,
      title: "24-hour IRN cancellation window expired",
      explanation:
        "The GST IRP portal only allows cancelling an IRN within 24 hours of its acknowledgement timestamp.",
      suggestedFix:
        "Instead of cancelling this invoice, record a Credit Note (CRN) linked to the original invoice in your accounting books.",
      severity: "warning",
    };
  }

  if (code === "3014") {
    return {
      code,
      field,
      title: "Supply type not eligible for e-Invoice",
      explanation:
        issue.message || "e-Invoicing only applies to B2B, SEZ, Export, and Deemed Export invoices—not regular B2C sales.",
      suggestedFix:
        "No IRN is needed for B2C retail sales. If this is a registered business buyer, switch Supply Type to B2B and add their GSTIN.",
      severity: "warning",
    };
  }

  return {
    code: code || undefined,
    field: field || undefined,
    title: field ? `Validation issue on ${field}` : "Validation issue",
    explanation: issue.message || "A required field did not pass validation.",
    suggestedFix:
      "Review the highlighted field in Settings (seller), Parties (buyer), or Inventory (product HSN/UQC) and try again with a new invoice.",
    severity: "error",
  };
}

/**
 * Translates any API/HTTP/runtime error message into a clear, user-friendly explanation
 * with a concrete next step.
 */
export function explainApiError({
  message,
  status,
  errorCode,
  context,
}: {
  message?: string;
  status?: number;
  errorCode?: string;
  context?: string;
}): ExplainedIssue {
  const cleanMsg = (message || "").trim();
  const lower = cleanMsg.toLowerCase();

  if (errorCode === "2270" || lower.includes("24 hours")) {
    return explainNicIssue({ code: "2270", message: cleanMsg });
  }
  if (errorCode === "2150" || lower.includes("already been reversed") || lower.includes("duplicate")) {
    return {
      code: errorCode,
      title: "Duplicate or already processed request",
      explanation: cleanMsg || "This record or transaction has already been submitted.",
      suggestedFix:
        "Refresh the page to check the latest saved record in Ledger or Books before submitting again so you don't create duplicates.",
      severity: "warning",
    };
  }
  if (status === 401 || lower.includes("unauthorized") || lower.includes("sign in")) {
    return {
      code: "401",
      title: "Session expired or not signed in",
      explanation: "Your login session could not be verified by the server.",
      suggestedFix: "Refresh the page or sign out and sign back in, then retry the action.",
      severity: "error",
    };
  }
  if (status === 403 || lower.includes("forbidden")) {
    return {
      code: "403",
      title: "Access denied",
      explanation: "You don't have permission to access or modify this business record.",
      suggestedFix: "Make sure you are signed into the correct business account.",
      severity: "error",
    };
  }
  if (lower.includes("insufficient") && lower.includes("stock")) {
    return {
      code: status ? String(status) : undefined,
      title: "Insufficient stock available",
      explanation: cleanMsg,
      suggestedFix:
        "Lower the sale quantity, or record a Purchase first in Inventory to add stock layers for this product (or its bundle ingredients).",
      severity: "error",
    };
  }
  if (lower.includes("unit locked")) {
    return {
      code: "409",
      title: "Product unit cannot be changed",
      explanation: cleanMsg,
      suggestedFix:
        "Keep the original unit for this product to preserve ledger consistency, or create a separate product with the new unit.",
      severity: "error",
    };
  }
  if (lower.includes("zero quantity")) {
    return {
      code: "400",
      title: "Product still has stock on hand",
      explanation: cleanMsg,
      suggestedFix:
        "Sell or write off the remaining quantity so stock reaches 0 before removing the product.",
      severity: "error",
    };
  }
  if (lower.includes("gstin")) {
    return {
      code: status ? String(status) : undefined,
      title: "Invalid GSTIN",
      explanation: cleanMsg,
      suggestedFix:
        "Double-check all 15 characters of the GSTIN (first 2 digits must match the state code, and the last character is a checksum digit).",
      severity: "error",
    };
  }
  if (lower.includes("network error") || lower.includes("failed to fetch") || status === 0) {
    return {
      title: "Network connection issue",
      explanation: "Could not reach the Solicio server to complete this request.",
      suggestedFix:
        "Check your internet connection (and confirm the dev server is running if on localhost), then retry.",
      severity: "error",
    };
  }
  if (status && status >= 500) {
    return {
      code: String(status),
      title: `Unexpected server error${context ? ` during ${context}` : ""}`,
      explanation: cleanMsg || "The server encountered an unexpected problem while processing your request.",
      suggestedFix:
        "Wait a moment and retry. No partial financial entry is committed when a transaction fails. If it repeats, check server logs or copy these details for debugging.",
      severity: "error",
    };
  }

  return {
    code: errorCode || (status ? String(status) : undefined),
    title: context ? `Could not complete ${context}` : "Action could not be completed",
    explanation: cleanMsg || "An unexpected result was returned.",
    suggestedFix:
      "Review the values you entered (required fields, valid numbers, GSTIN/HSN format) and try again.",
    severity: "error",
  };
}
