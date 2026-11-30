import "./fix-card.css";
import { FindingFixChatSurface } from "./proposed-fix-card";
import { renderApp } from "./render-app";
import { SecurityBootstrap } from "./security-bootstrap";

renderApp(
  <SecurityBootstrap className="p-4">
    {() => <FindingFixChatSurface />}
  </SecurityBootstrap>,
);
