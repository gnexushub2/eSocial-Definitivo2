import { type ReactNode } from "react";
import Sidebar from "./Sidebar";

interface AppLayoutProps {
  children: ReactNode;
  title?: string;
  actions?: ReactNode;
}

export default function AppLayout({ children, title, actions }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 ml-60 flex flex-col min-h-screen">
        {(title || actions) && (
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/95 backdrop-blur px-8">
            {title && (
              <h1 className="text-lg font-semibold text-foreground tracking-tight">{title}</h1>
            )}
            {actions && <div className="flex items-center gap-3">{actions}</div>}
          </header>
        )}
        <div className="flex-1 p-8">{children}</div>
      </main>
    </div>
  );
}
