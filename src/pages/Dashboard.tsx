import { useClients } from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Users, FileText, CalendarClock, Plus, AlertTriangle, Cake } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format, isBefore, startOfDay, addDays, differenceInYears, setYear, getMonth, getDate } from "date-fns";
import { parseLocalDate } from "@/lib/utils";

function getUpcomingBirthdays(clients: any[], daysAhead = 30) {
  const today = startOfDay(new Date());
  const end = addDays(today, daysAhead);
  const currentYear = today.getFullYear();

  return clients
    .filter((c) => c.date_of_birth && c.status === "active")
    .map((c) => {
      const dob = new Date(c.date_of_birth);
      let nextBirthday = setYear(dob, currentYear);
      if (isBefore(nextBirthday, today)) {
        nextBirthday = setYear(dob, currentYear + 1);
      }
      const turningAge = differenceInYears(nextBirthday, dob);
      return { ...c, nextBirthday, turningAge };
    })
    .filter((c) => !isBefore(end, c.nextBirthday) && !isBefore(c.nextBirthday, today))
    .sort((a, b) => a.nextBirthday.getTime() - b.nextBirthday.getTime());
}

export default function Dashboard() {
  const { data: clients = [], isLoading } = useClients();
  const { data: deadlines = [] } = useDeadlines();
  const navigate = useNavigate();

  const totalClients = clients.length;
  const activeClients = clients.filter((c) => c.status === "active").length;
  const today = startOfDay(new Date());
  const upcoming = deadlines
    .filter((d: any) => d.status !== "completed" && !isBefore(parseLocalDate(d.due_date), today))
    .slice(0, 5);
  const overdueCount = deadlines.filter((d: any) =>
    isBefore(parseLocalDate(d.due_date), today) && d.status !== "completed"
  ).length;

  const upcomingBirthdays = getUpcomingBirthdays(clients);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your NexusFlow overview</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate("/deadlines")} className="gap-2">
            <CalendarClock className="h-4 w-4" /> Deadlines
          </Button>
          <Button onClick={() => navigate("/clients/new")} className="gap-2">
            <Plus className="h-4 w-4" /> Add client
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Clients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? "–" : totalClients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Clients</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? "–" : activeClients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Upcoming Deadlines</CardTitle>
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{upcoming.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overdue</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-destructive">{overdueCount}</p>
          </CardContent>
        </Card>
      </div>

      {upcomingBirthdays.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Cake className="h-4 w-4" /> Upcoming Birthdays
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcomingBirthdays.map((c: any) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate(`/clients/${c.id}`)}
                >
                  <div>
                    <p className="font-medium">{c.company_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {format(c.nextBirthday, "dd MMM")} — turning {c.turningAge}
                    </p>
                  </div>
                  <Badge variant="outline">🎂</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {upcoming.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming Deadlines</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcoming.map((d: any) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate("/deadlines")}
                >
                  <div>
                    <p className="font-medium">{d.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {d.clients?.company_name && `${d.clients.company_name} • `}
                      Due {format(parseLocalDate(d.due_date), "dd MMM yyyy")}
                    </p>
                  </div>
                  <Badge variant="outline">{d.category.replace("_", " ")}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {clients.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recently added clients</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {clients.slice(0, 5).map((client) => (
                <div
                  key={client.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate(`/clients/${client.id}`)}
                >
                  <div>
                    <p className="font-medium">{client.company_name}</p>
                    <p className="text-sm text-muted-foreground">{client.vat_number || "No VAT number"}</p>
                  </div>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${client.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                    {client.status}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
