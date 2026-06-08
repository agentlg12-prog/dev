import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { supabase } from "@/integrations/supabase/client";

/**
 * Registra il dispositivo per le notifiche push native (iOS/Android via Capacitor).
 * No-op su web.
 */
export function usePushNotifications(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    if (!Capacitor.isNativePlatform()) return;

    let removeRegistration: (() => void) | undefined;
    let removeError: (() => void) | undefined;
    let removeReceived: (() => void) | undefined;
    let removeAction: (() => void) | undefined;

    const setup = async () => {
      try {
        let perm = await PushNotifications.checkPermissions();
        if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") {
          perm = await PushNotifications.requestPermissions();
        }
        if (perm.receive !== "granted") return;

        await PushNotifications.register();

        const reg = await PushNotifications.addListener("registration", async (token) => {
          const platform = Capacitor.getPlatform() as "ios" | "android" | "web";
          // Register via RPC so the token is reclaimed from any previous user on
          // this device (a physical device belongs to one user at a time). A plain
          // upsert can't delete another user's row under RLS (BUG-24).
          await supabase.rpc("register_device_token" as any, {
            p_token: token.value,
            p_platform: platform,
          });
        });
        removeRegistration = () => reg.remove();

        const err = await PushNotifications.addListener("registrationError", (e) => {
          console.error("Push registration error", e);
        });
        removeError = () => err.remove();

        const recv = await PushNotifications.addListener("pushNotificationReceived", (n) => {
          console.log("Push received in foreground", n);
        });
        removeReceived = () => recv.remove();

        const act = await PushNotifications.addListener("pushNotificationActionPerformed", (a) => {
          const link = (a.notification.data as any)?.link;
          if (link) window.location.href = link;
        });
        removeAction = () => act.remove();
      } catch (e) {
        console.error("Push setup failed", e);
      }
    };

    setup();

    return () => {
      removeRegistration?.();
      removeError?.();
      removeReceived?.();
      removeAction?.();
    };
  }, [userId]);
}