import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Camera, ImagePlus, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";

const CATEGORIES = ["arredamento", "elettronica", "vestiti", "libri", "sport", "cucina", "altro"] as const;

const PublishItem = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get("edit");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("altro");
  const [address, setAddress] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingItem, setLoadingItem] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login");
    }
  }, [user, loading, navigate]);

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
        if (data.image_url) setImagePreview(data.image_url);
        setLoadingItem(false);
      });
  }, [editId, user]);

  if (!user || loadingItem) {
    return null;
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("publish.image_too_large"));
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(t("publish.title_required"));
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | null = imagePreview;

      if (imageFile) {
        const ext = imageFile.name.split(".").pop();
        const path = `${user.id}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("item-images")
          .upload(path, imageFile);
        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from("item-images")
          .getPublicUrl(path);
        imageUrl = urlData.publicUrl;
      }

      const itemData = {
        title: title.trim().slice(0, 200),
        description: description.trim().slice(0, 2000) || null,
        category,
        address: address.trim().slice(0, 500) || null,
        image_url: imageUrl,
      };

      if (editId) {
        const { error } = await supabase
          .from("items")
          .update(itemData)
          .eq("id", editId)
          .eq("user_id", user.id);
        if (error) throw error;
        toast.success(t("publish.updated"));
      } else {
        const { error } = await supabase.from("items").insert({
          user_id: user.id,
          ...itemData,
        });
        if (error) throw error;
        toast.success(t("publish.success"));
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
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4 leading-tight">
          {editId ? t("publish.edit_title") : t("publish.title")}
        </h1>

        {!editId && (
          <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-primary" />
            </div>
            <p className="text-sm text-foreground text-left">
              {t("publish.points_info")}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Photo */}
          <div>
            <Label className="mb-2 block">{t("publish.photo")}</Label>
            {imagePreview ? (
              <div className="relative w-full h-48 rounded-lg overflow-hidden border border-border">
                <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => { setImageFile(null); setImagePreview(null); }}
                  className="absolute top-2 right-2 bg-background/80 rounded-full p-1 text-foreground hover:bg-background transition-colors"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="flex gap-3">
                <label className="flex-1 flex flex-col items-center justify-center h-36 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 transition-colors bg-muted/30">
                  <Camera className="w-7 h-7 text-muted-foreground mb-1" />
                  <span className="text-xs text-muted-foreground">{t("publish.take_photo")}</span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageChange} />
                </label>
                <label className="flex-1 flex flex-col items-center justify-center h-36 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/50 transition-colors bg-muted/30">
                  <ImagePlus className="w-7 h-7 text-muted-foreground mb-1" />
                  <span className="text-xs text-muted-foreground">{t("publish.from_gallery")}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
                </label>
              </div>
            )}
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

          {/* Address */}
          <div>
            <Label htmlFor="address" className="mb-2 block">{t("publish.address")}</Label>
            <Input
              id="address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={500}
              placeholder={t("publish.address_placeholder")}
            />
          </div>

          <Button type="submit" className="w-full rounded-lg" disabled={submitting}>
            {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {t("publish.submit")}
          </Button>
        </form>
      </main>
    </div>
  );
};

export default PublishItem;
