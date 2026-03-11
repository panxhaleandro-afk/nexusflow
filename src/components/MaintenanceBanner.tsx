import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle } from "lucide-react";

export default function MaintenanceBanner() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "maintenance_mode")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value === "true") setActive(true);
      });
  }, []);

  if (!active) return null;

  return (
    <div className="sticky top-0 z-[60] flex items-center justify-center gap-2 bg-yellow-400 px-4 py-2 text-sm font-medium text-yellow-900">
      <AlertTriangle className="h-4 w-4" />
      Maintenance en cours — certaines fonctionnalités peuvent être temporairement indisponibles.
    </div>
  );
}
