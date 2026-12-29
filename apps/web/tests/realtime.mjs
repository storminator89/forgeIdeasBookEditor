import { WebSocketServer } from "ws";

// Offline Realtime fixture for the production bundle and screenshot tour.
// Send two ordered PCM chunks for each text-only session, never live audio.
export function attachRealtime(server, { silent = false, beforeAudio } = {}) {
  const realtime = new WebSocketServer({ server, path: "/v1/realtime" });
  const calls = [];
  realtime.on("connection", (peer, req) => {
    const call = { auth: req.headers.authorization, url: req.url, events: [] };
    calls.push(call);
    const send = (data) => peer.send(JSON.stringify(data));
    send({ type: "session.created", session: { type: "realtime" } });
    peer.on("message", async (raw) => {
      const event = JSON.parse(raw.toString());
      call.events.push(event);
      if (event.type === "session.update") {
        send({ type: "session.updated", session: event.session });
        return;
      }
      const text = event.response.input[0].content[0].text;
      if (beforeAudio) await beforeAudio(text);
      if (peer.readyState !== 1) return;
      if (text === "unsent") return;
      if (text === "error") {
        send({ type: "error", error: { code: "rate_limit_exceeded" } });
        return;
      }
      if (text !== "empty") {
        for (const index of [1, 2]) {
          const audio = silent
            ? Buffer.alloc(24000)
            : Buffer.alloc(text === "odd" && index === 2 ? 11 : 10, index);
          send({ type: "response.output_audio.delta", delta: audio.toString("base64") });
        }
      }
      if (text === "disconnect") return peer.close();
      send({
        type: "response.output_audio_transcript.done",
        transcript: text.replace("Zwei Stunden", "Drei Stunden"),
      });
      send({
        type: "response.done",
        response: { status: text === "partial" ? "incomplete" : "completed" },
      });
    });
  });
  return {
    calls,
    active: () => realtime.clients.size,
    close() {
      for (const peer of realtime.clients) peer.terminate();
      realtime.close();
    },
  };
}
