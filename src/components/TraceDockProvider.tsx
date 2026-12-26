"use client";
import { useEffect } from "react";
import { initTraceDock } from "@tracedock-dev/browser";

export function TraceDockProvider() {
    useEffect(() => {
        const key = process.env.NEXT_PUBLIC_TRACEDOCK_KEY;
        if (!key) return;
        const td = initTraceDock({
            key,
            endpoint: process.env.NEXT_PUBLIC_TRACEDOCK_ENDPOINT
        });
        return () => td.destroy();
    }, []);
    return null;
}