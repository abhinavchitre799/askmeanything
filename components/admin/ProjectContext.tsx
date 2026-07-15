"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "@/components/admin/ui";

const STORAGE_KEY = "ama_admin_project";

type ProjectContextValue = {
  projectId: string | null;
  setProjectId: (id: string | null) => void;
};

const ProjectContext = createContext<ProjectContextValue | undefined>(
  undefined
);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projectId, setProjectIdState] = useState<string | null>(null);

  // Hydrate from localStorage on mount (client only), then confirm the
  // cached selection still belongs to the signed-in user's org — e.g. after
  // switching accounts on the same browser, or the project being deleted.
  // Runs here (not per-page) so every admin page gets the same protection.
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    if (!stored) return;
    setProjectIdState(stored);

    api
      .get("/api/projects")
      .then((projects: { id: string }[]) => {
        if (!projects.some((p) => p.id === stored)) {
          setProjectId(null);
        }
      })
      .catch(() => {
        /* transient failure: keep the cached selection */
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setProjectId = (id: string | null) => {
    setProjectIdState(id);
    try {
      if (id) window.localStorage.setItem(STORAGE_KEY, id);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  return (
    <ProjectContext.Provider value={{ projectId, setProjectId }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useSelectedProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error(
      "useSelectedProject must be used within a <ProjectProvider>"
    );
  }
  return ctx;
}
