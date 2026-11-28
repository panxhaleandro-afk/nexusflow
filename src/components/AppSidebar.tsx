import { LayoutDashboard, Users, Settings, LogOut, CalendarClock, Timer, Receipt, Shield, Crown, ShieldCheck, TrendingUp, CalendarCheck } from "lucide-react";
import { UpgradeModal, useUpgradeModal } from "@/components/UpgradeModal";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { useSubscription } from "@/hooks/useSubscription";
import nexusflowLogo from "@/assets/nexusflow-logo.png";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/ProBadge";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";

const navItems = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard, requiresPro: false },
  { title: "Clients", url: "/clients", icon: Users, requiresPro: false },
  { title: "Deadlines", url: "/deadlines", icon: CalendarClock, requiresPro: true },
  { title: "Time Tracking", url: "/time", icon: Timer, requiresPro: false },
  { title: "Invoices", url: "/invoices", icon: Receipt, requiresPro: false },
  { title: "Clôture mensuelle", url: "/closing", icon: CalendarCheck, requiresPro: false },
  { title: "Rentabilité", url: "/profitability", icon: TrendingUp, requiresPro: true, hideForCollaborator: true },
  { title: "Compliance", url: "/compliance", icon: ShieldCheck, requiresPro: false },
  { title: "Settings", url: "/settings", icon: Settings, requiresPro: false },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut, user } = useAuth();
  const { data: role } = useUserRole();
  const { isFreemium, isTrialing, trialDaysLeft } = useSubscription();
  const upgradeModal = useUpgradeModal();

  return (
    <Sidebar collapsible="icon" aria-label="Menu principal">
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-2">
          <img src={nexusflowLogo} alt="NexusFlow" className="h-10 w-10 rounded-lg object-contain" />
          {!collapsed && <span className="text-base font-semibold text-sidebar-foreground">NexusFlow</span>}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.filter((item) => !((item as any).hideForCollaborator && role === "collaborator")).map((item) => {
                const locked = item.requiresPro && isFreemium;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild>
                      <NavLink
                        to={locked ? "#" : item.url}
                        end={item.url === "/dashboard"}
                        className={locked ? "opacity-50 cursor-not-allowed hover:bg-transparent" : "hover:bg-sidebar-accent"}
                        activeClassName={locked ? "" : "bg-sidebar-accent text-sidebar-accent-foreground font-medium"}
                        onClick={locked ? (e: React.MouseEvent) => { e.preventDefault(); upgradeModal.show(); } : undefined}
                      >
                        <item.icon className="h-4 w-4" />
                        {!collapsed && (
                        <span className="flex items-center gap-2">
                            {item.title}
                            {locked && <ProBadge />}
                          </span>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
              {role === "admin" && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to="/admin"
                      className="hover:bg-sidebar-accent"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    >
                      <Shield className="h-4 w-4" />
                      {!collapsed && <span>Admin</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-2">
        {!collapsed && isTrialing && (
          <div className="mb-2 flex items-center gap-1.5 rounded-md bg-accent/10 px-2 py-1.5">
            <Crown className="h-3.5 w-3.5 text-accent" />
            <span className="text-xs text-accent font-medium">Essai Pro — {trialDaysLeft}j restants</span>
          </div>
        )}
        {!collapsed && isFreemium && (
          <div className="mb-2 flex items-center gap-1.5 rounded-md bg-muted px-2 py-1.5">
            <span className="text-xs text-muted-foreground">Plan Freemium</span>
          </div>
        )}
        {!collapsed && user && (
          <p className="mb-1 truncate px-2 text-xs text-sidebar-foreground/60">{user.email}</p>
        )}
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent" onClick={signOut} aria-label="Se déconnecter">
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {!collapsed && "Sign out"}
        </Button>
      </SidebarFooter>
      <UpgradeModal open={upgradeModal.open} onOpenChange={upgradeModal.setOpen} />
    </Sidebar>
  );
}
