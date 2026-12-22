import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useFirmInvitations, useRespondFirmInvitation } from "@/hooks/useFirm";
import { ROLE_LABELS, type AppRole } from "@/lib/roles";

export function FirmInvitationBanner() {
  const { data: invitations = [] } = useFirmInvitations();
  const respond = useRespondFirmInvitation();
  const { toast } = useToast();

  const answer = async (id: string, accept: boolean) => {
    try {
      await respond.mutateAsync({ id, accept });
      toast({ title: accept ? "Vous avez rejoint le cabinet" : "Invitation refusée" });
    } catch (e) {
      toast({ title: "Action impossible", description: (e as Error).message, variant: "destructive" });
    }
  };

  return (
    <>
      {invitations.map((i) => (
        <section key={i.id} aria-label="Invitation à rejoindre un cabinet" className="flex flex-wrap items-center gap-3 border-b bg-background px-6 py-3 text-sm">
          <p className="min-w-60 flex-1">
            <strong>{i.invited_by ?? "Un cabinet"}</strong> vous invite à rejoindre {i.firm_name ?? "son cabinet"} comme {(ROLE_LABELS[i.role as AppRole] ?? i.role).toLowerCase()}.
            {" "}Si vous acceptez, ses associés pourront voir et modifier vos clients, heures, frais et factures.
          </p>
          <Button size="sm" variant="outline" disabled={respond.isPending} onClick={() => answer(i.id, false)}>Refuser</Button>
          <Button size="sm" disabled={respond.isPending} onClick={() => answer(i.id, true)}>Accepter</Button>
        </section>
      ))}
    </>
  );
}
