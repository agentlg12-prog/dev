import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ConsentProvider } from "@/contexts/ConsentContext";
import ScrollToTop from "@/components/ScrollToTop";
import ErrorBoundary from "@/components/ErrorBoundary";
import Index from "./pages/Index.tsx";
import AppealDialog from "./components/AppealDialog";

// Index stays eager (landing page → instant first paint). Everything else is
// code-split so the initial bundle excludes admin charts (Recharts), checkout
// (Stripe) and other secondary routes until they're actually navigated to.
const Login = lazy(() => import("./pages/Login.tsx"));
const ItemDetail = lazy(() => import("./pages/ItemDetail.tsx"));
const KeyShop = lazy(() => import("./pages/KeyShop.tsx"));
const PublishItem = lazy(() => import("./pages/PublishItem.tsx"));
const Checkout = lazy(() => import("./pages/Checkout.tsx"));
const CheckoutReturn = lazy(() => import("./pages/CheckoutReturn.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const PublicProfile = lazy(() => import("./pages/PublicProfile.tsx"));
const Leaderboard = lazy(() => import("./pages/Leaderboard.tsx"));
const Premium = lazy(() => import("./pages/Premium.tsx"));
const Appeals = lazy(() => import("./pages/Appeals.tsx"));
const AdminAppeals = lazy(() => import("./pages/AdminAppeals.tsx"));
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout.tsx"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard.tsx"));
const AdminModeration = lazy(() => import("./pages/admin/AdminModeration.tsx"));
const AdminReports = lazy(() => import("./pages/admin/AdminReports.tsx"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const DPIA = lazy(() => import("./pages/DPIA.tsx"));
const ModerationDSA = lazy(() => import("./pages/ModerationDSA.tsx"));
const Impressum = lazy(() => import("./pages/Impressum.tsx"));

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="flex min-h-[60vh] items-center justify-center">
    <div
      className="h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground"
      role="status"
      aria-label="Loading"
    />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
    <I18nProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AppealDialog />
          <BrowserRouter>
            <ScrollToTop />
            <ConsentProvider>
            <ErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/item/:id" element={<ItemDetail />} />
              <Route path="/keys" element={<KeyShop />} />
              <Route path="/publish" element={<PublishItem />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/checkout/return" element={<CheckoutReturn />} />
              <Route path="/login" element={<Login />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/u/:userId" element={<PublicProfile />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              <Route path="/premium" element={<Premium />} />
              <Route path="/appeals" element={<Appeals />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/dpia" element={<DPIA />} />
              <Route path="/moderazione-info" element={<ModerationDSA />} />
              <Route path="/impressum" element={<Impressum />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="moderation" element={<AdminModeration />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="appeals" element={<AdminAppeals />} />
                <Route path="users" element={<AdminUsers />} />
              </Route>
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
            </ErrorBoundary>
            </ConsentProvider>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </I18nProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
