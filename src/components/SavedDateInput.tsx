import { useEffect, useRef, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const MIN_YEAR = 1900, MAX_YEAR = 2100;

const plausible = (date: string) => {
  const year = Number(/^(\d{4})-\d{2}-\d{2}$/.exec(date)?.[1]);
  return year >= MIN_YEAR && year <= MAX_YEAR;
};

/**
 * Date field without a save button. It saves when the user leaves it, never while typing:
 * the browser already reports "0002-11-25" after the first digit of the year.
 */
export default function SavedDateInput({ value, onSave, ...props }: {
  value: string | null | undefined;
  /** Returns false when saving failed: the field then shows the saved date again. */
  onSave: (date: string | null) => Promise<boolean>;
} & Omit<ComponentProps<typeof Input>, "type" | "value" | "defaultValue" | "onChange" | "onBlur" | "onKeyDown">) {
  const { toast } = useToast();
  const saved = value ?? "";
  // What the user typed and that is not saved yet; null when there is nothing to save.
  const typed = useRef<string | null>(null);

  const leave = async (input: HTMLInputElement) => {
    const date = typed.current;
    typed.current = null;
    const incomplete = input.validity.badInput;
    if (!incomplete && (date === null || date === saved)) return;
    if (incomplete || (date && !plausible(date))) {
      input.value = saved;
      toast({
        title: "Date non enregistrée",
        description: incomplete ? "La date est incomplète." : `L'année doit être comprise entre ${MIN_YEAR} et ${MAX_YEAR}.`,
        variant: "destructive",
      });
      return;
    }
    if (!(await onSave(date || null))) input.value = saved;
  };

  // Changing tab removes the field before it loses focus: a complete date is saved then too.
  const close = useRef(() => {});
  close.current = () => {
    const date = typed.current;
    typed.current = null;
    if (date && date !== saved && plausible(date)) void onSave(date);
  };
  useEffect(() => () => close.current(), []);

  return (
    <Input
      {...props} type="date" min={`${MIN_YEAR}-01-01`} max={`${MAX_YEAR}-12-31`}
      key={saved} defaultValue={saved}
      onChange={(e) => { typed.current = e.target.value; }}
      onBlur={(e) => void leave(e.target)}
      onKeyDown={(e) => { if (e.key === "Enter") void leave(e.currentTarget); }}
    />
  );
}
