import { useEffect, useRef } from "react";
import { HeaderNav } from "./components/HeaderNav";
import { Logo } from "./components/Logo";
import { AccountButton } from "./components/Account";
import { ThemeToggle } from "./theme";

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let done = false;
    import("./planner/app.js").then((m) => {
      if (!done && host.current) m.start(host.current);
    });
    return () => {
      done = true;
    };
  }, []);
  return (
    <div className="app">
      <header className="topbar app-header home-header">
        <div className="app-header-start">
          <a className="app-logo" href="./" aria-label="Chopper">
            <Logo />
          </a>
          <nav className="breadcrumb hide-narrow" aria-label="Breadcrumb">
            <span className="crumb-current">Planera köket i webbläsaren</span>
          </nav>
        </div>
        <div className="topbar-end">
          <HeaderNav />
          <AccountButton />
          <ThemeToggle />
        </div>
      </header>
      <div ref={host} className="planner-host" />
      <footer className="footer">
        <span className="app-version">Version {__APP_VERSION__}</span>
        <span className="muted">Mått i centimeter. Kontrollerna är riktmärken, inte byggregler: mät alltid på plats.</span>
        <span className="header-spacer" />
        <span className="muted">3D: three.js och three-gpu-pathtracer (MIT)</span>
      </footer>
    </div>
  );
}
