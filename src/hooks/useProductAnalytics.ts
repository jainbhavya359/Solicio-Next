'use client';
import { useEffect, useCallback, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { v4 as uuidv4 } from 'uuid';

export function useProductAnalytics() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const startTime = useRef(0);
  const sessionId = useRef<string | null>(null);
  const lastView = useRef<string | null>(null);
  const query = searchParams?.toString();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (!sessionStorage.getItem('solicio_session_id')) {
        sessionStorage.setItem('solicio_session_id', uuidv4());
      }
      sessionId.current = sessionStorage.getItem('solicio_session_id');
    }
  }, []);

  const capture = useCallback((eventName: string, metadata: Record<string, unknown> = {}) => {
    if (typeof window === 'undefined') return;

    const payload = {
      event_type: eventName,
      url: window.location.href,
      session_id: sessionId.current,
      ...metadata
    };
    
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/telemetry/event', JSON.stringify(payload));
      } else {
        fetch('/api/telemetry/event', {
          method: 'POST',
          body: JSON.stringify(payload),
          keepalive: true
        }).catch(() => {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const view = `${pathname}?${query ?? ""}`;
    if (lastView.current !== view) {
      lastView.current = view;
      startTime.current = Date.now();
      capture('page_view', { pathname, searchParams: query });
    }

    let exited = false;
    const recordExit = () => {
      if (exited) return;
      exited = true;
      const durationSec = Math.round((Date.now() - startTime.current) / 1000);
      if (durationSec > 0) {
        capture('page_exit', { pathname, duration_seconds: durationSec });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        recordExit();
      } else if (document.visibilityState === 'visible') {
        exited = false;
        startTime.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', recordExit);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', recordExit);
    };
  }, [pathname, query, capture]);

  return { capture };
}
