import { BadRequestError } from '@/domains/shared/errors';
import { apiHandler } from '@/domains/shared/http';
import { getNewNotificationsSince } from '@/domains/notifications';

// Poll interval in ms. Kept short enough for a responsive feel without hammering the DB.
const POLL_MS = 8_000;
// Close the stream after 5 min so load-balancers don't hold connections forever;
// the client reconnects automatically via EventSource's built-in retry.
const MAX_DURATION_MS = 5 * 60 * 1_000;

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/notifications/stream
 * Server-Sent Events (SSE) stream for real-time notification pushes.
 * Query param: `since` (ISO timestamp) — only events after this point are sent.
 */
export const GET = apiHandler({
  handler: async ({ request, actor }) => {
    const userId = actor!.userId;
    const url = new URL(request.url);
    const sinceParam = url.searchParams.get('since');
    let cursor = new Date();
    if (sinceParam) {
      const parsed = new Date(sinceParam);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestError('Query param "since" must be an ISO timestamp');
      }
      cursor = parsed;
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const started = Date.now();

        function send(event: string, data: unknown) {
          const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        }

        // Send a heartbeat immediately so the client knows the connection is open.
        send('ping', { ts: new Date().toISOString() });

        while (Date.now() - started < MAX_DURATION_MS) {
          await new Promise((resolve) => setTimeout(resolve, POLL_MS));

          // Stop if the client disconnected.
          if (request.signal.aborted) break;

          try {
            const items = await getNewNotificationsSince(userId, cursor);
            if (items.length > 0) {
              // Advance to the oldest returned item so capped pages do not skip older rows.
              cursor = items[items.length - 1]!.createdAt;
              send('notifications', items);
            } else {
              send('ping', { ts: new Date().toISOString() });
            }
          } catch {
            // DB hiccups are silent — the client retries via EventSource.
            send('ping', { ts: new Date().toISOString() });
          }
        }

        controller.close();
      },
      cancel() {
        // Client disconnected early — nothing to clean up.
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  },
});
