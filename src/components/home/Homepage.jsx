import { ComparisonSection } from "./ComparisonSection";
import { CTASection } from "./CTASection";
import { FeaturesSection } from "./FeaturesSection";
import HeroSection from "./HeroSection";
import { HowItWorksSection } from "./HowItWorksSection";
import { InsightsSection } from "./InsightsSection";
import { PricingSection } from "./PricingSection";
import { ProblemsSection } from "./ProblemSection";

export default function HomePage() {
  return (
    <main id="home-main" tabIndex={-1}>
      <HeroSection />
      <ProblemsSection />
      <FeaturesSection />
      <HowItWorksSection />
      <InsightsSection />
      <ComparisonSection />
      <PricingSection />
      <CTASection />
    </main>
  );
}
