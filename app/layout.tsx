import type { Metadata } from "next";
import "./globals.css";
import "./studio.css";
import "./world.css";
import "./winter.css";
import "./library.css";
import "./scene.css";
import "./glass.css";

export const metadata: Metadata = {
  title: "superstimer — музыка",
  description: "Треки, альбомы, клипы и личные плейлисты.",
  icons: { icon: "/favicon.svg" }
}
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="ru"><body>{children}</body></html>
}
