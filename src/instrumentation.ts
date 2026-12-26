import { connectTraceDock } from "@tracedock-dev/nextjs";

export const register = connectTraceDock({
    key: process.env.TRACEDOCK_KEY!,
    endpoint: process.env.TRACEDOCK_ENDPOINT,
    service: "solicio"
});

// Optional (Next.js 15+): capture unhandled server/render errors automatically
export { onRequestError } from "@tracedock-dev/nextjs";