import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/i18n/I18nContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AddressAutocomplete, { type AddressSuggestion } from "@/components/AddressAutocomplete";
import { MapPin, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  claimId: string;
  /** Address stored at publish time (if any). When present, the user just confirms. */
  storedAddress: string | null;
  /** Called after a successful reveal so the parent can refresh. */
  onRevealed?: () => void;
}

const RevealPickupAddressDialog = ({
  open,
  onOpenChange,
  claimId,
  storedAddress,
  onRevealed,
}: Props) => {
  const { t } = useI18n();
  const [selected, setSelected] = useState<AddressSuggestion | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reset state every time the dialog opens.
  useEffect(() => {
    if (open) setSelected(null);
  }, [open]);

  const hasStored = !!storedAddress && storedAddress.trim().length > 0;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const body: { claim_id: string; address?: string } = { claim_id: claimId };
      if (!hasStored) {
        const addr = selected?.display_name?.trim() || "";
        if (!addr) {
          toast.error(t("pickup.reveal.address_required"));
          setSubmitting(false);
          return;
        }
        body.address = addr;
      }
      const { data, error } = await supabase.functions.invoke("reveal-pickup-address", { body });
      if (error || (data as any)?.error) {
        toast.error(t("pickup.reveal.error"));
        setSubmitting(false);
        return;
      }
      toast.success(t("pickup.reveal.shared"));
      onOpenChange(false);
      onRevealed?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            {t("pickup.reveal.title")}
          </DialogTitle>
          <DialogDescription>
            {hasStored
              ? t("pickup.reveal.confirm_stored")
              : t("pickup.reveal.confirm_type")}
          </DialogDescription>
        </DialogHeader>

        {hasStored ? (
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm break-words">
            {storedAddress}
          </div>
        ) : (
          <div className="space-y-1.5">
            <AddressAutocomplete
              onSelect={setSelected}
              selected={selected}
              placeholder={t("pickup.reveal.placeholder")}
              autoFocus
            />
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {t("pickup.reveal.cancel")}
          </Button>
          <Button onClick={handleConfirm} disabled={submitting || (!hasStored && !selected)}>
            {submitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            {t("pickup.reveal.share")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RevealPickupAddressDialog;
