import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, ImagePlus, Loader2, Trophy, MapPin, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { openAppeal } from "@/lib/appeal";
import Header from "@/components/Header";
import AddressAutocomplete, { type AddressSuggestion } from "@/components/AddressAutocomplete";
import { usePublisherProgress } from "@/hooks/usePublisherProgress";
import keyIcon from "@/assets/logo.svg";

const CATEGORIES = ["arredamento", "elettronica", "vestiti", "libri", "sport", "cucina", "altro"] as const;

const DRAFT_KEY_PREFIX = "publish-draft:";
// Shared key for a brand-new item draft: not scoped to a user id, so an
// anonymous draft survives the login round-trip when finalizing a publish.
const NEW_DRAFT_KEY = `${DRAFT_KEY_PREFIX}new`;
// Set when an anonymous user hits "Publish" and is sent to login; on returning
// authenticated we show the "you can now proceed" confirmation.
const AWAIT_LOGIN_KEY = "publish-await-login";
const MAX_DRAFT_IMAGE_BYTES = 4.5 * 1024 * 1024; // ~4.5MB per draft slot in localStorage
const DRAFT_IMAGE_MAX_DIM = 1280; // downscale long edge before persisting
const DRAFT_IMAGE_QUALITY = 0.72;

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const dataUrlToFile = async (dataUrl: string, name: string): Promise<File> => {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type });
};

// Downscale an image File to a compact JPEG data URL for draft persistence.
const fileToCompactDataUrl = async (file: File): Promise<string> => {
  if (!file.type.startsWith("image/")) return fileToDataUrl(file);
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const scale = Math.min(1, DRAFT_IMAGE_MAX_DIM / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fileToDataUrl(file);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    return canvas.toDataURL("image/jpeg", DRAFT_IMAGE_QUALITY);
  } catch {
    return fileToDataUrl(file);
  }
};

const PublishItem = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("edit");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("altro");
  const [address, setAddress] = useState("");
  const [addressSelected, setAddressSelected] = useState<AddressSuggestion | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [existingUrls, setExistingUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [loadingItem, setLoadingItem] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  // Edits are per-user and require auth; new items use a shared key so the draft
  // persists from the anonymous form through login to finalization.
  const draftKey = editId
    ? (user ? `${DRAFT_KEY_PREFIX}${user.id}:${editId}` : null)
    : NEW_DRAFT_KEY;

  // Only editing requires authentication up front. A brand-new item can be
  // drafted anonymously; auth is requested later, at finalization (handleSubmit).
  useEffect(() => {
    if (!loading && !user && editId) {
      navigate("/login", { state: { from: location.pathname + location.search, reason: "publish" } });
    }
  }, [user, loading, editId, navigate, location]);

  // Returning from login during a publish flow: confirm and let the user proceed.
  useEffect(() => {
    if (!user || editId) return;
    try {
      if (localStorage.getItem(AWAIT_LOGIN_KEY)) {
        localStorage.removeItem(AWAIT_LOGIN_KEY);
        toast.success(t("publish.login_done"));
      }
    } catch {}
  }, [user, editId, t]);

  // Load item data when editing
  useEffect(() => {
    if (!editId || !user) return;
    setLoadingItem(true);
    supabase
      .from("items")
      .select("*")
      .eq("id", editId)
      .eq("user_id", user.id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) {
          toast.error(t("publish.error"));
          navigate("/profile");
          return;
        }
        setTitle(data.title);
        setDescription(data.description || "");
        setCategory(data.category || "altro");
        setAddress(data.address || "");
        if (data.latitude != null && data.longitude != null) {
          setCoords({ lat: data.latitude, lng: data.longitude });
          setAddressSelected({
            display_name: data.address || "",
            short_label: data.address || "",
            lat: data.latitude,
            lng: data.longitude,
          });
        }
        const urls: string[] = (data as any).image_urls && (data as any).image_urls.length > 0
          ? (data as any).image_urls
          : (data.image_url ? [data.image_url] : []);
        setExistingUrls(urls);
        setImagePreviews(urls);
        setLoadingItem(false);
      });
  }, [editId, user]);

  // Restore draft from localStorage on mount (only for new items, not edits).
  // Works for anonymous users too, so a draft filled before login is preserved.
  useEffect(() => {
    if (draftRestored || editId) {
      if (editId) setDraftRestored(true);
      return;
    }
    if (!draftKey) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) {
        setDraftRestored(true);
        return;
      }
      const draft = JSON.parse(raw);
      if (draft.title) setTitle(draft.title);
      if (draft.description) setDescription(draft.description);
      if (draft.category) setCategory(draft.category);
      if (draft.address) setAddress(draft.address);
      if (draft.coords) setCoords(draft.coords);
      if (draft.addressSelected) setAddressSelected(draft.addressSelected);
      if (Array.isArray(draft.images) && draft.images.length > 0) {
        (async () => {
          const files: File[] = [];
          const previews: string[] = [];
          for (const img of draft.images) {
            try {
              const f = await dataUrlToFile(img.dataUrl, img.name || "image.jpg");
              files.push(f);
              previews.push(URL.createObjectURL(f));
            } catch (e) {
              console.warn("Failed to restore draft image", e);
            }
          }
          setImageFiles(files);
          setImagePreviews(previews);
          setDraftRestored(true);
        })();
      } else {
        setDraftRestored(true);
      }
    } catch (e) {
      console.warn("Failed to restore draft", e);
      setDraftRestored(true);
    }
  }, [editId, draftKey, draftRestored]);

  // Persist draft to localStorage as the user fills the form (debounced)
  useEffect(() => {
    if (!draftKey || !draftRestored || editId) return;
    const handle = setTimeout(async () => {
      try {
        // Serialize images as data URLs, capped by total size
        const images: { name: string; dataUrl: string }[] = [];
        let total = 0;
        for (const f of imageFiles) {
          try {
            const dataUrl = await fileToCompactDataUrl(f);
            if (total + dataUrl.length > MAX_DRAFT_IMAGE_BYTES) {
              // Skip this one but keep trying smaller subsequent images
              continue;
            }
            total += dataUrl.length;
            images.push({ name: f.name, dataUrl });
          } catch {
            // skip unreadable file
          }
        }
        const isEmpty =
          !title && !description && !address && !coords && images.length === 0 && category === "altro";
        if (isEmpty) {
          localStorage.removeItem(draftKey);
          return;
        }
        localStorage.setItem(
          draftKey,
          JSON.stringify({ title, description, category, address, coords, addressSelected, images })
        );
      } catch (e) {
        // localStorage quota exceeded — silently drop image data and persist text only
        try {
          localStorage.setItem(
            draftKey,
            JSON.stringify({ title, description, category, address, coords, addressSelected, images: [] })
          );
        } catch {
          // ignore
        }
      }
    }, 500);
    return () => clearTimeout(handle);
  }, [title, description, category, address, coords, addressSelected, imageFiles, draftKey, draftRestored, editId]);

  const { data: pubProgress } = usePublisherProgress();

  // New items render even when logged out (auth is required only at submit);
  // edit mode requires a user (the redirect effect above handles that case).
  if (loading || loadingItem || (editId && !user)) {
    return null;
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      const valid: File[] = [];
      for (const file of files) {
        if (!file || !file.type || !file.type.startsWith("image/")) continue;
        if (file.size > 5 * 1024 * 1024) {
          toast.error(t("publish.image_too_large"));
          continue;
        }
        valid.push(file);
      }
      if (valid.length === 0) return;
      const newPreviews = valid.map((f) => {
        try {
          return URL.createObjectURL(f);
        } catch {
          return "";
        }
      }).filter(Boolean);
      setImageFiles((prev) => [...prev, ...valid]);
      setImagePreviews((prev) => [...prev, ...newPreviews]);
    } catch (err) {
      console.error("Image change error:", err);
      toast.error("Errore nell'aggiunta dell'immagine");
    } finally {
      try { e.target.value = ""; } catch {}
    }
  };

  const removeImage = (idx: number) => {
    const url = imagePreviews[idx];
    if (!url) return;
    setImagePreviews((prev) => prev.filter((_, i) => i !== idx));
    if (existingUrls.includes(url)) {
      setExistingUrls((prev) => prev.filter((u) => u !== url));
    } else {
      // It's a local preview; find corresponding file index by counting non-existing previews
      const localIdx = imagePreviews.slice(0, idx).filter((u) => !existingUrls.includes(u)).length;
      setImageFiles((prev) => prev.filter((_, i) => i !== localIdx));
      // Revoke the object URL to free memory
      if (url.startsWith("blob:")) {
        try { URL.revokeObjectURL(url); } catch {}
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(t("publish.title_required"));
      return;
    }
    if (!coords || !addressSelected) {
      toast.error("Seleziona una posizione dai suggerimenti o usa il rilevamento automatico");
      return;
    }

    // Auth is required only at this final step. The form was validated above,
    // so an anonymous user just needs to sign in, then return and confirm.
    if (!user) {
      // Force-save the draft now (don't wait for the debounced persist) so the
      // filled form is fully preserved across the login round-trip.
      try {
        const images: { name: string; dataUrl: string }[] = [];
        let total = 0;
        for (const f of imageFiles) {
          try {
            const dataUrl = await fileToCompactDataUrl(f);
            if (total + dataUrl.length > MAX_DRAFT_IMAGE_BYTES) continue;
            total += dataUrl.length;
            images.push({ name: f.name, dataUrl });
          } catch {
            // skip unreadable file
          }
        }
        localStorage.setItem(
          NEW_DRAFT_KEY,
          JSON.stringify({ title, description, category, address, coords, addressSelected, images })
        );
      } catch {
        // localStorage quota exceeded — persist text only so at least the fields survive
        try {
          localStorage.setItem(
            NEW_DRAFT_KEY,
            JSON.stringify({ title, description, category, address, coords, addressSelected, images: [] })
          );
        } catch {}
      }
      try { localStorage.setItem(AWAIT_LOGIN_KEY, "1"); } catch {}
      navigate("/login", { state: { from: "/publish", reason: "publish" } });
      return;
    }

    setSubmitting(true);
    let moderationDecisionId: string | null = null;
    try {
      // ----- Content moderation: check title/description + images BEFORE uploading -----
      try {
        const imagesForModeration: string[] = [];
        // New files → compact data URLs (already downscaled JPEG)
        for (const f of imageFiles.slice(0, 6)) {
          try {
            const dataUrl = await fileToCompactDataUrl(f);
            imagesForModeration.push(dataUrl);
          } catch {
            // ignore unreadable file for moderation
          }
        }
        // Existing already-uploaded URLs (edit mode) — pass as-is, Gemini fetches them
        for (const url of existingUrls.slice(0, 6 - imagesForModeration.length)) {
          if (typeof url === "string" && /^https?:\/\//.test(url)) {
            imagesForModeration.push(url);
          }
        }

        const { data: modData, error: modError } = await supabase.functions.invoke(
          "moderate-item",
          {
            body: {
              title: title.trim(),
              description: description.trim(),
              category,
              images: imagesForModeration,
            },
          }
        );
        if (modError) {
          // Network / function error — fail open but log
          console.warn("Moderation call failed, allowing publish", modError);
        } else if (modData && modData.allowed === false) {
          moderationDecisionId = modData.decision_id ?? null;
          const reason =
            (modData.reason && String(modData.reason).trim()) ||
            "Il contenuto non rispetta le regole della community.";
          toast.error(reason, {
            duration: 9000,
            description: moderationDecisionId ? `Rif. ${moderationDecisionId.slice(0, 8)}` : undefined,
            action: moderationDecisionId
              ? {
                  label: "Richiedi riesame",
                  onClick: () =>
                    openAppeal({ decisionId: moderationDecisionId!, kind: "item", reason }),
                }
              : undefined,
          });
          console.warn("[publish] blocked by moderation", {
            decisionId: moderationDecisionId,
            category: modData.category,
          });
          setSubmitting(false);
          return;
        } else if (modData) {
          moderationDecisionId = modData.decision_id ?? null;
          if (modData.degraded) {
            console.warn("[publish] moderation degraded — allowed by default", {
              decisionId: moderationDecisionId,
            });
          }
        }
      } catch (modErr) {
        // Don't block publishing on moderation infra failure
        console.warn("Moderation skipped due to error", modErr);
      }

      const uploadedUrls: string[] = [];
      for (const file of imageFiles) {
        const ext = file.name.split(".").pop();
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("item-images")
          .upload(path, file);
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from("item-images").getPublicUrl(path);
        uploadedUrls.push(urlData.publicUrl);
      }

      // Preserve order from previews: existing URLs in the order they appear, plus new uploads in order
      const finalUrls: string[] = [];
      let uploadIdx = 0;
      for (const url of imagePreviews) {
        if (existingUrls.includes(url)) {
          finalUrls.push(url);
        } else {
          if (uploadedUrls[uploadIdx]) finalUrls.push(uploadedUrls[uploadIdx]);
          uploadIdx++;
        }
      }

      const itemData = {
        title: title.trim().slice(0, 200),
        description: description.trim().slice(0, 2000) || null,
        category,
        address: (addressSelected.short_label || address).slice(0, 500),
        latitude: coords.lat,
        longitude: coords.lng,
        image_url: finalUrls[0] || null,
        image_urls: finalUrls.length > 0 ? finalUrls : null,
      };

      if (editId) {
        const { error } = await supabase
          .from("items")
          .update(itemData)
          .eq("id", editId)
          .eq("user_id", user.id);
        if (error) throw error;
        if (moderationDecisionId) {
          await supabase
            .from("moderation_decisions")
            .update({ item_id: editId })
            .eq("id", moderationDecisionId)
            .is("item_id", null);
        }
        toast.success(t("publish.updated"));
      } else {
        const { data: inserted, error } = await supabase.from("items").insert({
          user_id: user.id,
          ...itemData,
        }).select("id").single();
        if (error) throw error;
        if (moderationDecisionId && inserted?.id) {
          await supabase
            .from("moderation_decisions")
            .update({ item_id: inserted.id })
            .eq("id", moderationDecisionId)
            .is("item_id", null);
        }
        toast.success(t("publish.success"));
      }

      // Clear draft on successful publish/update
      if (draftKey) {
        try { localStorage.removeItem(draftKey); } catch {}
      }
      // Revoke any local object URLs
      for (const url of imagePreviews) {
        if (url.startsWith("blob:")) {
          try { URL.revokeObjectURL(url); } catch {}
        }
      }

      navigate(editId ? "/profile" : "/");
    } catch (err) {
      console.error(err);
      toast.error(t("publish.error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-lg mx-auto px-4 py-8">
        <div className="text-center mb-6">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-accent items-center justify-center mb-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.5)]">
            <Trophy className="w-6 h-6 text-primary" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground leading-tight">
            {editId ? t("publish.edit_title") : t("publish.title")}
          </h1>
        </div>

        {/* Publisher reward milestone */}
        {!editId && (
          <div className="ui-card rounded-xl border border-primary/20 px-4 py-3 flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 relative">
              <span aria-hidden className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar" />
              <span
                aria-hidden
                className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
                style={{ animationDelay: "1.32s" }}
              />
              <img src={keyIcon} alt="" className="w-5 h-5 relative" style={{ imageRendering: "pixelated" }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-foreground leading-snug">
                {t("publish.reward_title")}
              </p>
              {pubProgress ? (
                <div className="flex items-center gap-1.5 mt-1.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-[7px] h-[7px] rounded-full transition-colors"
                      style={{
                        background: i < pubProgress.progress
                          ? "hsl(43 74% 49%)"
                          : "hsl(var(--border))",
                        boxShadow: i < pubProgress.progress
                          ? "0 0 4px hsl(43 74% 49% / 0.5)"
                          : "none",
                      }}
                    />
                  ))}
                  <span className="text-[11px] text-muted-foreground ml-0.5 tabular-nums">
                    {pubProgress.progress}/3
                  </span>
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                  {t("publish.reward_sub")}
                </p>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="ui-card rounded-2xl border border-border p-5 sm:p-6 space-y-5">
          {/* Photo */}
          <div>
            <Label className="mb-2 block">{t("publish.photo")}</Label>

            {imagePreviews.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-3">
                {imagePreviews.map((url, idx) => (
                  <div key={`${idx}-${url.slice(-32)}`} className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted">
                    <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-full object-cover" />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 bg-primary text-primary-foreground text-[10px] font-medium px-1.5 py-0.5 rounded">
                        1
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="absolute top-1 right-1 bg-background/80 rounded-full p-0.5 text-foreground hover:bg-background transition-colors"
                      aria-label="Remove image"
                    >
                      <span className="block w-4 h-4 text-xs leading-4 text-center">✕</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-3">
              <label className="flex-1 flex flex-col items-center justify-center h-28 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 transition-colors bg-muted/30">
                <Camera className="w-6 h-6 text-muted-foreground mb-1" />
                <span className="text-xs text-muted-foreground">{t("publish.take_photo")}</span>
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageChange} />
              </label>
              <label className="flex-1 flex flex-col items-center justify-center h-28 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 transition-colors bg-muted/30">
                <ImagePlus className="w-6 h-6 text-muted-foreground mb-1" />
                <span className="text-xs text-muted-foreground">{t("publish.from_gallery")}</span>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageChange} />
              </label>
            </div>
          </div>

          {/* Title */}
          <div>
            <Label htmlFor="title" className="mb-2 block">{t("publish.item_title")} *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder={t("publish.title_placeholder")}
            />
          </div>

          {/* Description */}
          <div>
            <Label htmlFor="desc" className="mb-2 block">{t("publish.description")}</Label>
            <Textarea
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder={t("publish.desc_placeholder")}
            />
          </div>

          {/* Category */}
          <div>
            <Label className="mb-2 block">{t("publish.category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>{t(`cat.${cat}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Address with geolocation */}
          <div>
            <Label className="mb-2 block">{t("publish.address")} *</Label>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  if (!("geolocation" in navigator)) {
                    toast.error("Geolocalizzazione non disponibile");
                    return;
                  }
                  setLocating(true);
                  const onSuccess = async (pos: GeolocationPosition) => {
                      const lat = pos.coords.latitude;
                      const lng = pos.coords.longitude;
                      try {
                        const res = await fetch(
                          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=it`
                        );
                        const data = await res.json();
                        const a = data.address || {};
                        const label =
                          a.suburb || a.neighbourhood || a.city_district ||
                          a.city || a.town || a.village ||
                          `${lat.toFixed(2)}, ${lng.toFixed(2)}`;

                        // Try to find a matching Photon suggestion so the autocomplete
                        // displays a recognized value (avoiding "Nessun risultato")
                        let finalLabel = label;
                        let finalDisplay = data.display_name || label;
                        let finalLat = lat;
                        let finalLng = lng;
                        try {
                          const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
                          const photonRes = await fetch(
                            `${supabaseUrl}/functions/v1/geocode-search?q=${encodeURIComponent(label)}&limit=1&lang=it`
                          );
                          const photonData = await photonRes.json();
                          const f = photonData?.features?.[0];
                          if (f) {
                            const p = f.properties || {};
                            const parts = [p.name, p.district || p.locality, p.city || p.county]
                              .filter((x: string) => x && x.length > 0);
                            const uniq = Array.from(new Set(parts));
                            if (uniq.length > 0) finalLabel = uniq.join(", ");
                            finalDisplay = uniq.length > 0 ? uniq.join(", ") : finalLabel;
                            finalLat = f.geometry.coordinates[1];
                            finalLng = f.geometry.coordinates[0];
                          }
                        } catch {
                          // fall back to nominatim label
                        }

                        setCoords({ lat: finalLat, lng: finalLng });
                        setAddress(finalLabel);
                        setAddressSelected({ display_name: finalDisplay, short_label: finalLabel, lat: finalLat, lng: finalLng });
                      } catch {
                        const label = `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
                        setCoords({ lat, lng });
                        setAddress(label);
                        setAddressSelected({ display_name: label, short_label: label, lat, lng });
                        toast.error("Impossibile ottenere il nome dell'indirizzo. Inseriscilo manualmente nel campo qui sotto.");
                      } finally {
                        setLocating(false);
                      }
                  };
                  const onError = (err: GeolocationPositionError, isRetry: boolean) => {
                      // Auto-retry once with high accuracy + longer timeout on first failure
                      if (!isRetry && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)) {
                        navigator.geolocation.getCurrentPosition(
                          onSuccess,
                          (e) => onError(e, true),
                          { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
                        );
                        return;
                      }
                      setLocating(false);
                      console.error("Geolocation error:", err);
                      let msg = "Impossibile rilevare la posizione";
                      if (err.code === err.PERMISSION_DENIED) {
                        msg = "Permesso negato. Consenti la geolocalizzazione nelle impostazioni del browser oppure inserisci manualmente l'indirizzo.";
                      } else if (err.code === err.POSITION_UNAVAILABLE) {
                        msg = "Posizione non disponibile. Inserisci manualmente l'indirizzo.";
                      } else if (err.code === err.TIMEOUT) {
                        msg = "Timeout: il rilevamento sta impiegando troppo tempo. Riprova o inserisci manualmente.";
                      }
                      toast.error(msg);
                  };
                  navigator.geolocation.getCurrentPosition(
                    onSuccess,
                    (e) => onError(e, false),
                    { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
                  );
                }}
                className="flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
              >
                {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
                Rileva la posizione dell'oggetto
              </button>
              <AddressAutocomplete
                selected={addressSelected}
                onSelect={(s) => {
                  setAddressSelected(s);
                  if (s) {
                    setCoords({ lat: s.lat, lng: s.lng });
                    setAddress(s.short_label);
                  } else {
                    setCoords(null);
                    setAddress("");
                  }
                }}
                placeholder="Inizia a digitare città, quartiere o indirizzo..."
              />
              <p className="text-xs text-muted-foreground flex items-start gap-1">
                <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
                Seleziona un risultato dai suggerimenti per confermare la posizione.
              </p>
            </div>
          </div>

          <Button type="submit" className="w-full rounded-lg" disabled={submitting}>
            {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {t(editId ? "publish.update" : "publish.submit")}
          </Button>
        </form>
      </main>
    </div>
  );
};

export default PublishItem;
