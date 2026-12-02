'use client';
import { Suspense } from 'react';
import { useProductAnalytics } from '@/src/hooks/useProductAnalytics';

function AnalyticsTrackerInner() {
  useProductAnalytics();
  return null;
}

export default function AnalyticsTracker() {
  return (
    <Suspense fallback={null}>
      <AnalyticsTrackerInner />
    </Suspense>
  );
}
