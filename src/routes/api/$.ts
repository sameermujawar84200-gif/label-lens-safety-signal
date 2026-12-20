import { createFileRoute } from "@tanstack/react-router";

// Serves the app's own /api/* calls: label scanning, ingredient analysis, chat,
// speech, and Open Food Facts lookups.
async function forward(request: Request): Promise<Response> {
  const { handleApiRequest } = await import("@/lib/server/labelsense-api.server");
  return handleApiRequest(request);
}

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      GET: ({ request }) => forward(request),
      POST: ({ request }) => forward(request),
    },
  },
});
