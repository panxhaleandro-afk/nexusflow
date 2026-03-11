import { Component, ErrorInfo, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidMount() {
    window.addEventListener("unhandledrejection", this.handleUnhandledRejection);
  }

  componentWillUnmount() {
    window.removeEventListener("unhandledrejection", this.handleUnhandledRejection);
  }

  handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    this.logError("unhandled_rejection", String(event.reason));
  };

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.logError("react_crash", error.message, info.componentStack ?? undefined);
  }

  private async logError(action: string, message: string, stack?: string) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("audit_log").insert({
          user_id: user.id,
          action,
          table_name: "app_error",
          details: { message, stack: stack?.slice(0, 2000), url: window.location.href },
        });
      }
    } catch {
      // silently fail — logging should never crash the app
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6" role="alert">
          <div className="max-w-md text-center space-y-4">
            <AlertTriangle className="mx-auto h-12 w-12 text-destructive" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-foreground">Une erreur est survenue</h1>
            <p className="text-muted-foreground">
              L'application a rencontré un problème inattendu. Veuillez rafraîchir la page.
            </p>
            {this.state.error && (
              <pre className="rounded-md bg-muted p-3 text-xs text-muted-foreground overflow-auto max-h-32">
                {this.state.error.message}
              </pre>
            )}
            <Button onClick={() => window.location.reload()}>Rafraîchir la page</Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
