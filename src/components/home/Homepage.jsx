import { ComparisonSection } from "./ComparisonSection";
import { CTASection } from "./CTASection";
import { FeatureSlideshowSection } from "./FeatureSlideshowSection";
import { FeaturesSection } from "./FeaturesSection";
import { GstBooksShowcase } from "./GstBooksShowcase";
import HeroSection from "./HeroSection";
import { HowItWorksSection } from "./HowItWorksSection";
import { InsightsSection } from "./InsightsSection";
import { ProblemsSection } from "./ProblemSection";

export default function HomePage() {
  return (
    <main id="home-main" tabIndex={-1}>
      <HeroSection />
      <ProblemsSection />
      <FeaturesSection />
      <GstBooksShowcase />
      <HowItWorksSection />
      <InsightsSection />
      <ComparisonSection />
      <FeatureSlideshowSection />
      <CTASection />
    </main>
  );
}
