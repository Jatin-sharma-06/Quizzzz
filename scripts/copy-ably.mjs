// Copies Ably's prebuilt browser bundle (@ably/pubsub-device, global `AblyPubSub`) to public/vendor.
// Bundling it through Next's compiler breaks (it rewrites a `super` arrow function into invalid code),
// so it is served as a plain static script. The file name is versioned to defeat browser caches.
import { copyFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
mkdirSync("public/vendor", { recursive: true });
for (const f of readdirSync("public/vendor")) if (f.startsWith("ably")) unlinkSync(`public/vendor/${f}`);
copyFileSync("node_modules/@ably/pubsub-device/dist/cdn/ably.min.js", "public/vendor/ably-pubsub-device-v3.min.js");
console.log("copied Ably device bundle to public/vendor");
