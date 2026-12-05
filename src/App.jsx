import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';
import { captureReferralCode } from './utils/referral';
import { AssistantProvider } from './contexts/AssistantContext';
import AppRoutes from './routes/AppRoutes';
import InstallPrompt from './components/pwa/InstallPrompt';
import FeedbackPrompt from './components/feedback/FeedbackPrompt';
import ErrorBoundary from './components/ErrorBoundary';
import { TooltipProvider } from './components/ui/Tooltip';
import { ToastProvider } from './components/ui/Toast';

export default function App() {
  // Reseller attribution: remember ?ref=CODE from a partner link before the
  // router (or a sign-up redirect) has a chance to drop the query string.
  captureReferralCode();
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AssistantProvider>
            <TooltipProvider>
              <ToastProvider>
                <AppRoutes />
                <InstallPrompt />
                <FeedbackPrompt />
              </ToastProvider>
            </TooltipProvider>
          </AssistantProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
