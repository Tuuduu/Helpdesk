"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { ProfileModal } from "@/components/layout/ProfileModal";

interface ProfileModalContextType {
  openProfile: () => void;
}

const ProfileModalContext = createContext<ProfileModalContextType | null>(null);

export function ProfileModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  const openProfile = useCallback(() => setOpen(true), []);

  return (
    <ProfileModalContext.Provider value={{ openProfile }}>
      {children}
      <ProfileModal open={open} onClose={() => setOpen(false)} />
    </ProfileModalContext.Provider>
  );
}

export function useProfileModal() {
  const context = useContext(ProfileModalContext);
  if (!context) {
    throw new Error(
      "useProfileModal must be used within ProfileModalProvider"
    );
  }
  return context;
}
