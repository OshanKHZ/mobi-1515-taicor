import { QrCodes } from "./pages/QrCodes";
import { Pedidos } from "./pages/Pedidos";
import { Trajeto } from "./pages/Trajeto";
import { Configuracoes, Equipe, Login, Perfil, Uso } from "./pages/Conta";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Case } from "./pages/Case";
import { Decisions } from "./pages/Decisions";
import { Home } from "./pages/Home";
import { Landing } from "./pages/Landing";
import { Inbox } from "./pages/Inbox";
import { Stop } from "./pages/Stop";
import { Cases } from "./pages/Cases";
import { LiveFleet } from "./pages/LiveFleet";
import { Tracking } from "./pages/Tracking";
import { OnboardingTour } from "./feature/onboarding-tour/components/OnboardingTour";
import { useSessao } from "./conta";

function AuthedTour() {
  const sessao = useSessao();
  if (!sessao) return null;
  return <OnboardingTour />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthedTour />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/central" element={<Home />} />
        <Route path="/decidir" element={<Inbox />} />
        <Route path="/caso/:id" element={<Case />} />
        <Route path="/mapa/frota" element={<LiveFleet />} />
        <Route path="/mapa" element={<Tracking />} />
        <Route path="/casos" element={<Cases />} />
        <Route path="/decisoes" element={<Decisions />} />
        <Route path="/trajeto" element={<Trajeto />} />
        <Route path="/ponto" element={<Stop />} />
        <Route path="/ponto/:stopId" element={<Stop />} />
        <Route path="/qrcodes" element={<QrCodes />} />
        <Route path="/pedidos" element={<Pedidos />} />
        <Route path="/login" element={<Login />} />
        <Route path="/equipe" element={<Equipe />} />
        <Route path="/configuracoes" element={<Configuracoes />} />
        <Route path="/uso" element={<Uso />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
