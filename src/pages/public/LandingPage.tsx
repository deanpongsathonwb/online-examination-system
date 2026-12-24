import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { PrivacyNoticeModal } from '../../components/common/PrivacyNoticeModal';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { segmentThaiText } from '../../utils/textWrap';
import type { IconId } from '../../constants/icons';
import { useAppStore } from '../../stores/app.store';

export default function LandingPage() {
  const allowRegistration = useAppStore((s) => s.settings.allowRegistration);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-gradient-to-b from-blue-50/70 to-slate-50 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-1.5 text-xs sm:text-sm font-medium text-blue-700 shadow-2xs mb-6">
            <AppIcon name="sparkles" className="w-4 h-4" />
            <span>{UI.landing.heroBadge}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight text-balance max-w-4xl mx-auto leading-snug">
            {segmentThaiText(UI.landing.heroTitle)}
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            {UI.landing.heroSubtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to={ROUTES.PUBLIC.LOGIN}>
              <Button variant="primary" size="lg">
                <AppIcon name="logIn" className="w-5 h-5" />
                <span>{UI.landing.primaryCta}</span>
              </Button>
            </Link>
            {allowRegistration && (
              <Link to={ROUTES.PUBLIC.REGISTER}>
                <Button variant="outline" size="lg">
                  <AppIcon name="userPlus" className="w-5 h-5" />
                  <span>{UI.landing.secondaryCta}</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {UI.landing.featuresTitle}
          </h2>
          <p className="mt-3 text-slate-600">{UI.landing.featuresSubtitle}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {UI.landing.features.map((feat) => (
            <Card key={feat.title} className="flex flex-col gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <AppIcon name={feat.icon as IconId} className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{feat.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{feat.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Workflow Section */}
      <section className="bg-white border-t border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-center mb-12">
            {UI.landing.workflowTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {UI.landing.workflowSteps.map((ws) => (
              <div
                key={ws.step}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 flex flex-col gap-3"
              >
                <span className="inline-flex w-fit items-center rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white">
                  {ws.step}
                </span>
                <h3 className="text-base font-bold text-slate-900">{ws.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{ws.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-center">
        <button
          type="button"
          onClick={() => setPrivacyOpen(true)}
          className="text-xs font-medium text-slate-500 hover:text-blue-600 underline underline-offset-4 cursor-pointer"
        >
          {UI.pdpa.linkLabel}
        </button>
      </div>

      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
