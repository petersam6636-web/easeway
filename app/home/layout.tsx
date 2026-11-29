
import type { Metadata } from "next";
import Slider from "@/component/Slider";
import Header from "@/component/header/Header";

export const metadata: Metadata = {
  title: "Easeway",
  description: "Make report card ease",
};

export default function HomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-sm text-slate-800 antialiased selection:bg-blue-100 selection:text-blue-900">
      <Slider />

      {/* Main workspace starts beside the fixed sidebar */}
      <main className="min-w-0 flex-1 pb-20 md:ml-[250px] md:pb-0">
        <Header />

        <div className="min-w-0 px-1 py-4 sm:px-1.5 sm:py-6 md:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
