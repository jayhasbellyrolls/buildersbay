import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteConfig } from "@/siteConfig";

export const alt = `${siteConfig.name} — ${siteConfig.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const icon = `data:image/png;base64,${readFileSync(join(process.cwd(), "public/buildersbay_icon.png"), "base64")}`;

// ImageResponse can't read the CSS variables, so these repeat the theme colors in globals.css.
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          backgroundColor: "#09090b",
          backgroundImage: "linear-gradient(135deg, #1e1b4b 0%, #09090b 55%)",
          color: "#fafafa",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} alt="" width={88} height={88} style={{ borderRadius: 18 }} />
          <div style={{ display: "flex", fontSize: 48 }}>{siteConfig.name}</div>
        </div>
        <div style={{ display: "flex", maxWidth: 980, fontSize: 68, lineHeight: 1.15, letterSpacing: -1.5 }}>
          {siteConfig.tagline}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "2px solid #27272a",
            paddingTop: 28,
            fontSize: 30,
          }}
        >
          <div style={{ display: "flex", color: "#818cf8" }}>{siteConfig.domain}</div>
          <div style={{ display: "flex", color: "#a1a1aa" }}>Software directory for indie builders</div>
        </div>
      </div>
    ),
    size,
  );
}
