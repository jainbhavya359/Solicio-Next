import { useEffect, useState } from "react";
import { fetchInsight } from "@/src/lib/api/businessInsights";

export type InsightResult<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: T };

export function useInsightQuery<T>(path: string, email: string, revision: number): InsightResult<T> {
  const key = JSON.stringify([path, email, revision]);
  const [result, setResult] = useState<{ key: string; value: InsightResult<T> }>();

  useEffect(() => {
    const request = new AbortController();
    fetchInsight<T>(path, email, request.signal).then(
      (data) => {
        if (!request.signal.aborted) setResult({ key, value: { status: "ready", data } });
      },
      () => {
        if (!request.signal.aborted) setResult({ key, value: { status: "error" } });
      },
    );

    return () => request.abort();
  }, [email, key, path]);

  return result?.key === key ? result.value : { status: "loading" };
}
