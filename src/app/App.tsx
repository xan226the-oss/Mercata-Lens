import { AgentWorkspace } from "../agent/AgentWorkspace";
import { AgentLogPage } from "../pages/AgentLogPage";
import { Routes, Route } from "react-router-dom";
import { ResearchProvider } from "../research/ResearchContext";
import { ResearchLayout } from "../research/ResearchLayout";
import { LanguageProvider } from "./LanguageContext";
import { researchRoutes } from "./routes";

export default function App() {
  return (
    <LanguageProvider>
      <ResearchProvider>
        <ResearchLayout>
          <Routes>
            <Route path="/assistant" element={<AgentWorkspace />} />
            <Route path="/assistant/log" element={<AgentLogPage />} />
            {researchRoutes.map((route, index) =>
              route.index ? (
                <Route key={index} index element={route.element} />
              ) : (
                <Route key={route.path} path={route.path} element={route.element} />
              ),
            )}
          </Routes>
        </ResearchLayout>
      </ResearchProvider>
    </LanguageProvider>
  );
}