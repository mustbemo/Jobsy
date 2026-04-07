"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

type OnboardingUserMenuProps = {
  userName: string;
  image: string | null;
};

export function OnboardingUserMenu({ userName, image }: OnboardingUserMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const initials = userName
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

  async function handleLogout() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full border-2 border-orange-200 bg-white p-0.5 shadow-sm transition hover:border-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        onClick={() => setOpen((v) => !v)}
      >
        {image ? (
          <img
            src={image}
            alt=""
            className="h-10 w-10 rounded-full object-cover"
            width={40}
            height={40}
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 text-sm font-semibold text-orange-800">
            {initials}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 z-10 cursor-default bg-transparent"
            onClick={() => setOpen(false)}
          />
          <div
            className="absolute right-0 z-20 mt-2 min-w-[200px] overflow-hidden rounded-xl border border-orange-100 bg-white py-1 shadow-lg ring-1 ring-orange-100/80"
            role="menu"
          >
            <p className="border-b border-orange-50 px-3 py-2 text-xs font-medium text-stone-500">
              Signed in as
            </p>
            <p className="px-3 py-2 text-sm font-medium text-stone-800">{userName}</p>
            <button
              type="button"
              role="menuitem"
              className="w-full px-3 py-2 text-left text-sm font-medium text-orange-700 hover:bg-orange-50 disabled:opacity-50"
              disabled={signingOut}
              onClick={handleLogout}
            >
              {signingOut ? "Signing out…" : "Log out"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
