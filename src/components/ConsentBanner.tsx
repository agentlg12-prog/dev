import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { useConsent } from "@/contexts/ConsentContext";
import type { ConsentCategory } from "@/lib/consent";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

interface ConsentBannerProps {
  dialogOpen: boolean;
  onDialogOpenChange: (open: boolean) => void;
  focusCategory?: ConsentCategory;
}

const ConsentBanner = ({ dialogOpen, onDialogOpenChange, focusCategory }: ConsentBannerProps) => {
  const { t } = useI18n();
  const { consent, acceptAll, rejectNonEssential, setConsent } = useConsent();

  // Local toggle state for the "manage" dialog (committed on Save).
  const [draft, setDraft] = useState({
    preferences: consent.preferences,
    geolocation: consent.geolocation,
    notifications: consent.notifications,
  });

  // Re-sync the draft whenever the dialog opens (so it reflects current choices).
  useEffect(() => {
    if (dialogOpen) {
      setDraft({
        preferences: consent.preferences,
        geolocation: consent.geolocation,
        notifications: consent.notifications,
      });
    }
  }, [dialogOpen, consent.preferences, consent.geolocation, consent.notifications]);

  const showBanner = !consent.decided && !dialogOpen;

  const privacyLink = (
    <Link to="/privacy" className="underline hover:text-foreground">
      {t("consent.privacy_link")}
    </Link>
  );

  return (
    <>
      {showBanner && (
        <div
          role="dialog"
          aria-label={t("consent.banner_title")}
          className="fixed inset-x-0 bottom-0 z-[1100] border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
        >
          <div className="mx-auto max-w-4xl px-4 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-muted-foreground">
              <p className="font-medium text-foreground mb-0.5">{t("consent.banner_title")}</p>
              <p>
                {t("consent.banner_text")} {privacyLink}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="rounded-lg"
                onClick={() => onDialogOpenChange(true)}
              >
                {t("consent.customize")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg"
                onClick={() => rejectNonEssential()}
              >
                {t("consent.reject")}
              </Button>
              <Button size="sm" className="rounded-lg" onClick={() => acceptAll()}>
                {t("consent.accept_all")}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={onDialogOpenChange}>
        <DialogContent className="z-[1200]">
          <DialogHeader>
            <DialogTitle>{t("consent.manage_title")}</DialogTitle>
            <DialogDescription>
              {t("consent.manage_desc")} {privacyLink}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Essential — always on, not toggleable */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label className="text-foreground">{t("consent.cat_essential")}</Label>
                <p className="text-xs text-muted-foreground">{t("consent.cat_essential_desc")}</p>
              </div>
              <span className="text-xs font-medium text-muted-foreground shrink-0 mt-1">
                {t("consent.always_on")}
              </span>
            </div>

            <ConsentRow
              id="consent-geolocation"
              autoFocus={focusCategory === "geolocation"}
              label={t("consent.cat_geolocation")}
              description={t("consent.cat_geolocation_desc")}
              checked={draft.geolocation}
              onChange={(v) => setDraft((d) => ({ ...d, geolocation: v }))}
            />
            <ConsentRow
              id="consent-preferences"
              autoFocus={focusCategory === "preferences"}
              label={t("consent.cat_preferences")}
              description={t("consent.cat_preferences_desc")}
              checked={draft.preferences}
              onChange={(v) => setDraft((d) => ({ ...d, preferences: v }))}
            />
            <ConsentRow
              id="consent-notifications"
              autoFocus={focusCategory === "notifications"}
              label={t("consent.cat_notifications")}
              description={t("consent.cat_notifications_desc")}
              checked={draft.notifications}
              onChange={(v) => setDraft((d) => ({ ...d, notifications: v }))}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg"
              onClick={() => {
                rejectNonEssential();
                onDialogOpenChange(false);
              }}
            >
              {t("consent.reject")}
            </Button>
            <Button
              size="sm"
              className="rounded-lg"
              onClick={() => {
                setConsent(draft);
                onDialogOpenChange(false);
              }}
            >
              {t("consent.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

interface ConsentRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  autoFocus?: boolean;
}

const ConsentRow = ({ id, label, description, checked, onChange, autoFocus }: ConsentRowProps) => (
  <div className="flex items-start justify-between gap-4">
    <div>
      <Label htmlFor={id} className="text-foreground">
        {label}
      </Label>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
    <Switch id={id} checked={checked} onCheckedChange={onChange} autoFocus={autoFocus} className="mt-1 shrink-0" />
  </div>
);

export default ConsentBanner;
