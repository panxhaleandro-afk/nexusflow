import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Outlet } from "react-router-dom";
import { NotificationCenter } from "@/components/NotificationCenter";
import { GlobalSearch } from "@/components/GlobalSearch";
import { useInactivityTimeout } from "@/hooks/useInactivityTimeout";
import { InactivityWarning } from "@/components/InactivityWarning";
import { FirmInvitationBanner } from "@/components/FirmInvitationBanner";
import { TimerBar } from "@/components/TimerControls";
import { TimerProvider } from "@/contexts/TimerContext";

export function AppLayout() {
  const { showWarning, dismissWarning } = useInactivityTimeout();

  return (
    <TimerProvider>
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className="min-w-0 flex-1 flex flex-col">
          <header className="h-14 flex items-center justify-between border-b bg-background px-4" role="banner">
            <SidebarTrigger aria-label="Ouvrir/fermer le menu" />
            <GlobalSearch />
            <NotificationCenter />
          </header>
          <FirmInvitationBanner />
          <TimerBar />
          <main className="flex-1 overflow-auto bg-muted/30 p-6" role="main" aria-label="Contenu principal">
            <Outlet />
          </main>
        </div>
      </div>
      <InactivityWarning open={showWarning} onDismiss={dismissWarning} />
    </SidebarProvider>
    </TimerProvider>
  );
}
