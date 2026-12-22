import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppLayout } from "@/components/AppLayout";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import LandingPage from "./pages/LandingPage";
import Dashboard from "./pages/Dashboard";
import Clients from "./pages/Clients";
import ClientNew from "./pages/ClientNew";
import ClientDetail from "./pages/ClientDetail";
import Deadlines from "./pages/Deadlines";
import Documents from "./pages/Documents";
import TimeTracking from "./pages/TimeTracking";
import MyWork from "./pages/MyWork";
import ClientUpdates from "./pages/ClientUpdates";
import ClientUpload from "./pages/ClientUpload";
import Profitability from "./pages/Profitability";
import MonthlyClosing from "./pages/MonthlyClosing";
import Invoices from "./pages/Invoices";
import Compliance from "./pages/Compliance";
import SettingsPage from "./pages/SettingsPage";
import AdminPage from "./pages/AdminPage";
import { AdminRoute } from "./components/AdminRoute";
import NotFound from "./pages/NotFound";
import Pricing from "./pages/Pricing";
import AboutPage from "./pages/AboutPage";
import ContactPage from "./pages/ContactPage";
import Onboarding from "./pages/Onboarding";
import SelectPlan from "./pages/SelectPlan";
import PrivacyPage from "./pages/PrivacyPage";
import TermsPage from "./pages/TermsPage";
import CookiesPage from "./pages/CookiesPage";
import CookieConsent from "./components/CookieConsent";
import StatusPage from "./pages/StatusPage";
import MaintenanceBanner from "./components/MaintenanceBanner";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <MaintenanceBanner />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/depot" element={<ClientUpload />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/cookies" element={<CookiesPage />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/select-plan" element={<ProtectedRoute><SelectPlan /></ProtectedRoute>} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/work" element={<MyWork />} />
              <Route path="/updates" element={<ClientUpdates />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/clients/new" element={<ClientNew />} />
              <Route path="/clients/:id" element={<ClientDetail />} />
              <Route path="/deadlines" element={<Deadlines />} />
              <Route path="/documents" element={<Documents />} />
              <Route path="/time" element={<TimeTracking />} />
              <Route path="/invoices" element={<Invoices />} />
              <Route path="/profitability" element={<Profitability />} />
              <Route path="/closing" element={<MonthlyClosing />} />
              <Route path="/compliance" element={<Compliance />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/admin" element={<AdminRoute><AdminPage /></AdminRoute>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
          <CookieConsent />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
