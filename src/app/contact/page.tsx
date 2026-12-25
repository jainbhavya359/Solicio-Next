import type { Metadata } from "next";
import Contact, { type FaqItem } from "@/src/components/Contact";

export const metadata: Metadata = {
  title: "Contact & FAQs | Solicio",
  description:
    "Get in touch with Solicio for questions, feedback, or suggestions, and browse frequently asked questions about books, GST, and inventory.",
};

export default async function ContactPage() {
  let faqs: FaqItem[] = [];
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;

  if (backendUrl) {
    try {
      const res = await fetch(`${backendUrl.replace(/\/$/, "")}/api/questions`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          faqs = data;
        }
      }
    } catch {
      // Fallback FAQs are displayed inside Contact when the external FAQ API is unavailable.
    }
  }

  return <Contact faqs={faqs} />;
}
