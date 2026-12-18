import { useEffect, useState } from "react";
import { authState, currentUser, loadAuth, onAuth, openProfile, signIn, signOut } from "../lib/auth";

/** Sign-in with the Nassau account (Clerk), in the header next to the theme toggle. */
export function AccountButton() {
  const [, tick] = useState(0);
  useEffect(() => {
    const off = onAuth(() => tick((n) => n + 1));
    loadAuth();
    return off;
  }, []);
  const state = authState();
  const user = currentUser();
  const [open, setOpen] = useState(false);
  if (state === "unavailable") return null;
  if (!user) {
    return (
      <button type="button" className="account-btn" onClick={signIn} disabled={state === "loading"}>
        Logga in
      </button>
    );
  }
  return (
    <div className="account">
      <button type="button" className="account-btn" aria-expanded={open} onClick={() => setOpen(!open)} title={user.name}>
        {user.image ? <img src={user.image} alt="" width={22} height={22} /> : <span className="account-initial">{user.name.slice(0, 1)}</span>}
        <span className="account-name">{user.name}</span>
      </button>
      {open ? (
        <div className="account-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); openProfile(); }}>Konto</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); signOut(); }}>Logga ut</button>
        </div>
      ) : null}
    </div>
  );
}
