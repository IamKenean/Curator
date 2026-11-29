import { createContext, useContext, type ReactNode } from "react";

const HomeHierarchyDemoContext = createContext(false);

export function HomeHierarchyDemoProvider({
  enabled,
  children
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <HomeHierarchyDemoContext.Provider value={enabled}>{children}</HomeHierarchyDemoContext.Provider>;
}

export function useHomeHierarchyDemo() {
  return useContext(HomeHierarchyDemoContext);
}
