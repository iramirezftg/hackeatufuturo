import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Pricing from './components/Pricing';
import DeferredPayment from './components/DeferredPayment';
import Services from './components/Services';
import Mentor from './components/Mentor';
import Testimonials from './components/Testimonials';
import Universities from './components/Universities';
import Enterprise from './components/Enterprise';
import Faq from './components/Faq';
import Footer from './components/Footer';
import RelaunchLanding from './components/RelaunchLanding';
import CoachPilot from './components/CoachPilot';
import AICoachModal from './components/AICoachModal';
import RegisterModal from './components/RegisterModal';
import PaymentModal from './components/PaymentModal';
import StudentDashboard from './components/StudentDashboard';
import { AuthProvider, useAuth } from './context/AuthContext';

// Public relaunch is the default. Legacy and connected student access require explicit opt-in.
const relaunchPreview = import.meta.env.VITE_LEGACY_LANDING !== 'true';
const studentPortalEnabled = import.meta.env.VITE_STUDENT_PORTAL_ENABLED === 'true';

function MainAppContent() {
  const { user } = useAuth();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [aiCoachOpen, setAiCoachOpen] = useState(false);
  const [currentView, setCurrentView] = useState('landing'); // 'landing' or 'dashboard'

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') {
      // Remover param de la url
      window.history.replaceState({}, document.title, window.location.pathname);
      setCurrentView('dashboard');
      setTimeout(() => alert('¡Pago exitoso! Bienvenido a Hackea Tu Futuro Premium.'), 500);
    } else if (params.get('payment') === 'cancelled') {
      window.history.replaceState({}, document.title, window.location.pathname);
      alert('Pago cancelado. Puedes intentarlo de nuevo cuando estés listo.');
    }
  }, []);

  const handleOpenAuth = (mode = 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleSelectPlan = (planType) => {
    if (planType === 'free') {
      handleOpenAuth('register');
      return;
    }

    let planData = {
      id: 'pro',
      name: 'Programa Premium Hackea Tu Futuro',
      price: '$999 MXN',
      priceNumber: 999
    };

    if (planType === 'isa' || planType === 'deferred') {
      planData = {
        id: 'isa',
        name: 'Acuerdo de Ingresos Compartidos (ISA)',
        price: '$0 Iniciales',
        priceNumber: 0
      };
    }

    setSelectedPlan(planData);
    if (!user) {
      // Prompt user to login or register first
      handleOpenAuth('login');
    } else {
      setPaymentModalOpen(true);
    }
  };

  if (currentView === 'dashboard' && user) {
    return (
      <StudentDashboard
        onGoHome={() => setCurrentView('landing')}
        onOpenAICoach={() => setAiCoachOpen(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 font-sans antialiased overflow-x-hidden selection:bg-cyan-500 selection:text-white">
      {relaunchPreview ? (
        <RelaunchLanding
          user={user}
          studentAccessEnabled={studentPortalEnabled}
          onOpenAuth={handleOpenAuth}
          onOpenDashboard={() => setCurrentView('dashboard')}
          onOpenCoachDemo={() => setAiCoachOpen(true)}
        />
      ) : (
        <>
      {/* Navigation Header */}
      <Navbar
        onOpenAuth={handleOpenAuth}
        onOpenDashboard={() => setCurrentView('dashboard')}
      />

      {/* Main Page Sections */}
      <main>
        <Hero
          onOpenAICoach={() => setAiCoachOpen(true)}
          onSelectPremium={() => handleSelectPlan('pro')}
        />

        <Pricing
          onSelectPlan={(plan) => handleSelectPlan(plan)}
        />

        <DeferredPayment
          onApplyDeferred={() => handleSelectPlan('isa')}
        />

        <Services
          onSelectService={() => handleSelectPlan('pro')}
        />

        <Mentor />

        <Testimonials />

        <Universities />

        <Enterprise
          onContactEnterprise={() => handleOpenAuth('register')}
        />

        <Faq />
      </main>

      {/* Footer */}
      <Footer onOpenAuth={handleOpenAuth} />
        </>
      )}

      {/* Interactive Modals */}
      <AICoachModal
        isOpen={aiCoachOpen}
        onClose={() => setAiCoachOpen(false)}
      />

      <RegisterModal
        isOpen={authModalOpen}
        mode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          if (selectedPlan) {
            setPaymentModalOpen(true);
          } else {
            setCurrentView('dashboard');
          }
        }}
      />

      <PaymentModal
        isOpen={paymentModalOpen}
        plan={selectedPlan}
        onClose={() => setPaymentModalOpen(false)}
        onSuccess={() => setCurrentView('dashboard')}
      />
    </div>
  );
}

function PublicRelaunchApp() {
  const [coachOpen, setCoachOpen] = useState(false);
  return (
    <>
      <RelaunchLanding onOpenCoachDemo={() => setCoachOpen(true)} />
      <AICoachModal isOpen={coachOpen} onClose={() => setCoachOpen(false)} />
    </>
  );
}

export default function App() {
  if (new URLSearchParams(window.location.search).get('coach') === 'pilot') return <CoachPilot />;
  // Public landing works entirely in the browser. No auth, signup or payment API
  // is initialized until student access is explicitly enabled after verification.
  if (relaunchPreview && !studentPortalEnabled) return <PublicRelaunchApp />;
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
