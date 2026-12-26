/**
 * A small, website-like preview of one page design: top bar, banner in the
 * design's own colours and a few content blocks. Drawn with plain boxes
 * (no images), so it stays light on phones. No hooks: safe anywhere.
 */
import type { CSSProperties, ReactNode } from "react";
import type { ShopThemeDef } from "@/lib/shop-themes";

const NAME_HI = "नमूना मेडिकल";
const NAME_EN = "Sample Medical";

function Line({ w, c, h = 4, r = 99, style }: { w: string; c: string; h?: number; r?: number; style?: CSSProperties }) {
  return <span style={{ display: "block", width: w, height: h, borderRadius: r, background: c, ...style }} />;
}

function Tiles({ border, fill, accent, radius = 6 }: { border: string; fill: string; accent: string; radius?: number }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ background: fill, border: `1px solid ${border}`, borderRadius: radius, padding: 5, display: "flex", gap: 4, alignItems: "center" }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: i === 0 ? accent : border, flexShrink: 0 }} />
          <Line w="70%" c={border} h={3} />
        </div>
      ))}
    </div>
  );
}

function Frame({
  bg,
  bar,
  children,
}: {
  bg: string;
  bar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div style={{ background: bg, height: "100%", display: "flex", flexDirection: "column" }} aria-hidden>
      {bar}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6, padding: 7, minHeight: 0 }}>{children}</div>
    </div>
  );
}

function TopBar({ bg, text, logo, cta, border, serif, name = NAME_HI }: { bg: string; text: string; logo: string; cta: string; border: string; serif?: boolean; name?: string }) {
  return (
    <div style={{ background: bg, borderBottom: `1px solid ${border}`, padding: "5px 7px", display: "flex", alignItems: "center", gap: 5 }}>
      <span style={{ width: 11, height: 11, borderRadius: 4, background: logo, flexShrink: 0 }} />
      <span style={{ fontSize: 7, fontWeight: 800, color: text, whiteSpace: "nowrap", fontFamily: serif ? "Georgia, serif" : undefined }}>{name}</span>
      <span style={{ flex: 1 }} />
      <Line w="14px" c={border} h={3} />
      <Line w="14px" c={border} h={3} />
      <span style={{ width: 22, height: 7, borderRadius: 99, background: cta }} />
    </div>
  );
}

export function TemplateMiniSite({ theme, lang = "hi" }: { theme: ShopThemeDef; lang?: "hi" | "en" }) {
  const [primary, accent, soft] = theme.swatches;
  const name = lang === "en" ? NAME_EN : NAME_HI;

  switch (theme.hero) {
    case "clinic":
      return (
        <Frame bg="#F8FAFC" bar={<TopBar bg="#fff" text="#0F172A" logo={primary} cta={primary} border="#E2E8F0" name={name} />}>
          <div style={{ background: primary, borderRadius: 4, padding: "8px 8px 16px", color: "#fff" }}>
            <div style={{ fontSize: 8, fontWeight: 800 }}>{name}</div>
            <Line w="45%" c="rgba(255,255,255,.5)" h={3} style={{ marginTop: 4 }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4, marginTop: -14, padding: "0 6px" }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} style={{ height: 16, borderRadius: 3, background: i === 0 ? accent : "#fff", border: "1px solid #E0F2FE", boxShadow: "0 1px 2px rgba(0,0,0,.06)" }} />
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 5, flex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {[0, 1].map((i) => (
                <div key={i} style={{ background: "#fff", border: "1px solid #E0F2FE", borderRadius: 3, padding: 4 }}>
                  <Line w="80%" c="#CBD5E1" h={3} />
                </div>
              ))}
            </div>
            <div style={{ background: soft, borderRadius: 3, border: "1px solid #E0F2FE" }} />
          </div>
        </Frame>
      );
    case "trust":
      return (
        <Frame bg={soft} bar={<TopBar bg={primary} text="#fff" logo={accent} cta={accent} border="rgba(255,255,255,.15)" serif name={name} />}>
          <div style={{ background: primary, borderRadius: 4, padding: 9, color: "#fff", textAlign: "center", position: "relative", overflow: "hidden" }}>
            <span style={{ position: "absolute", right: -10, top: -10, width: 34, height: 34, borderRadius: 99, background: `${accent}44` }} />
            <div style={{ fontSize: 9, fontFamily: "Georgia, serif", fontWeight: 700 }}>{name}</div>
            <Line w="30px" c={accent} h={1.5} style={{ margin: "4px auto" }} />
            <span style={{ display: "inline-block", width: 32, height: 8, borderRadius: 2, background: accent }} />
          </div>
          <Tiles border="#E7E1D3" fill="#fff" accent={accent} radius={2} />
          <div style={{ background: "#fff", border: "1px solid #E7E1D3", borderRadius: 2, flex: 1, padding: 5 }}>
            <Line w="40%" c={primary} h={3} />
            <Line w="60%" c={accent} h={1} style={{ marginTop: 4 }} />
          </div>
        </Frame>
      );
    case "minimal":
      return (
        <Frame bg="#fff" bar={<TopBar bg="#fff" text={primary} logo={primary} cta={primary} border="#F1F5F9" name={name} />}>
          <div style={{ textAlign: "center", padding: "6px 0 2px" }}>
            <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: 99, background: primary }} />
            <div style={{ fontSize: 10, fontWeight: 900, color: primary, marginTop: 3 }}>{name}</div>
            <div style={{ display: "flex", gap: 4, justifyContent: "center", marginTop: 4 }}>
              <span style={{ width: 26, height: 8, borderRadius: 99, background: primary }} />
              <span style={{ width: 26, height: 8, borderRadius: 99, border: "1px solid #CBD5E1" }} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, padding: "0 6px" }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 3 }}>
                <Line w="45%" c="#94A3B8" h={3} />
                <Line w="12%" c={accent} h={3} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "night":
      return (
        <Frame bg={primary} bar={<TopBar bg="#0F172A" text="#fff" logo={accent} cta={accent} border="#1E2A44" name={name} />}>
          <div style={{ background: "#111A2E", border: "1px solid #1E2A44", borderRadius: 5, padding: 6, display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: 99, background: accent }} />
            <span style={{ fontSize: 7, fontWeight: 800, color: "#fff" }}>{name}</span>
            <span style={{ flex: 1 }} />
            <Line w="22%" c={`${accent}AA`} h={3} />
          </div>
          <span style={{ display: "block", height: 14, borderRadius: 5, background: accent }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <span style={{ height: 9, borderRadius: 4, background: "#1A2540" }} />
            <span style={{ height: 9, borderRadius: 4, background: soft }} />
          </div>
          <Tiles border="#1E2A44" fill="#111A2E" accent={accent} radius={4} />
        </Frame>
      );
    case "herbal":
      return (
        <Frame bg={soft} bar={<TopBar bg="#FFFCF3" text={primary} logo={primary} cta={accent} border="#E4D9BE" name={name} />}>
          <div style={{ background: `linear-gradient(180deg, ${primary}, #24402A)`, borderRadius: "40px 40px 6px 6px", padding: "12px 8px 7px", textAlign: "center", color: "#FFF8E6" }}>
            <div style={{ fontSize: 8, fontWeight: 800 }}>{name}</div>
            <span style={{ display: "inline-block", width: 28, height: 7, borderRadius: 99, background: accent, marginTop: 4 }} />
          </div>
          {[0, 1].map((r) => (
            <div key={r} style={{ position: "relative", paddingBottom: 3 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, padding: "0 2px" }}>
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{ height: 11, borderRadius: "3px 3px 0 0", background: "#FFFCF3", border: "1px solid #E4D9BE" }} />
                ))}
              </div>
              <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2, background: "#8C6239" }} />
            </div>
          ))}
        </Frame>
      );
    case "pulse":
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#1E1B4B" logo={primary} cta={accent} border="#E0E7FF" name={name} />}>
          <div style={{ background: `linear-gradient(135deg, ${primary}, #7C3AED, ${accent})`, borderRadius: 10, padding: 7 }}>
            <div style={{ background: "rgba(255,255,255,.2)", border: "1px solid rgba(255,255,255,.4)", borderRadius: 7, padding: 6 }}>
              <div style={{ fontSize: 8, fontWeight: 800, color: "#fff" }}>{name}</div>
              <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                <span style={{ width: 28, height: 7, borderRadius: 99, background: "#fff" }} />
                <span style={{ width: 22, height: 7, borderRadius: 99, background: "rgba(255,255,255,.35)" }} />
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 5, overflow: "hidden" }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ width: 34, flexShrink: 0, borderRadius: 7, background: "#fff", border: "1px solid #E0E7FF", overflow: "hidden" }}>
                <span style={{ display: "block", height: 14, background: i % 2 ? accent : primary }} />
                <Line w="70%" c="#C7D2FE" h={3} style={{ margin: 4 }} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "rx":
      return (
        <Frame
          bg={soft}
          bar={<TopBar bg="#fff" text={primary} logo={accent} cta={primary} border="#E5E7EB" serif name={name} />}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 5 }}>
            <span style={{ fontSize: 16, lineHeight: 1, fontWeight: 800, color: accent }}>℞</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 9, fontFamily: "Georgia, serif", fontWeight: 700, color: primary }}>{name}</div>
              <span style={{ display: "block", borderTop: `2px solid ${primary}`, borderBottom: `1px solid ${primary}`, height: 3, marginTop: 3 }} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, borderBottom: "1px dashed #C9C1AA", paddingBottom: 2 }}>
                <span style={{ fontSize: 6, fontWeight: 800, color: accent }}>{i}.</span>
                <Line w="75%" c={`${primary}99`} h={3} />
              </div>
            ))}
          </div>
          <span style={{ alignSelf: "flex-end", transform: "rotate(-6deg)", border: `1px solid ${accent}`, color: accent, borderRadius: 3, fontSize: 6, fontWeight: 900, padding: "0 4px" }}>✓</span>
        </Frame>
      );
    case "bento":
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#1E1B4B" logo={primary} cta={primary} border="#EDE9FE" name={name} />}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 4, flex: 1 }}>
            <div style={{ gridRow: "span 2", background: primary, borderRadius: 9, padding: 6, color: "#fff", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
              <div style={{ fontSize: 8, fontWeight: 900 }}>{name}</div>
            </div>
            <span style={{ background: "#A7F3D0", borderRadius: 9 }} />
            <span style={{ background: accent, borderRadius: 9 }} />
            <span style={{ background: "#1E1B4B", borderRadius: 9 }} />
            <span style={{ background: "#fff", border: "1px solid #EDE9FE", borderRadius: 9 }} />
          </div>
          <span style={{ display: "block", height: 12, borderRadius: 9, background: "#FCE7F3" }} />
        </Frame>
      );
    case "editorial":
      return (
        <Frame bg={soft} bar={<TopBar bg={primary} text={soft} logo={accent} cta={accent} border="rgba(255,255,255,.15)" serif name={name} />}>
          <div style={{ background: primary, padding: 8, color: soft }}>
            <Line w="100%" c="rgba(255,255,255,.25)" h={1} />
            <div style={{ fontSize: 11, lineHeight: 1.1, fontFamily: "Georgia, serif", fontWeight: 700, marginTop: 4 }}>{name}</div>
            <Line w="22px" c={accent} h={2} r={0} style={{ marginTop: 4 }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {["01", "02", "03", "04"].map((n) => (
              <div key={n} style={{ display: "flex", alignItems: "center", gap: 3, borderBottom: "1px solid #E7E0D4", paddingBottom: 2 }}>
                <span style={{ fontSize: 6, fontWeight: 800, color: accent }}>{n}</span>
                <Line w="70%" c={`${primary}99`} h={3} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "saffron":
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#431407" logo={primary} cta={primary} border="#FED7AA" name={name} />}>
          <div style={{ borderRadius: 6, overflow: "hidden", border: "1px solid #FED7AA" }}>
            <div style={{ background: `repeating-linear-gradient(135deg, rgba(255,255,255,.1) 0 7px, transparent 7px 14px), ${primary}`, padding: 8, color: "#fff" }}>
              <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: -0.2 }}>{name}</div>
              <Line w="45%" c="rgba(255,255,255,.55)" h={3} style={{ marginTop: 4 }} />
            </div>
            <span style={{ display: "block", height: 4, background: `repeating-linear-gradient(90deg, ${accent} 0 9px, ${primary} 9px 18px)` }} />
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <span style={{ width: 30, height: 9, borderRadius: 4, background: primary }} />
            <span style={{ width: 26, height: 9, borderRadius: 4, background: "#fff", border: "1px solid #FED7AA" }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, flex: 1 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ background: "#fff", border: "1px solid #FFEDD5", borderRadius: 6, padding: 4 }}>
                <Line w="60%" c="#FDBA74" h={3} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "split":
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#134E4A" logo={primary} cta={primary} border="#CCFBF1" name={name} />}>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", borderRadius: 10, overflow: "hidden", border: "1px solid #CCFBF1", background: "#fff" }}>
            <div style={{ padding: 7, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 8, fontWeight: 800, color: "#134E4A" }}>{name}</div>
              <Line w="80%" c="#CBD5E1" h={3} />
              <span style={{ width: 30, height: 8, borderRadius: 99, background: primary }} />
            </div>
            <div style={{ background: `linear-gradient(135deg, ${primary}, #0D9488)`, padding: 6, display: "flex", flexDirection: "column", gap: 4 }}>
              <Line w="60%" c="rgba(255,255,255,.8)" h={3} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 3 }}>
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{ height: 10, borderRadius: 4, background: "rgba(255,255,255,.22)" }} />
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
            {[0, 1].map((i) => (
              <div key={i} style={{ background: "#fff", border: "1px solid #CCFBF1", borderRadius: 8, padding: 4, display: "flex", gap: 4, alignItems: "center" }}>
                <span style={{ width: 9, height: 9, borderRadius: 99, background: accent }} />
                <Line w="60%" c="#CBD5E1" h={3} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "maroon":
      return (
        <Frame bg={soft} bar={<TopBar bg={primary} text={soft} logo={accent} cta={accent} border="rgba(255,255,255,.15)" serif name={name} />}>
          <div style={{ background: primary, borderRadius: 4, padding: 3 }}>
            <div style={{ border: `1.5px solid ${accent}`, background: soft, borderRadius: 3, padding: "7px 6px", textAlign: "center" }}>
              <div style={{ fontSize: 9, fontFamily: "Georgia, serif", fontWeight: 700, color: primary }}>{name}</div>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 3, marginTop: 4 }}>
                <span style={{ width: 14, height: 1, background: accent }} />
                <span style={{ width: 4, height: 4, background: accent, transform: "rotate(45deg)" }} />
                <span style={{ width: 14, height: 1, background: accent }} />
              </div>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4, flex: 1 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} style={{ background: "#fff", border: "1px solid #EADBC8", borderRadius: 3 }} />
            ))}
          </div>
        </Frame>
      );
    case "slate":
      return (
        <Frame bg={soft} bar={<TopBar bg={primary} text="#fff" logo={accent} cta={accent} border="#334155" name={name} />}>
          <div style={{ borderRadius: 3, overflow: "hidden", border: "1px solid #CBD5E1" }}>
            <div style={{ background: primary, padding: 7, color: "#fff" }}>
              <div style={{ fontSize: 9, fontWeight: 900 }}>{name}</div>
              <Line w="40%" c={accent} h={2} style={{ marginTop: 3 }} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", background: "#334155" }}>
              {[0, 1, 2].map((i) => (
                <div key={i} style={{ padding: "4px 5px", borderRight: i < 2 ? "1px solid #475569" : undefined }}>
                  <Line w="50%" c="#7DD3FC" h={4} r={2} />
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, flex: 1 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ background: "#fff", border: "1px solid #E2E8F0", padding: 3, display: "flex", gap: 4, alignItems: "center" }}>
                <span style={{ width: 8, height: 8, background: "#E2E8F0" }} />
                <Line w="60%" c="#CBD5E1" h={3} />
              </div>
            ))}
          </div>
        </Frame>
      );
    case "token":
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#2E1065" logo={primary} cta={primary} border="#EDE9FE" name={name} />}>
          <div style={{ position: "relative", background: primary, borderRadius: 10, padding: 7, color: "#fff", overflow: "hidden" }}>
            <span style={{ position: "absolute", left: -5, top: "50%", width: 10, height: 10, borderRadius: 99, background: soft, transform: "translateY(-50%)" }} />
            <span style={{ position: "absolute", right: -5, top: "50%", width: 10, height: 10, borderRadius: 99, background: soft, transform: "translateY(-50%)" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ fontSize: 8, fontWeight: 900 }}>{name}</div>
              <span style={{ transform: "rotate(-8deg)", border: `1.5px solid ${accent}`, color: accent, borderRadius: 3, fontSize: 5, fontWeight: 900, padding: "0 2px" }}>OPEN</span>
            </div>
            <span style={{ display: "block", borderTop: "1px dashed rgba(255,255,255,.4)", margin: "5px 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 4 }}>
              {[0, 1, 2].map((i) => (
                <Line key={i} w="70%" c="rgba(255,255,255,.4)" h={3} />
              ))}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            <span style={{ height: 10, borderRadius: 5, background: primary }} />
            <span style={{ height: 10, borderRadius: 5, background: accent }} />
          </div>
          <div style={{ display: "flex", gap: 4, flex: 1, overflow: "hidden" }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} style={{ width: 30, flexShrink: 0, borderRadius: 8, background: "#fff", border: "1px solid #EDE9FE" }} />
            ))}
          </div>
        </Frame>
      );
    default:
      return (
        <Frame bg={soft} bar={<TopBar bg="#fff" text="#064E3B" logo={primary} cta={primary} border="#D1FAE5" name={name} />}>
          <div style={{ background: `linear-gradient(135deg, ${primary}, ${accent})`, borderRadius: 10, padding: 8, display: "flex", gap: 6, alignItems: "center", position: "relative", overflow: "hidden" }}>
            <span style={{ position: "absolute", right: -12, top: -12, width: 36, height: 36, borderRadius: 99, background: "rgba(255,255,255,.15)" }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 8, fontWeight: 800, color: "#fff" }}>{name}</div>
              <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                <span style={{ width: 26, height: 7, borderRadius: 99, background: "#fff" }} />
                <span style={{ width: 20, height: 7, borderRadius: 99, background: "rgba(255,255,255,.3)" }} />
              </div>
            </div>
            <div style={{ width: 38, background: "#fff", borderRadius: 6, padding: 4, display: "flex", flexDirection: "column", gap: 3 }}>
              <Line w="80%" c={primary} h={3} />
              <Line w="60%" c="#D1FAE5" h={3} />
              <Line w="70%" c="#D1FAE5" h={3} />
            </div>
          </div>
          <Tiles border="#D1FAE5" fill="#fff" accent={primary} radius={8} />
          <div style={{ background: "#fff", border: "1px solid #D1FAE5", borderRadius: 8, flex: 1, padding: 5, display: "flex", gap: 5, alignItems: "center" }}>
            <span style={{ width: 12, height: 12, borderRadius: 4, background: "#D1FAE5" }} />
            <Line w="50%" c="#A7F3D0" h={3} />
          </div>
        </Frame>
      );
  }
}
