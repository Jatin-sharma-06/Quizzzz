"use client";

import { useEffect, useRef, useState } from "react";
import type { ClientOptions, PubSubClient } from "@ably/pubsub-device"; // types only: erased at build time, so Ably is never bundled

type Handlers = Record<string, (data: any) => void>; // eslint-disable-line @typescript-eslint/no-explicit-any
type AblyGlobal = { createClient: (opts: ClientOptions) => PubSubClient };

let loader: Promise<AblyGlobal> | undefined;

/**
 * Loads Ably's prebuilt v3 browser bundle (global `AblyPubSub`) from /vendor (copied by scripts/copy-ably.mjs). Importing the npm
 * package instead breaks under Next's compiler, so it is deliberately loaded as a plain script.
 */
function loadAbly(): Promise<AblyGlobal> {
  const w = window as unknown as { AblyPubSub?: AblyGlobal };
  if (w.AblyPubSub) return Promise.resolve(w.AblyPubSub);
  return (loader ??= new Promise<AblyGlobal>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/vendor/ably-pubsub-device-v3.min.js";
    s.async = true;
    s.onload = () => (w.AblyPubSub ? resolve(w.AblyPubSub) : reject(new Error("Ably failed to load")));
    s.onerror = () => {
      loader = undefined;
      reject(new Error("Ably script failed to load"));
    };
    document.head.appendChild(s);
  }));
}

/**
 * Subscribes to a session's public channel. Auth is a server-issued token (role decided server-side).
 * Participants get subscribe + presence only; nobody can publish from the browser.
 */
export function useSessionChannel(sessionId: string, handlers: Handlers, opts: { enterPresence?: boolean } = {}) {
  const ref = useRef(handlers);
  ref.current = handlers;
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(0);
  const enter = !!opts.enterPresence;

  useEffect(() => {
    let cancelled = false;
    let client: PubSubClient | undefined;

    loadAbly()
      .then((Ably) => {
        if (cancelled) return;
        client = Ably.createClient({ authUrl: `/api/ably-token?sessionId=${sessionId}`, authMethod: "GET" });
        const channel = client.channels.get(`quiz:${sessionId}:public`);

        client.connection.on((s) => setConnected(s.current === "connected"));

        const refreshPresence = async () => {
          try {
            setOnline((await channel.presence.get()).length);
          } catch {
            /* presence is a nicety; ignore transient errors */
          }
        };

        // These return promises that REJECT with "Connection closed" when the component unmounts mid-attach
        // (React dev double-mount). That is expected, so swallow it instead of surfacing an unhandled rejection.
        const ignore = () => undefined;
        channel.subscribe((msg) => ref.current[msg.name ?? ""]?.(msg.data)).catch(ignore);
        channel.presence.subscribe(refreshPresence).catch(ignore);
        if (enter) channel.presence.enter({}).catch(() => undefined);
        refreshPresence();
      })
      .catch((err) => console.error("[realtime]", err));

    return () => {
      cancelled = true;
      try {
        client?.close();
      } catch {
        /* already closed */
      }
    };
  }, [sessionId, enter]);

  return { connected, online };
}
