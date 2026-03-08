import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Timer } from "lucide-react";

interface InactivityWarningProps {
  open: boolean;
  onDismiss: () => void;
}

export function InactivityWarning({ open, onDismiss }: InactivityWarningProps) {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5 text-destructive" />
            Session Expiring Soon
          </AlertDialogTitle>
          <AlertDialogDescription>
            You've been inactive for a while. Your session will expire in about 2 minutes for security reasons. Click below to stay signed in.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onDismiss}>Stay Signed In</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
