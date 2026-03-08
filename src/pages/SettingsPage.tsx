import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditLog } from "@/hooks/useAuditLog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ObligationTypesManager } from "@/components/ObligationTypesManager";
import { CompanyProfileSettings } from "@/components/CompanyProfileSettings";
import { MfaEnroll } from "@/components/MfaEnroll";

export default function SettingsPage() {
  const { user } = useAuth();
  const { data: auditEntries = [], isLoading } = useAuditLog(100);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage your account and review activity</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-medium">{user?.email}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Member since</p>
            <p className="font-medium">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</p>
          </div>
        </CardContent>
      </Card>

      <MfaEnroll />

      <CompanyProfileSettings />

      <ObligationTypesManager />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">GDPR & Audit Log</CardTitle>
          <CardDescription>Recent data operations logged for accountability</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : auditEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No audit log entries yet. Actions will be recorded as you use compliance features.</p>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-2">
                {auditEntries.map((entry: any) => (
                  <div key={entry.id} className="flex items-start justify-between p-3 rounded-md border text-sm">
                    <div>
                      <p className="font-medium">{entry.action}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.table_name && `Table: ${entry.table_name} · `}
                        {new Date(entry.created_at).toLocaleString()}
                      </p>
                      {entry.details && (
                        <p className="text-xs text-muted-foreground mt-1 max-w-md truncate">
                          {JSON.stringify(entry.details)}
                        </p>
                      )}
                    </div>
                    {entry.table_name && (
                      <Badge variant="outline" className="text-xs shrink-0">{entry.table_name}</Badge>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
