import { Link, Outlet } from 'react-router-dom';
import { ROUTES, UI } from '../../constants';
import { getLogoDataUri } from '../../utils/logo';
import { useAppStore } from '../../stores/app.store';
import { Button } from '../ui/Button';

export function PublicLayout() {
  const settings = useAppStore((s) => s.settings);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        {UI.navigation.skipToMainContent}
      </a>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 [@media(max-height:540px)]:h-12 flex items-center justify-between gap-4">
          <Link to={ROUTES.PUBLIC.LANDING} className="flex items-center gap-2.5 sm:gap-3 min-w-0 select-none">
            <img src={getLogoDataUri()} alt={UI.system.name} className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
            <div className="min-w-0">
              <p className="text-[15px] sm:text-base font-bold text-slate-900 truncate">
                {UI.system.name}
              </p>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                {settings.systemOwner}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {settings.allowRegistration && (
              <Link to={ROUTES.PUBLIC.REGISTER}>
                <Button variant="outline" size="sm">
                  {UI.navigation.landing.register}
                </Button>
              </Link>
            )}
            <Link to={ROUTES.PUBLIC.LOGIN}>
              <Button variant="primary" size="sm">
                {UI.navigation.landing.login}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2.5">
            <img src={getLogoDataUri()} alt={UI.system.name} className="w-6 h-6" />
            <span className="font-semibold text-slate-700">{UI.system.name}</span>
            <span>{UI.common.dash}</span>
            <span>{settings.systemOwner}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <span>{UI.landing.footerSupportLabel}:</span>
            <span>{settings.supportEmail}</span>
            <span>{settings.supportPhone}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
