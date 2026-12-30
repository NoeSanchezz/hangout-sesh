import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi open the dev server at this computer's address.
const lan = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((n) => n.family === "IPv4" && !n.internal).map((n) => n.address));

const config: NextConfig = { allowedDevOrigins: lan, devIndicators: false,
  async headers() {
    // Invite codes are in the address, so never tell other sites which page a tap came from.
    return [{ source: "/:path*", headers: [{ key: "Referrer-Policy", value: "same-origin" }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" }] }];
  },
  turbopack: { root: import.meta.dirname } };
export default config;
