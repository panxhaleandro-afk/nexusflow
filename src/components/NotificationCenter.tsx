import { Bell, X, AlertTriangle, Clock, ShieldAlert, Landmark } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotifications, NotificationType } from "@/hooks/useNotifications";
import { useNavigate } from "react-router-dom";

const iconMap: Record<NotificationType, typeof AlertTriangle> = {
  overdue: AlertTriangle,
  upcoming: Clock,
  compliance: ShieldAlert,
  ago: Landmark,
};

const colorMap: Record<NotificationType, string> = {
  overdue: "text-destructive",
  upcoming: "text-amber-500",
  compliance: "text-primary",
  ago: "text-orange-500",
};

const labelMap: Record<NotificationType, string> = {
  overdue: "Overdue",
  upcoming: "Due Soon",
  compliance: "Compliance",
  ago: "AGO",
};

export function NotificationCenter() {
  const { notifications, dismiss, dismissAll, count } = useNotifications();
  const navigate = useNavigate();

  const handleClick = (clientId?: string) => {
    if (clientId) navigate(`/clients/${clientId}`);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${count > 0 ? ` (${count})` : ""}`}>
          <Bell className="h-5 w-5" aria-hidden="true" />
          {count > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px] flex items-center justify-center" variant="destructive">
              {count > 99 ? "99+" : count}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="end" aria-live="polite">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h4 className="font-semibold text-sm">Notifications</h4>
          {count > 0 && (
            <Button variant="ghost" size="sm" className="text-xs h-7" onClick={dismissAll}>
              Dismiss all
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-[400px]">
          {notifications.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">All caught up!</p>
          ) : (
            <div className="divide-y">
              {notifications.map((n) => {
                const Icon = iconMap[n.type];
                return (
                  <div
                    key={n.id}
                    className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors cursor-pointer group"
                    onClick={() => handleClick(n.clientId)}
                  >
                    <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${colorMap[n.type]}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm truncate">{n.title}</span>
                        <Badge variant="outline" className="text-[10px] shrink-0">{labelMap[n.type]}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{n.description}</p>
                      {n.clientName && (
                        <p className="text-xs text-muted-foreground/70 truncate">{n.clientName}</p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0"
                      onClick={(e) => { e.stopPropagation(); dismiss(n.id); }}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
