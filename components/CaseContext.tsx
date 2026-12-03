"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_CASE, getCaseConfig, type CaseConfig } from "@/lib/caseConfig";

/** Настройки текущего дела (номер, ведомство, игровые часы…) для любого компонента. */
const Ctx = createContext<CaseConfig>(DEFAULT_CASE);

export function CaseProvider({ caseId, children }: { caseId: string | null | undefined; children: ReactNode }) {
  return <Ctx.Provider value={getCaseConfig(caseId)}>{children}</Ctx.Provider>;
}

export function useCase(): CaseConfig {
  return useContext(Ctx);
}
